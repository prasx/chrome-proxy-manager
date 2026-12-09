// ===================== ВАЛИДАЦИЯ =====================

/**
 * Валидация IPv4/IPv6 (IPv6 проверяется через URL).
 */
function isValidIP(ip) {
  if (!ip || typeof ip !== 'string') return false;
  const value = ip.trim().replace(/^\[|\]$/g, '');
  const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
  if (ipv4Regex.test(value)) {
    return value.split('.').every(part => {
      const num = parseInt(part, 10);
      return num >= 0 && num <= 255;
    });
  }
  if (!value.includes(':')) return false;
  try {
    new URL('http://[' + value + ']');
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Валидация hostname (RFC 1123, допускается localhost).
 */
function isValidHostname(hostname) {
  if (!hostname || typeof hostname !== 'string') return false;
  const value = hostname.trim().replace(/\.$/, '');
  if (!value || value.length > 253) return false;
  return /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(value);
}

/**
 * Валидация порта (1–65535).
 */
function isValidPort(port) {
  if (port === null || port === undefined) return false;
  const value = String(port).trim();
  if (!/^\d+$/.test(value)) return false;
  const portNum = parseInt(value, 10);
  return Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535;
}

/**
 * Валидация хоста прокси (IP или hostname, IPv6 можно в скобках).
 */
function isValidProxyHost(host) {
  if (!host || typeof host !== 'string') return false;
  const value = host.trim().replace(/^\[|\]$/g, '');
  return isValidIP(value) || isValidHostname(value);
}

/**
 * Допустимые типы прокси в PAC-скрипте.
 */
const PROXY_TYPES = {
  PROXY: 'PROXY',
  HTTP: 'PROXY',
  HTTPS: 'HTTPS',
  SOCKS: 'SOCKS',
  SOCKS4: 'SOCKS',
  SOCKS5: 'SOCKS5'
};

/**
 * Приводит тип прокси к значению, которое понимает PAC.
 * @returns {string|null}
 */
function normalizeProxyType(type) {
  return PROXY_TYPES[String(type || '').trim().toUpperCase()] || null;
}

/**
 * SOCKS-прокси: Chrome не умеет авторизоваться на них через расширение.
 */
function isSocksProxyType(type) {
  const normalized = normalizeProxyType(type);
  return normalized === 'SOCKS' || normalized === 'SOCKS5';
}

/**
 * Человеческое название типа прокси для интерфейса.
 */
function displayProxyType(type) {
  const normalized = normalizeProxyType(type);
  if (normalized === 'PROXY') return 'HTTP';
  if (normalized === 'SOCKS') return 'SOCKS4';
  return normalized || '—';
}

/**
 * Проверяет, что прокси-сервер настроен (валидные тип, хост и порт).
 */
function isProxyConfigured(proxy) {
  return Boolean(
    proxy &&
    proxy.enabled !== false &&
    isValidProxyHost(proxy.host) &&
    isValidPort(proxy.port) &&
    normalizeProxyType(proxy.type)
  );
}

