// ===================== КОНФИГУРАЦИЯ =====================

let configLoadSequence = 0;

function applyConfigData(data) {
  cachedConfig.proxyList = (Array.isArray(data.proxyList) ? data.proxyList : []).filter(item => item && typeof item === 'object');
  cachedConfig.directList = (Array.isArray(data.directList) ? data.directList : []).filter(item => item && typeof item === 'object');
  cachedConfig.proxies = (Array.isArray(data.proxies) ? data.proxies : []).filter(item => item && typeof item === 'object');
  cachedConfig.activeProxyId = data.activeProxyId == null ? null : data.activeProxyId;
  cachedConfig.extensionEnabled = data.extensionEnabled !== false;
  cachedConfig.autoProxyEnabled = data.autoProxyEnabled !== false;
  cachedConfig.killSwitchEnabled = data.killSwitchEnabled === true;
}

function loadConfigFromStorage(cb) {
  const sequence = ++configLoadSequence;
  chrome.storage.local.get(CONFIG_KEYS, (data) => {
    if (sequence !== configLoadSequence) return; // уже загружена более свежая версия
    applyConfigData(data);
    if (cb) cb();
  });
}

/**
 * Принудительно перечитывает конфигурацию перед тестом/проверкой:
 * пользователь мог только что сохранить сервер, и кэш ещё не обновился.
 */
function ensureConfigFresh() {
  return new Promise((resolve) => {
    chrome.storage.local.get(CONFIG_KEYS, (data) => {
      configLoadSequence++;
      applyConfigData(data);
      resolve();
    });
  });
}

/**
 * Применяет конфигурацию. Синхронно ставит в очередь следующую попытку,
 * чтобы несколько быстрых изменений подряд не оставили устаревший PAC.
 */
function applyProxyConfigNow() {
  if (testSession || probeSession) {
    applyPending = true;
    return;
  }
  if (applyInFlight) {
    applyPending = true;
    return;
  }

  applyInFlight = true;
  const config = cachedConfig;
  const signature = configSignature(config);

  if (configReady && signature === lastAppliedSignature) {
    applyInFlight = false;
    if (applyPending) { applyPending = false; applyProxyConfigNow(); }
    else flushApplyIdleWaiters();
    return;
  }

  let value;
  if (!config.extensionEnabled) {
    clearBadge();
    value = { mode: 'direct' };
  } else {
    const pac = generatePAC(config);
    if (pac.length > 900000) {
      logRoute('ERROR', 'PAC size', `${pac.length} байт — Chrome может отклонить конфигурацию`);
    }
    value = { mode: 'pac_script', pacScript: { data: pac } };
  }

  const applyValue = () => {
    chrome.proxy.settings.set({ value, scope: 'regular' }, () => {
      const error = chrome.runtime.lastError && chrome.runtime.lastError.message;
      applyInFlight = false;

      if (error) {
        logRoute('ERROR', 'Proxy config failed', error);
        lastAppliedSignature = '';
        setIssue('config', `Не удалось применить настройки прокси: ${error}`);
        if (Date.now() - lastConfigErrorNotifyAt > 60000) {
          lastConfigErrorNotifyAt = Date.now();
          notifyUser('Proxy Manager', 'Не удалось применить настройки прокси. Откройте панель управления и проверьте конфигурацию.');
        }
      } else {
        lastAppliedSignature = signature;
        const activeProxy = findProxyById(config.proxies, config.activeProxyId);
        const configured = config.proxies.filter(isProxyConfigured).length;
        logRoute('CONFIG', 'Applied',
          `${config.extensionEnabled ? 'PAC' : 'DIRECT'} | прокси: ${configured} | правил: ${config.proxyList.length}+${config.directList.length}${activeProxy ? ` | активный: ${proxyLabel(activeProxy)}` : ''}`);
      }

      notifyConfigReady();
      if (applyPending) {
        applyPending = false;
        applyProxyConfigNow();
      } else {
        flushApplyIdleWaiters();
      }
    });
  };

  // Не переустанавливаем ту же конфигурацию: лишний set() сбрасывает
  // соединения Chrome и оставляет в логе прокси пачки
  // transaction-end-before-headers. Сверяемся с фактическим значением,
  // а не только с подписью конфигурации.
  chrome.proxy.settings.get({ incognito: false }, (current) => {
    const readError = chrome.runtime.lastError && chrome.runtime.lastError.message;
    if (!readError && isSameProxyValue(current && current.value, value)) {
      applyInFlight = false;
      lastAppliedSignature = signature;
      notifyConfigReady();
      if (applyPending) {
        applyPending = false;
        applyProxyConfigNow();
      } else {
        flushApplyIdleWaiters();
      }
      return;
    }
    applyValue();
  });
}

const applyProxyConfig = debounce(applyProxyConfigNow, 150);

