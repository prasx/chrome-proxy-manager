// ===================== FALLBACK =====================

function recordProxyFailure(message, options) {
  const opts = options || {};
  const now = Date.now();

  // Ошибки во время теста прокси не должны переключать рабочий сервер.
  if (testSession) {
    logRoute('ERROR', 'Proxy test error', String(message || 'Ошибка прокси').slice(0, 300));
    return;
  }

  const activeProxy = findProxyById(cachedConfig.proxies, cachedConfig.activeProxyId);
  const rawMessage = String(message || 'Ошибка прокси');
  const displayMessage = activeProxy ? `${rawMessage} (${proxyLabel(activeProxy)})` : rawMessage;
  const duplicate = rawMessage === lastProxyErrorLog.message && now - lastProxyErrorLog.at < 5000;

  lastProxyError = {
    at: now,
    message: displayMessage.slice(0, 300),
    proxyId: activeProxy ? String(activeProxy.id) : null
  };

  // Chrome может прислать несколько одинаковых ошибок на один запрос —
  // не засоряем логи и не считаем их разными сбоями.
  if (duplicate) return;
  lastProxyErrorLog = { message: rawMessage, at: now };
  chrome.storage.local.set({ lastProxyError });
  logRoute('ERROR', 'Proxy error', displayMessage);
  const label = activeProxy ? proxyLabel(activeProxy) : 'Прокси';
  setIssue('proxy',
    `${label} ${proxyErrorText(rawMessage)}. Проверьте адрес и порт или выберите другой сервер.`,
    activeProxy ? activeProxy.id : null,
    displayMessage);

  if (opts.rotate === false || !activeProxy) return;
  if (!isProxyConfigured(activeProxy)) return;

  const id = String(activeProxy.id);
  const recent = (proxyFailures.get(id) || []).filter(time => now - time < FALLBACK_FAILURE_WINDOW);
  recent.push(now);
  proxyFailures.set(id, recent);

  if (recent.length < 2) return;
  proxyFailures.delete(id);
  void switchToFallbackProxy(opts.reason || 'network');
}

async function switchToFallbackProxy(reason) {
  if (!autoSwitchEnabled) return;
  const proxies = cachedConfig.proxies.filter(isProxyConfigured);
  if (proxies.length < 2) {
    const active = findProxyById(cachedConfig.proxies, cachedConfig.activeProxyId);
    setIssue('proxy', active
      ? `Прокси ${proxyLabel(active)} недоступен, резервных серверов нет`
      : 'Прокси недоступен, резервных серверов нет');
    return;
  }
  if (Date.now() - lastFallbackAt < FALLBACK_COOLDOWN) return;

  const switched = await switchToBestProxy(cachedConfig.activeProxyId);
  if (!switched) return;
  logRoute('AUTO', 'Proxy fallback', `переключение по приоритету: доступность → пинг (${reason})`);
}

