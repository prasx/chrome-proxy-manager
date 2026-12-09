// ===================== PAC =====================

/**
 * Экранирует спецсимволы для вставки строки в PAC-скрипт.
 */
function escapePacString(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

/**
 * Форматирует адрес прокси для PAC (IPv6 — в квадратных скобках).
 */
function formatProxyAddress(host, port) {
  const value = String(host || '').trim().replace(/^\[|\]$/g, '');
  const address = value.includes(':') ? '[' + value + ']' : value;
  return address + ':' + String(port).trim();
}

/**
 * Строка одного прокси для PAC: "SOCKS5 127.0.0.1:1080".
 */
function proxyToPacString(proxy) {
  const type = normalizeProxyType(proxy && proxy.type);
  if (!type || !proxy) return '';
  return `${type} ${formatProxyAddress(proxy.host, proxy.port)}`;
}

/**
 * Строит цепочку фоллбэка для PAC-скрипта.
 * Активный прокси — первый, остальные — по порядку. Дубликаты убираются.
 * Kill Switch: цепочка заканчивается на прокси (без DIRECT).
 * @returns {string|null}
 */
function buildProxyReturnChain(proxies, activeProxy, killSwitch) {
  const valid = (proxies || []).filter(isProxyConfigured);
  if (valid.length === 0) return null;

  const seen = new Set();
  const chain = [];
  const addProxy = (proxy) => {
    const pac = proxyToPacString(proxy);
    const key = pac.toLowerCase();
    if (pac && !seen.has(key)) {
      seen.add(key);
      chain.push(pac);
    }
  };

  if (activeProxy) {
    const active = valid.find(p => sameProxyId(p.id, activeProxy.id));
    if (active) addProxy(active);
  }
  valid.forEach(addProxy);
  if (chain.length === 0) return null;

  const result = chain.join('; ');
  return killSwitch ? result : result + '; DIRECT';
}

/**
 * Одна строка условия внутри PAC-функции.
 */
function generatePACondition(pattern, result) {
  const { hostPart, pathPart } = splitRulePattern(pattern);
  const res = escapePacString(result);
  const conditions = [];

  if (hostPart && hostPart !== '*') {
    if (hostPart.startsWith('*.')) {
      const domain = escapePacString(hostPart.slice(2));
      conditions.push(`(host === "${domain}" || host.endsWith(".${domain}"))`);
    } else if (hostPart.includes('*')) {
      const source = escapePacString('^' + globToRegexSource(hostPart) + '$');
      conditions.push(`new RegExp("${source}", "i").test(host)`);
    } else {
      const domain = escapePacString(hostPart);
      conditions.push(`(host === "${domain}" || host.endsWith(".${domain}"))`);
    }
  }

  if (pathPart) {
    if (pathPart.includes('*')) {
      const source = escapePacString(globToRegexSource(pathPart));
      conditions.push(`new RegExp("${source}", "i").test(url)`);
    } else {
      const path = escapePacString(pathPart);
      conditions.push(`url.toLowerCase().indexOf("${path}") !== -1`);
    }
  }

  if (conditions.length === 0) return '';
  return `  if (${conditions.join(' && ')}) return "${res}";\n`;
}

/**
 * Сервисы определения внешнего IP. PAC всегда пускает их строго через активный
 * прокси, чтобы проверка показывала состояние выбранного сервера, а не
 * резервного и не прямое подключение.
 *
 * Список должен совпадать с IP_CHECK_ENDPOINTS в background/testing.js: если сервис
 * недоступен через прокси, проверка переключается на следующий, а не считает
 * рабочий прокси мёртвым.
 */
const IP_CHECK_HOSTS = ['api.ipify.org', 'api64.ipify.org', 'ipinfo.io'];

/**
 * Условие PAC «это запрос к сервису проверки IP».
 * @returns {string}
 */
function buildIpCheckCondition() {
  return IP_CHECK_HOSTS
    .map(host => `host === "${host}" || host.endsWith(".${host}")`)
    .join(' || ');
}

/**
 * Генерирует PAC-скрипт на основе конфигурации.
 * Проверка внешнего IP идёт строго через активный прокси:
 * так тест показывает состояние выбранного сервера, а не резервного.
 * @param {object} config
 * @returns {string}
 */
function generatePAC(config) {
  const cfg = config || {};
  const killSwitch = cfg.killSwitchEnabled === true;
  const activeProxy = findProxyById(cfg.proxies || [], cfg.activeProxyId);
  const chain = buildProxyReturnChain(cfg.proxies || [], activeProxy, killSwitch);
  const activeRoute = isProxyConfigured(activeProxy) ? proxyToPacString(activeProxy) : 'DIRECT';

  const ipCheck = `  if (${buildIpCheckCondition()}) return "${escapePacString(activeRoute)}";\n`;

  if (!chain) {
    return 'function FindProxyForURL(url, host) {\n' + ipCheck +
      (killSwitch ? '  return "PROXY 0.0.0.0:0";\n}' : '  return "DIRECT";\n}');
  }

  const directRules = [];
  const directSeen = new Set();
  (cfg.directList || []).forEach(site => {
    if (!site || site.enabled === false) return;
    const pattern = String(site.value || '').trim().toLowerCase();
    if (!pattern || directSeen.has(pattern) || !isValidDomain(pattern)) return;
    directSeen.add(pattern);
    directRules.push(generatePACondition(pattern, 'DIRECT'));
  });

  const proxyRules = [];
  const proxySeen = new Set();
  (cfg.proxyList || []).forEach(site => {
    if (!site || site.enabled === false) return;
    const pattern = String(site.value || '').trim().toLowerCase();
    if (!pattern || proxySeen.has(pattern) || directSeen.has(pattern) || !isValidDomain(pattern)) return;
    proxySeen.add(pattern);
    proxyRules.push(generatePACondition(pattern, chain));
  });

  let code = 'function FindProxyForURL(url, host) {\n';
  code += '  host = host.toLowerCase().replace(/\\.$/, "");\n';
  code += ipCheck;
  code += directRules.join('');
  code += proxyRules.join('');
  code += killSwitch
    ? '  return "PROXY 0.0.0.0:0";\n}'
    : '  return "DIRECT";\n}';
  return code;
}

/**
 * Подбирает прокси для HTTP-авторизации по challenger'у.
 * Пароль отдаётся только при точном совпадении host:port с настроенным
 * прокси (если таких несколько — активному). Никаких догадок «по порту»
 * или «единственному серверу»: иначе чужой прокси может запросить пароль.
 * @returns {object|null}
 */
function findProxyForAuthChallenge(challenger, proxies, activeProxyId) {
  const normalizeHost = value => String(value || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const withCredentials = (proxies || []).filter(p =>
    isProxyConfigured(p) && String(p.username || '').trim() !== ''
  );
  if (withCredentials.length === 0) return null;

  const host = normalizeHost(challenger && challenger.host);
  const port = challenger ? parseInt(challenger.port, 10) : NaN;
  if (!host || !Number.isFinite(port)) return null;

  const exact = withCredentials.filter(p =>
    normalizeHost(p.host) === host && parseInt(p.port, 10) === port
  );
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) {
    return exact.find(p => sameProxyId(p.id, activeProxyId)) || exact[0];
  }
  return null;
}

