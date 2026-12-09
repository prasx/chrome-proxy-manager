// ===================== УСТАНОВКА / СТАРТ / БУДИЛЬНИКИ =====================

chrome.runtime.onInstalled.addListener((details) => {
  chrome.storage.local.get(
    ['proxyList', 'directList', 'proxies', 'activeProxyId', 'installDate', 'lastUpdateDate',
      'extensionEnabled', 'autoProxyEnabled', 'autoProxyTimeoutEnabled', 'autoProxyTimeout',
      'killSwitchEnabled', 'lastLogCleanup'],
    (data) => {
      const proxies = Array.isArray(data.proxies) ? data.proxies : [];
      let activeProxyId = data.activeProxyId == null ? null : data.activeProxyId;

      if (activeProxyId != null && !findProxyById(proxies, activeProxyId)) {
        activeProxyId = proxies.length > 0 ? proxies[0].id : null;
      }
      if (proxies.length === 0) activeProxyId = null;

      const defaults = {
        proxyList: (Array.isArray(data.proxyList) ? data.proxyList : []).filter(item => item && typeof item === 'object'),
        directList: (Array.isArray(data.directList) ? data.directList : []).filter(item => item && typeof item === 'object'),
        proxies: proxies.filter(item => item && typeof item === 'object'),
        activeProxyId,
        extensionEnabled: data.extensionEnabled !== false,
        autoProxyEnabled: data.autoProxyEnabled !== false,
        autoProxyTimeoutEnabled: data.autoProxyTimeoutEnabled === true,
        autoProxyTimeout: Math.min(30, Math.max(2, parseInt(data.autoProxyTimeout, 10) || 5)),
        killSwitchEnabled: data.killSwitchEnabled === true
      };

      if (!data.installDate) defaults.installDate = Date.now();
      if (!data.lastLogCleanup) defaults.lastLogCleanup = Date.now();
      if (details.reason === 'update') defaults.lastUpdateDate = Date.now();

      chrome.storage.local.set(defaults, () => {
        configLoadSequence++;
        cachedConfig.proxyList = defaults.proxyList;
        cachedConfig.directList = defaults.directList;
        cachedConfig.proxies = defaults.proxies;
        cachedConfig.activeProxyId = defaults.activeProxyId;
        cachedConfig.extensionEnabled = defaults.extensionEnabled;
        cachedConfig.autoProxyEnabled = defaults.autoProxyEnabled;
        cachedConfig.killSwitchEnabled = defaults.killSwitchEnabled;
        applyProxyConfigNow();
      });
    }
  );

  createContextMenu();
  applyStoredWebrtcPolicy();

  if (details.reason === 'install') {
    chrome.storage.local.set({ onboardingComplete: false }, () => {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/onboarding/onboarding.html') });
    });
  }
});

chrome.runtime.onStartup.addListener(() => {
  loadConfigFromStorage(() => {
    applyProxyConfigNow();
    applyStoredWebrtcPolicy();
  });
});

chrome.storage.onChanged.addListener((changes) => {
  // Пользователь очистил логи — не дописываем в них старый буфер.
  if (changes.routeLogs && changes.routeLogs.newValue === '') {
    logEpoch++;
    logBuffer = '';
    if (logFlushTimer) { clearTimeout(logFlushTimer); logFlushTimer = null; }
  }

  if (changes.notificationsEnabled) {
    notificationsEnabled = changes.notificationsEnabled.newValue !== false;
    // При выключении убираем уже показанные уведомления из центра Windows.
    if (!notificationsEnabled && chrome.notifications && chrome.notifications.getAll) {
      chrome.notifications.getAll((all) => {
        Object.keys(all || {}).forEach(id => chrome.notifications.clear(id));
      });
    }
  }

  if (changes.uiLanguage) {
    uiLanguage = changes.uiLanguage.newValue === 'en' ? 'en' : 'ru';
  }

  if (changes.autoSwitchEnabled) {
    autoSwitchEnabled = changes.autoSwitchEnabled.newValue !== false;
  }

  if (changes.syncEnabled) {
    syncEnabled = changes.syncEnabled.newValue === true;
    if (syncEnabled) pushSync();
  }
  if (syncEnabled && !syncApplying && SYNC_KEYS.some(key => changes[key])) {
    scheduleSyncPush();
  }

  const relevant = ['proxyList', 'directList', 'proxies', 'activeProxyId', 'extensionEnabled', 'autoProxyEnabled', 'killSwitchEnabled'];
  if (!relevant.some(key => changes[key])) return;

  loadConfigFromStorage(() => {
    if (testSession) applyPending = true;
    else applyProxyConfig();
  });
});

if (chrome.storage.sync && chrome.storage.sync.onChanged) {
  chrome.storage.sync.onChanged.addListener((changes) => {
    if (!syncEnabled || syncApplying) return;
    const updates = {};
    Object.keys(changes).forEach(key => {
      if (SYNC_KEYS.includes(key) && changes[key].newValue !== undefined) {
        updates[key] = changes[key].newValue;
      }
    });
    if (Object.keys(updates).length === 0) return;
    syncApplying = true;
    chrome.storage.local.set(updates, () => {
      syncApplying = false;
      logRoute('CONFIG', 'Sync', 'получены изменения из chrome.storage.sync');
    });
  });
}

chrome.alarms.onAlarm.addListener((alarm) => {  if (alarm.name === RESTORE_ALARM) {
    if (testSession) {
      logRoute('CONFIG', 'Test restored', 'Тестовый режим снят по таймауту');
      testSession = null;
    }
    lastAppliedSignature = '';
    applyProxyConfigNow();
    return;
  }

  if (alarm.name === MAINTENANCE_ALARM) {
    flushLogs();
    saveStatsNow();
    maybeCleanupLogs();
    return;
  }

  if (alarm.name === HEALTH_ALARM) {
    void checkActiveProxyHealth();
  }
});

if (chrome.alarms) {
  chrome.alarms.create(MAINTENANCE_ALARM, { periodInMinutes: 30 });
  chrome.alarms.create(HEALTH_ALARM, { periodInMinutes: 1 });
}

if (chrome.notifications && chrome.notifications.onClicked) {
  chrome.notifications.onClicked.addListener((notificationId) => {
    chrome.notifications.clear(notificationId);
    chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/dashboard/dashboard.html#activity') });
  });
}

// ===================== ИНИЦИАЛИЗАЦИЯ =====================

restoreTabDomains();
initStats();
loadNotificationPreference();
loadAutoSwitchPreference();
loadSyncPreference();
loadUiLanguage();

chrome.storage.local.get(['lastProxyError', 'lastIssue'], (data) => {
  if (data.lastProxyError && typeof data.lastProxyError === 'object') {
    lastProxyError = data.lastProxyError;
  }
  if (data.lastIssue && typeof data.lastIssue === 'object') {
    lastIssue = data.lastIssue;
    // После перезапуска service worker возвращаем точку, если проблема свежая.
    if (Date.now() - Number(lastIssue.at || 0) < 30 * 60 * 1000) {
      const isInfo = lastIssue.kind === 'fallback';
      setIconDot(isInfo ? 'info' : 'error', isInfo ? INFO_DOT_TTL : 0);
    }
  }
});

loadConfigFromStorage(() => {
  applyProxyConfigNow();
  applyStoredWebrtcPolicy();
  maybeCleanupLogs();
});
