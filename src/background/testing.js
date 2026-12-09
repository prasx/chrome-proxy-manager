// ===================== ТЕСТ ПРОКСИ =====================

function setProxyValue(value) {
  return new Promise((resolve, reject) => {
    chrome.proxy.settings.set({ value, scope: 'regular' }, () => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve();
    });
  });
}

function buildTestPac(proxy) {
  const route = escapePacString(proxyToPacString(proxy));
  const hosts = IP_CHECK_HOSTS.concat(['www.gstatic.com', 'cp.cloudflare.com']);
  const probe = hosts
    .map(host => `(host.toLowerCase() === "${host}" || host.toLowerCase().endsWith(".${host}"))`)
    .join(' || ');
  const probeLine = `  if (${probe}) return "${route}";\n`;
  const marker = 'function FindProxyForURL(url, host) {\n';
  const normal = generatePAC(cachedConfig);

  // Остальной трафик продолжает идти по обычным правилам, а не напрямую.
  if (normal.includes(marker)) {
    return normal.replace(marker, marker + probeLine);
  }
  return `function FindProxyForURL(url, host){${probeLine}return "DIRECT";}`;
}

/** Сервисы определения IP: должны совпадать с IP_CHECK_HOSTS в shared/pac.js. */
const IP_CHECK_ENDPOINTS = [
  { url: 'https://api.ipify.org?format=json', parse: data => data && (data.ip || data.origin) },
  { url: 'https://ipinfo.io/json', parse: data => data && data.ip }
];

/**
 * Возвращает первый успешный результат. Запросы идут параллельно: один из
 * сервисов проверки IP может быть заблокирован прокси, и последовательный
 * перебор превращал бы рабочий прокси в «недоступный».
 */
function firstSuccessful(tasks) {
  return new Promise((resolve, reject) => {
    const list = tasks || [];
    if (list.length === 0) {
      reject(new Error('Нет адресов для проверки'));
      return;
    }
    let pending = list.length;
    const errors = [];
    list.forEach(task => {
      Promise.resolve().then(task).then(resolve, (error) => {
        errors.push(error);
        pending -= 1;
        if (pending === 0) reject(errors[0] || new Error('Проверка не удалась'));
      });
    });
  });
}

function withCacheBuster(url) {
  return url + (url.includes('?') ? '&' : '?') + '_=' + Date.now();
}

async function fetchExternalIp(options = {}) {
  const timeoutMs = Math.max(800, Math.min(15000, Number(options.timeoutMs) || 6000));
  const started = Date.now();

  return firstSuccessful(IP_CHECK_ENDPOINTS.map(endpoint => async () => {
    const response = await fetch(withCacheBuster(endpoint.url), {
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const ip = endpoint.parse(await response.json());
    if (!ip) throw new Error('Пустой ответ от сервиса проверки IP');
    return { ip: String(ip), latencyMs: Date.now() - started };
  }));
}

/**
 * Лёгкий ping через уже настроенный прокси: 204-ответ без тела.
 * Используется для фоновой проверки резервных серверов.
 */
async function fetchFastPing(options = {}) {
  const allEndpoints = [
    'https://www.gstatic.com/generate_204',
    'https://cp.cloudflare.com/generate_204'
  ];
  // Для диагностики типа достаточно одного адреса: каждый лишний запрос —
  // ещё одно соединение к прокси с чужим протоколом.
  const endpoints = options.firstOnly ? allEndpoints.slice(0, 1) : allEndpoints;
  const timeoutMs = Math.max(600, Math.min(6000, Number(options.timeoutMs) || 3000));
  const started = Date.now();

  return firstSuccessful(endpoints.map(endpoint => async () => {
    const response = await fetch(withCacheBuster(endpoint), {
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok && response.status !== 204) throw new Error('HTTP ' + response.status);
    return { latencyMs: Date.now() - started };
  }));
}

/**
 * Ставит тестовый PAC для одного прокси и делает пробу через него.
 * Вызывающий обязан удерживать testSession, иначе обычная конфигурация
 * перезапишет PAC во время проверки.
 */
async function probeThroughProxy(proxy, options = {}) {
  const opts = options || {};
  await setProxyValue({
    mode: 'pac_script',
    pacScript: { data: buildTestPac(proxy) }
  });
  // settings.set отдаёт колбэк раньше, чем сетевой стек полностью переключится
  // на новый PAC. Запрос, отправленный в этот момент, Chrome может отменить,
  // закрыв соединение с прокси до заголовков.
  await wait(300);
  return opts.fast
    ? fetchFastPing({ timeoutMs: opts.timeoutMs, firstOnly: opts.firstOnly === true })
    : fetchExternalIp({ timeoutMs: opts.timeoutMs });
}

/**
 * Типы, которыми стоит проверить прокси, если текущий не отвечает.
 * Типичный признак — прокси видит TCP-соединение, но не HTTP-запрос:
 * клиент говорит SOCKS-рукопожатием или TLS вместо CONNECT.
 * @returns {string[]}
 */
function alternateProxyTypes(type) {
  const normalized = normalizeProxyType(type);
  if (normalized === 'SOCKS' || normalized === 'SOCKS5') return ['PROXY', 'HTTPS'];
  if (normalized === 'HTTPS') return ['PROXY', 'SOCKS5'];
  if (normalized === 'PROXY') return ['HTTPS', 'SOCKS5'];
  return [];
}

function typeMismatchMessage(proxy, workingType) {
  const current = displayProxyType(proxy && proxy.type);
  const working = displayProxyType(workingType);
  return `Неверный тип: сервер работает как ${working}, а выбран ${current}. Смените тип в настройках сервера.`;
}

/** Ошибки Chrome по запросам к сервисам проверки IP за последние секунды. */
let probeNetErrors = [];

function rememberProbeNetError(details) {
  if (!details || !details.error) return;
  let host = '';
  try { host = new URL(details.url).hostname.toLowerCase(); } catch (_) { return; }
  const isProbe = IP_CHECK_HOSTS.some(base => host === base || host.endsWith('.' + base));
  if (!isProbe) return;
  probeNetErrors.push({ code: String(details.error), at: Date.now() });
  if (probeNetErrors.length > 20) probeNetErrors = probeNetErrors.slice(-20);
}

function lastProbeNetError(windowMs = 15000) {
  const cutoff = Date.now() - windowMs;
  for (let i = probeNetErrors.length - 1; i >= 0; i -= 1) {
    if (probeNetErrors[i].at >= cutoff) return probeNetErrors[i].code;
  }
  return '';
}

function describeNetError(code) {
  const value = String(code || '');
  if (/ERR_SOCKS_CONNECTION_FAILED|ERR_SOCKS_CONNECTION_HOST_UNREACHABLE/.test(value)) {
    return ' Chrome не установил SOCKS-соединение — вероятно, неверный тип прокси.';
  }
  if (/ERR_PROXY_CONNECTION_FAILED/.test(value)) {
    return ' Chrome не смог соединиться с прокси.';
  }
  if (/ERR_TUNNEL_CONNECTION_FAILED/.test(value)) {
    return ' Прокси не пропускает HTTPS-туннель (CONNECT).';
  }
  if (/ERR_PROXY_AUTH_UNSUPPORTED|ERR_PROXY_AUTH_REQUESTED/.test(value)) {
    return ' Прокси требует авторизацию, и учётные данные не приняты.';
  }
  if (/ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_CONNECTION_ABORTED/.test(value)) {
    return ' Соединение с прокси сброшено — проверьте фаервол, DPI и порт прокси.';
  }
  if (/ERR_CONNECTION_REFUSED/.test(value)) {
    return ' Порт прокси закрыт или сервис не слушает.';
  }
  if (/ERR_ADDRESS_UNREACHABLE|ERR_NETWORK_ACCESS_DENIED/.test(value)) {
    return ' Адрес прокси недоступен из этой сети.';
  }
  if (/ERR_TIMED_OUT|ERR_CONNECTION_TIMED_OUT/.test(value)) {
    return ' Таймаут соединения.';
  }
  if (/ERR_CERT|ERR_SSL/.test(value)) {
    return ' Ошибка TLS с прокси — проверьте, нужен ли тип HTTPS.';
  }
  return value ? ` Код ошибки Chrome: ${value}.` : '';
}

/**
 * Chrome не передаёт логин и пароль для SOCKS4/SOCKS5: в рукопожатии он
 * предлагает только «без авторизации». Если пользователь их указал, прямо
 * говорим об ограничении, а не показываем «недоступен».
 */
function describeSocksAuthHint(proxy) {
  if (!proxy || !isSocksProxyType(proxy.type)) return '';
  if (String(proxy.username || '').trim() === '' && String(proxy.password || '').trim() === '') return '';
  return ' Chrome не поддерживает логин и пароль для SOCKS4/5 — если сервер требует авторизацию, нужна привязка по IP или HTTP-прокси.';
}

function failureMessage(error, proxy) {
  const base = friendlyProbeError(error).replace(/[.\s]+$/, '');
  const netHint = /таймаут/i.test(base) ? '' : describeNetError(lastProbeNetError());
  return base.charAt(0).toUpperCase() + base.slice(1) + '.' + netHint + describeSocksAuthHint(proxy);
}

/**
 * Разбор провала явной проверки:
 * 1) прокси может работать, а сервис определения IP — блокироваться;
 * 2) прокси может говорить другим протоколом, чем указан в настройках.
 * @returns {Promise<null|{kind: 'tunnel-ok'|'type-mismatch', latencyMs: number, workingType?: string, message?: string}>}
 */
async function diagnoseProxyProblem(proxy, options = {}) {
  const timeoutMs = Math.min(2500, Number(options.timeoutMs) || 2500);

  try {
    const ping = await probeThroughProxy(proxy, { fast: true, timeoutMs, firstOnly: true });
    return { kind: 'tunnel-ok', latencyMs: ping.latencyMs };
  } catch (_) { /* проверяем альтернативный тип */ }

  const candidates = alternateProxyTypes(proxy.type);
  if (candidates.length === 0) return null;

  // Эти запросы намеренно идут «чужим» протоколом в тот же порт:
  // в логе Squid они выглядят как invalid-request. Так проверяется тип.
  logRoute('CONFIG', 'Type check',
    `${proxyLabel(proxy)} — пробуем ${candidates.map(displayProxyType).join(', ')}`);

  for (const type of candidates) {
    try {
      const candidate = { ...proxy, type };
      const ping = await probeThroughProxy(candidate, { fast: true, timeoutMs, firstOnly: true });
      return {
        kind: 'type-mismatch',
        workingType: type,
        message: typeMismatchMessage(proxy, type),
        latencyMs: ping.latencyMs
      };
    } catch (_) { /* пробуем следующий тип */ }
  }
  return null;
}

async function runProxyTest(proxyId, options = {}) {
  const opts = options || {};
  if (testSession) {
    return { success: false, error: 'busy', message: 'Другой тест уже выполняется' };
  }

  const proxy = findProxyById(cachedConfig.proxies, proxyId);
  if (!proxy) {
    return { success: false, error: 'not-found', message: 'Прокси не найден' };
  }
  if (!isProxyConfigured(proxy)) {
    return { success: false, error: 'invalid', message: 'Заполните хост и порт прокси' };
  }

  testSession = { proxyId: String(proxy.id), startedAt: Date.now() };
  if (chrome.alarms) {
    chrome.alarms.create(RESTORE_ALARM, { when: Date.now() + 30000 });
  }

  try {
    const timeoutMs = opts.timeoutMs || (opts.fast ? undefined : 8000);
    const probe = await probeThroughProxy(proxy, { fast: opts.fast, timeoutMs });
    recordProxyHealth(proxy, 'online', probe);
    if (!opts.quiet) {
      logRoute('CONFIG', 'Proxy test',
        `${proxyLabel(proxy)}${probe.ip ? ` → ${probe.ip}` : ''} (${probe.latencyMs} мс)`);
    }
    return {
      success: true,
      ip: probe.ip || null,
      latencyMs: probe.latencyMs,
      proxy: publicProxy(proxy)
    };
  } catch (error) {
    const diagnosis = opts.diagnose !== false && !opts.fast
      ? await diagnoseProxyProblem(proxy, { timeoutMs: opts.timeoutMs })
      : null;

    if (diagnosis && diagnosis.kind === 'tunnel-ok') {
      recordProxyHealth(proxy, 'online', { latencyMs: diagnosis.latencyMs });
      if (!opts.quiet) {
        logRoute('CONFIG', 'Proxy test',
          `${proxyLabel(proxy)} — туннель работает, сервис определения IP недоступен (${diagnosis.latencyMs} мс)`);
      }
      return {
        success: true,
        ip: null,
        latencyMs: diagnosis.latencyMs,
        note: 'ip-service-unreachable',
        message: 'Прокси работает, но сервис определения IP недоступен',
        proxy: publicProxy(proxy)
      };
    }

    if (diagnosis && diagnosis.kind === 'type-mismatch') {
      recordProxyHealth(proxy, 'offline', { message: diagnosis.message });
      if (!opts.quiet) {
        logRoute('ERROR', 'Proxy test failed', `${proxyLabel(proxy)} — ${diagnosis.message}`);
      }
      return {
        success: false,
        error: 'type-mismatch',
        message: diagnosis.message,
        suggestedType: diagnosis.workingType,
        proxy: publicProxy(proxy)
      };
    }

    const message = failureMessage(error, proxy);
    recordProxyHealth(proxy, 'offline', { message });
    if (!opts.quiet) {
      logRoute('ERROR', 'Proxy test failed', `${proxyLabel(proxy)} — ${message}`);
    }
    return { success: false, error: 'unreachable', message, proxy: publicProxy(proxy) };
  } finally {
    testSession = null;
    if (chrome.alarms) chrome.alarms.clear(RESTORE_ALARM);
    lastAppliedSignature = '';
    applyProxyConfigNow();
  }
}

async function probeActiveProxy(options = {}) {
  const opts = options || {};
  if (testSession) {
    return { success: false, error: 'busy', message: 'Идёт тест прокси' };
  }
  if (!cachedConfig.extensionEnabled) {
    return { success: false, error: 'disabled', message: 'Прокси выключен' };
  }

  const activeProxy = findProxyById(cachedConfig.proxies, cachedConfig.activeProxyId);
  if (!isProxyConfigured(activeProxy)) {
    return { success: false, error: 'no-active-proxy', message: 'Прокси не выбран или настроен не полностью' };
  }

  probeSession = true;
  try {
    const probe = await fetchExternalIp({ timeoutMs: opts.timeoutMs || 6000 });
    recordProxyHealth(activeProxy, 'online', probe);
    // Проверка прошла: соединение в порядке, информационная точка не нужна.
    if (iconDotState === 'info') clearIconDot();
    return {
      success: true,
      ip: probe.ip,
      latencyMs: probe.latencyMs,
      proxy: publicProxy(activeProxy)
    };
  } catch (error) {
    const message = failureMessage(error, activeProxy);
    recordProxyHealth(activeProxy, 'offline', { message });
    if (!opts.quiet) {
      logRoute('ERROR', 'Proxy prober', `${proxyLabel(activeProxy)} — ${message}`);
    }
    return { success: false, error: 'unreachable', message, proxy: publicProxy(activeProxy) };
  } finally {
    probeSession = false;
    if (applyPending) {
      applyPending = false;
      applyProxyConfigNow();
    } else {
      flushApplyIdleWaiters();
    }
  }
}

