// ===================== УТИЛИТЫ =====================

function proxyLabel(proxy) {
  if (!proxy) return 'нет прокси';
  return proxy.name || `${proxy.host}:${proxy.port}`;
}

function hasProxyCredentials(proxy) {
  if (!proxy) return false;
  return String(proxy.username || '').trim() !== '' || String(proxy.password || '').trim() !== '';
}

function publicProxy(proxy) {
  if (!proxy) return null;
  return {
    id: String(proxy.id),
    name: proxy.name || '',
    host: String(proxy.host || ''),
    port: String(proxy.port || ''),
    type: normalizeProxyType(proxy.type) || String(proxy.type || ''),
    configured: isProxyConfigured(proxy),
    hasAuth: String(proxy.username || '').trim() !== '',
    socks: isSocksProxyType(proxy.type)
  };
}

function isProxyErrorCode(error) {
  return PROXY_ERRORS.some(code => String(error || '').includes(code));
}

function isRetryableErrorCode(error) {
  return ALL_RETRYABLE_ERRORS.some(code => String(error || '').includes(code));
}

function friendlyProbeError(error) {
  const message = String((error && error.message) || error || '');
  if (/abort|timeout|timed out/i.test(message)) return 'Таймаут: прокси не ответил';
  if (/failed to fetch|networkerror|load failed/i.test(message)) return 'Прокси недоступен или отклоняет соединение';
  return message || 'Не удалось проверить прокси';
}

function configSignature(config) {
  const norm = value => String(value == null ? '' : value).trim().toLowerCase();
  return JSON.stringify({
    enabled: config.extensionEnabled !== false,
    kill: config.killSwitchEnabled === true,
    active: config.activeProxyId == null ? null : String(config.activeProxyId),
    proxies: (config.proxies || []).map(p => [
      String(p.id), p.enabled !== false, normalizeProxyType(p.type), norm(p.host), String(p.port == null ? '' : p.port)
    ]),
    proxy: (config.proxyList || []).map(s => [norm(s.value), s.enabled !== false]),
    direct: (config.directList || []).map(s => [norm(s.value), s.enabled !== false])
  });
}

/**
 * Совпадает ли уже применённая конфигурация с желаемой.
 * Нужно, чтобы не вызывать chrome.proxy.settings.set впустую:
 * каждая лишняя установка сбрасывает пул соединений Chrome и оставляет
 * в логах прокси пачки transaction-end-before-headers.
 */
function isSameProxyValue(current, desired) {
  if (!current || !desired || current.mode !== desired.mode) return false;
  if (desired.mode === 'direct') return true;
  if (desired.mode === 'pac_script') {
    const applied = current.pacScript && current.pacScript.data;
    const wanted = desired.pacScript && desired.pacScript.data;
    return typeof applied === 'string' && applied === wanted;
  }
  return false;
}

function notifyConfigReady() {
  if (configReady) return;
  configReady = true;
  configReadyWaiters.splice(0).forEach(cb => cb());
}

function onConfigReady(cb) {
  if (configReady) { cb(); return; }
  configReadyWaiters.push(cb);
}

function flushApplyIdleWaiters() {
  if (applyInFlight || testSession || probeSession) return;
  applyIdleWaiters.splice(0).forEach(cb => cb());
}

function whenApplyIdle(cb) {
  if (!applyInFlight && !testSession && !probeSession) { cb(); return; }
  applyIdleWaiters.push(cb);
}

