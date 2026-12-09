/** Автоматическое переключение серверов по здоровью. */
let autoSwitchEnabled = true;
function loadAutoSwitchPreference() {
  chrome.storage.local.get(['autoSwitchEnabled'], (data) => {
    autoSwitchEnabled = data.autoSwitchEnabled !== false;
  });
}
// ===================== ЗДОРОВЬЕ И АВТОПЕРЕКЛЮЧЕНИЕ =====================

function recordProxyHealth(proxy, status, details = {}) {
  if (!proxy || !proxy.id) return;
  chrome.storage.local.get(['proxyHealth'], (data) => {
    const health = data.proxyHealth && typeof data.proxyHealth === 'object'
      ? data.proxyHealth
      : {};
    health[String(proxy.id)] = {
      status,
      latencyMs: Math.max(0, Math.round(Number(details.latencyMs) || 0)),
      ip: details.ip ? String(details.ip) : null,
      message: details.message ? String(details.message).slice(0, 300) : '',
      checkedAt: Date.now()
    };
    chrome.storage.local.set({ proxyHealth: health });
  });
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Переключается на лучший из остальных серверов по приоритету:
 * 1) доступность (только работающие), 2) меньший пинг.
 * Порядок списка пользователя используется как резервный критерий при равном пинге,
 * сам список НЕ переупорядочивается — это исключало «качание» между серверами.
 */
async function switchToBestProxy(currentId) {
  if (!autoSwitchEnabled || switchInFlight || testSession || probeSession) return false;
  switchInFlight = true;
  try {
    const configured = cachedConfig.proxies.filter(isProxyConfigured);
    const candidates = configured.filter(p => !sameProxyId(p.id, currentId));
    if (candidates.length === 0) return false;

    // Каждый кандидат проверяется отдельно: ping идёт через него.
    const results = [];
    for (const candidate of candidates) {
      const test = await runProxyTest(candidate.id, { fast: true, quiet: true });
      results.push({ proxy: candidate, test });
    }

    // Доступные — сначала, внутри них — с меньшим пингом.
    // JS-сортировка устойчивая: равный пинг оставляет пользовательский порядок.
    const available = results
      .filter(r => r.test.success)
      .sort((a, b) => (a.test.latencyMs || 0) - (b.test.latencyMs || 0));

    if (available.length === 0) return false;

    const best = available[0];
    const current = findProxyById(cachedConfig.proxies, currentId);
    lastAutoSwitchAt = Date.now();
    lastFallbackAt = Date.now();
    await new Promise(resolve => {
      chrome.storage.local.set({ activeProxyId: best.proxy.id }, resolve);
    });

    logRoute('AUTO', 'Proxy health',
      `${proxyLabel(current)} → ${proxyLabel(best.proxy)} (${best.test.latencyMs} мс)`);
    setIssue('fallback',
      `Прокси ${proxyLabel(current)} не отвечает. Активный: ${proxyLabel(best.proxy)}`);

    if (Date.now() - lastFallbackNotifyAt > 5 * 60 * 1000) {
      lastFallbackNotifyAt = Date.now();
      notifyUser('Переключение прокси', `Активный прокси: ${proxyLabel(best.proxy)}`);
    }
    return true;
  } finally {
    switchInFlight = false;
  }
}

async function switchToHealthyProxy(current) {
  return switchToBestProxy(current.id);
}

function getProxyHealth() {
  return new Promise(resolve => {
    chrome.storage.local.get(['proxyHealth'], (data) => {
      resolve(data.proxyHealth && typeof data.proxyHealth === 'object' ? data.proxyHealth : {});
    });
  });
}

/**
 * Активный прокси работает, но есть более быстрый доступный сервер —
 * переключаемся на него. Кандидатов берём из свежего кэша здоровья и
 * подтверждаем пингом перед переключением, чтобы не уйти в мёртвый сервер.
 */
async function switchToFasterProxy(activeProxy, activeLatencyMs) {
  if (!autoSwitchEnabled || switchInFlight || testSession || probeSession) return false;
  switchInFlight = true;
  try {
    return await switchToFasterProxyCore(activeProxy, activeLatencyMs);
  } finally {
    switchInFlight = false;
  }
}

async function switchToFasterProxyCore(activeProxy, activeLatencyMs) {
  const activeLatency = Math.max(0, Math.round(Number(activeLatencyMs) || 0));
  if (activeLatency <= 0) return false;

  const health = await getProxyHealth();
  const now = Date.now();
  const candidates = cachedConfig.proxies
    .filter(p => isProxyConfigured(p) && !sameProxyId(p.id, activeProxy.id))
    .map(p => ({ proxy: p, health: health[String(p.id)] }))
    .filter(({ health }) => health && health.status === 'online'
      && (now - health.checkedAt) < HEALTH_FRESH_MS
      && health.latencyMs > 0
      && health.latencyMs < activeLatency * 0.7
      && (activeLatency - health.latencyMs) >= FASTER_MIN_DELTA_MS);

  if (candidates.length === 0) return false;

  candidates.sort((a, b) => a.health.latencyMs - b.health.latencyMs);
  const best = candidates[0];

  // Подтверждаем: сервер действительно доступен и быстрее, чем в кэше.
  const test = await runProxyTest(best.proxy.id, { fast: true, quiet: true });
  if (!test.success) return false;
  if (!(test.latencyMs < activeLatency * 0.7 && (activeLatency - test.latencyMs) >= FASTER_MIN_DELTA_MS)) return false;

  lastAutoSwitchAt = Date.now();
  lastFallbackAt = Date.now();
  await new Promise(resolve => {
    chrome.storage.local.set({ activeProxyId: best.proxy.id }, resolve);
  });
  logRoute('AUTO', 'Proxy health',
    `${proxyLabel(activeProxy)} → ${proxyLabel(best.proxy)} (${test.latencyMs} мс, быстрее)`);
  // Это плановое ускорение, а не проблема: не показываем ни баннер, ни точку,
  // ни системное уведомление — соединение в порядке.
  return true;
}

async function checkActiveProxyHealth() {
  if (!configReady || !cachedConfig.extensionEnabled || testSession || probeSession || applyInFlight) return;

  const activeProxy = findProxyById(cachedConfig.proxies, cachedConfig.activeProxyId);
  if (!isProxyConfigured(activeProxy)) return;

  let result = await probeActiveProxy({ quiet: true, timeoutMs: 6000 });
  if (result.error === 'busy' || result.error === 'disabled') return;
  if (!result.success) {
    // Один повторяющийся сбой может быть сетевым провалом, а не мёртвым прокси.
    await wait(900);
    result = await probeActiveProxy({ quiet: true, timeoutMs: 6000 });
    if (result.error === 'busy' || result.error === 'disabled') return;
  }

  if (result.success) {
    activeHealthFailures = 0;
    // Активный доступен — держим его. Переключаемся только на заметно более
    // быстрый сервер, иначе не трогаем (защита от «качания» из-за шума пинга).
    if (autoSwitchEnabled) await switchToFasterProxy(activeProxy, result.latencyMs);
    return;
  }

  if (!autoSwitchEnabled) {
    if (Date.now() - lastHealthIssueAt > 5 * 60 * 1000) {
      lastHealthIssueAt = Date.now();
      logRoute('ERROR', 'Proxy health', `${proxyLabel(activeProxy)} не отвечает, автопереключение выключено`);
      setIssue('proxy', `Прокси ${proxyLabel(activeProxy)} не отвечает`);
    }
    return;
  }

  // У прокси с авторизацией служебный fetch из service worker может не
  // получить 407 (известное ограничение Chromium). Таймаут в этом случае
  // не доказывает, что прокси мёртв: не переключаемся и не создаём шум.
  if (hasProxyCredentials(activeProxy) && /таймаут/i.test(result.message || '')) {
    if (Date.now() - lastHealthIssueAt > 5 * 60 * 1000) {
      lastHealthIssueAt = Date.now();
      logRoute('CONFIG', 'Health',
        `${proxyLabel(activeProxy)} — таймаут служебной проверки у прокси с авторизацией, переключение пропущено`);
    }
    return;
  }

  activeHealthFailures += 1;
  if (Date.now() - lastAutoSwitchAt < 60000) return;

  activeHealthFailures = 0;
  const switched = await switchToHealthyProxy(activeProxy);
  if (switched) return;

  if (Date.now() - lastHealthIssueAt > 5 * 60 * 1000) {
    lastHealthIssueAt = Date.now();
    logRoute('ERROR', 'Proxy health',
      `${proxyLabel(activeProxy)} недоступен, резервные серверы не ответили`);
    setIssue('proxy',
      `Прокси ${proxyLabel(activeProxy)} недоступен, резервные серверы не ответили`);
  }
}

