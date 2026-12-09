// ===================== ОПРЕДЕЛЕНИЕ МАРШРУТА =====================

function findRoute(host, url) {
  const directRule = cachedConfig.directList.find(s => s && s.enabled !== false && hostMatches(host, s.value, url));
  if (directRule) return { route: 'DIRECT', rule: directRule.value };

  const proxyRule = cachedConfig.proxyList.find(s => s && s.enabled !== false && hostMatches(host, s.value, url));
  if (proxyRule) return { route: 'PROXY', rule: proxyRule.value };

  return null;
}

function hasActiveProxy() {
  return isProxyConfigured(findProxyById(cachedConfig.proxies, cachedConfig.activeProxyId));
}

// ===================== ЗАПРОСЫ =====================

function handleBeforeRequest(details) {
  try {
    const url = new URL(details.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    const host = url.hostname;

    if (details.type === 'main_frame' && details.tabId >= 0) {
      tabDomains.set(details.tabId, new Set());
      scheduleTabDomainsSave();
    }
    rememberTabDomain(details.tabId, host);

    const timerState = tabLoadTimers.get(details.tabId);
    if (timerState && timerState.pendingRequests && details.tabId >= 0) {
      timerState.pendingRequests.set(details.requestId, host);
      if (timerState.pendingRequests.size > 300) {
        timerState.pendingRequests.delete(timerState.pendingRequests.keys().next().value);
      }
    }

    if (details.type !== 'main_frame' && details.type !== 'sub_frame') return;
    if (!configReady || !cachedConfig.extensionEnabled) return;

    const matched = findRoute(host, details.url);
    const activeProxy = findProxyById(cachedConfig.proxies, cachedConfig.activeProxyId);
    const canProxy = isProxyConfigured(activeProxy);
    const effectiveRoute = matched && matched.route === 'PROXY' && canProxy ? 'PROXY' : 'DIRECT';

    if (details.type === 'main_frame') {
      if (effectiveRoute === 'PROXY') showBadge('P');
      else if (matched) showBadge('D');
      else clearBadge();

      const previous = tabLoadTimers.get(details.tabId);
      if (previous && previous.timeoutId) clearTimeout(previous.timeoutId);
      tabLoadTimers.set(details.tabId, {
        mainDomain: host,
        mainUrl: details.url,
        timeoutId: null,
        pendingRequests: new Map(),
        mainLoaded: false,
        startedAt: Date.now()
      });
      startAutoProxyTimer(details.tabId, host);
      updateStats(effectiveRoute, host);
    }

    if (matched) {
      let routeLabel = effectiveRoute;
      let detail = matched.route === 'PROXY' && !canProxy ? 'нет активного прокси' : proxyLabel(activeProxy);
      logRoute('REQUEST', routeLabel, `${host} -> ${detail} (matched: ${matched.rule})`);
    }
  } catch (error) {
    console.error('Request analysis error:', error);
  }
}

chrome.webRequest.onBeforeRequest.addListener(handleBeforeRequest, { urls: ['<all_urls>'] });

// ===================== ОШИБКИ ЗАПРОСОВ =====================

function maybeAutoProxy(details) {
  if (!details.url || !details.error) return;
  if (!configReady || !cachedConfig.extensionEnabled) return;
  if (details.tabId < 0) return; // фоновые запросы расширения не создают правила
  // Ошибки основной навигации обрабатываются в webNavigation: только там
  // можно один раз перезагрузить вкладку после добавления правила.
  if (details.type === 'main_frame') return;

  let url;
  try { url = new URL(details.url); } catch (_) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (!isRetryableErrorCode(details.error)) return;

  const host = url.hostname;
  if (!isAutoProxyCandidate(host)) return;

  const directRule = cachedConfig.directList.find(s => s && s.enabled !== false && hostMatches(host, s.value, details.url));
  if (directRule) return;

  const proxyRule = cachedConfig.proxyList.find(s => s && s.enabled !== false && hostMatches(host, s.value, details.url));
  if (proxyRule) {
    if (isProxyErrorCode(details.error)) {
      recordProxyFailure(`${details.error} (${host})`, { reason: 'request error' });
    }
    return;
  }

  // Ошибки самого прокси не превращаем в новые правила: домен уже не при чём.
  if (isProxyErrorCode(details.error)) return;
  if (!cachedConfig.autoProxyEnabled) return;

  const domain = normalizeDomain(host);
  if (!domain || !canAttemptAutoProxy(domain)) return;

  addAutoProxyRules([domain]).then(added => {
    if (!added.length) return;
    logRoute('AUTO', 'Авто-прокси (ресурс)', `${host} → ${added.join(', ')} (${details.error})`);
    showBadge('A');
    notifyAutoProxy(added, details.error);
  });
}

chrome.webRequest.onErrorOccurred.addListener((details) => {
  rememberProbeNetError(details);
  const state = tabLoadTimers.get(details.tabId);
  if (state) state.pendingRequests.delete(details.requestId);
  maybeAutoProxy(details);
}, { urls: ['<all_urls>'] });

// ===================== АВТО-ПРОКСИ ПО ТАЙМАУТУ =====================

function startAutoProxyTimer(tabId, mainDomain) {
  if (tabId == null || tabId < 0 || !mainDomain) return;

  chrome.storage.local.get(['autoProxyTimeoutEnabled', 'autoProxyTimeout'], (data) => {
    if (!data.autoProxyTimeoutEnabled) return;

    const state = tabLoadTimers.get(tabId);
    if (!state || state.mainDomain !== mainDomain || state.timeoutId) return;

    const timeoutMs = Math.min(30, Math.max(2, parseInt(data.autoProxyTimeout, 10) || 5)) * 1000;
    const startedAt = state.startedAt;

    state.timeoutId = setTimeout(() => {
      const current = tabLoadTimers.get(tabId);
      if (!current || current.startedAt !== startedAt) return;
      tabLoadTimers.delete(tabId);

      // Если основная страница уже открылась, «зависшие» трекеры и реклама
      // не повод перезагружать вкладку и заворачивать их в прокси.
      if (current.mainLoaded) return;

      const stuck = new Set([current.mainDomain]);
      for (const domain of current.pendingRequests.values()) stuck.add(domain);

      const candidates = [...stuck];
      if (candidates.length === 0) return;

      addAutoProxyRules(candidates).then(added => {
        if (!added.length) return;
        logRoute('AUTO', 'Авто-прокси (таймаут)',
          `${current.mainDomain} → ${added.join(', ')} (${timeoutMs / 1000} с)`);
        showBadge('A');
        notifyAutoProxy(added, `таймаут ${timeoutMs / 1000} с`);
        reloadTabOnce(tabId);
      });
    }, timeoutMs);
  });
}

function handleCompleted(details) {
  const state = tabLoadTimers.get(details.tabId);
  if (!state) return;
  state.pendingRequests.delete(details.requestId);
  if (details.type === 'main_frame') state.mainLoaded = true;
}

chrome.webRequest.onCompleted.addListener(handleCompleted, { urls: ['<all_urls>'] });

function reloadTabOnce(tabId) {
  const now = Date.now();
  if (now - (lastReloadByTab.get(tabId) || 0) < RELOAD_COOLDOWN) return;
  lastReloadByTab.set(tabId, now);
  setTimeout(() => {
    chrome.tabs.reload(tabId, { bypassCache: true }, () => {
      // Вкладку могли закрыть — это нормально.
      void chrome.runtime.lastError;
    });
  }, 900);
}

// ===================== НАВИГАЦИЯ =====================

chrome.webNavigation.onErrorOccurred.addListener((details) => {
  const state = tabLoadTimers.get(details.tabId);
  if (state) state.pendingRequests.delete(details.requestId);

  if (details.tabId >= 0 && details.url && details.error) {
    try { rememberTabDomain(details.tabId, new URL(details.url).hostname); } catch (_) { /* noop */ }
  }

  if (details.frameId !== 0) return;
  if (!details.url || (!details.url.startsWith('http://') && !details.url.startsWith('https://'))) return;
  if (!isRetryableErrorCode(details.error)) return;
  if (!configReady || !cachedConfig.extensionEnabled) return;

  let url;
  try { url = new URL(details.url); } catch (_) { return; }
  const host = url.hostname;

  const proxyRule = cachedConfig.proxyList.find(s => s && s.enabled !== false && hostMatches(host, s.value, details.url));
  if (proxyRule) {
    if (isProxyErrorCode(details.error)) {
      recordProxyFailure(`${details.error} (${host})`, { reason: 'navigation' });
    }
    return;
  }

  if (isProxyErrorCode(details.error)) {
    // Прокси-ошибка при прямом маршруте — не повод добавлять домен в прокси.
    recordProxyFailure(`${details.error} (${host})`, { reason: 'navigation' });
    return;
  }

  if (cachedConfig.directList.some(s => s && s.enabled !== false && hostMatches(host, s.value, details.url))) return;
  if (!cachedConfig.autoProxyEnabled) return;

  const domain = normalizeDomain(host);
  if (!domain || !canAttemptAutoProxy(domain)) return;

  addAutoProxyRules([domain]).then(added => {
    if (!added.length) return;
    logRoute('AUTO', 'Авто-прокси', `${host} → ${added.join(', ')} (${details.error})`);
    showBadge('A');
    notifyAutoProxy(added, details.error);
    reloadTabOnce(details.tabId);
  });
});

// ===================== ОЧИСТКА ВКЛАДОК =====================

chrome.tabs.onRemoved.addListener((tabId) => {
  tabDomains.delete(tabId);
  scheduleTabDomainsSave();
  const state = tabLoadTimers.get(tabId);
  if (state && state.timeoutId) clearTimeout(state.timeoutId);
  tabLoadTimers.delete(tabId);
  lastReloadByTab.delete(tabId);
});

chrome.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
  tabDomains.delete(removedTabId);
  tabLoadTimers.delete(removedTabId);
  scheduleTabDomainsSave();
});

