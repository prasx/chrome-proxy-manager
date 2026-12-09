/**
 * Синхронизация правил и настроек через chrome.storage.sync.
 * Серверы и пароли не синхронизируются.
 */
const SYNC_KEYS = [
  'proxyList', 'directList', 'extensionEnabled', 'autoProxyEnabled', 'autoSwitchEnabled',
  'autoProxyTimeoutEnabled', 'autoProxyTimeout', 'autoAddRelated', 'webrtcProtectionEnabled',
  'killSwitchEnabled', 'notificationsEnabled'
];
let syncEnabled = false;
let syncApplying = false;
let syncPushTimer = null;

function loadSyncPreference() {
  chrome.storage.local.get(['syncEnabled'], (data) => {
    syncEnabled = data.syncEnabled === true;
  });
}

function pushSync() {
  if (!syncEnabled || syncApplying || !chrome.storage.sync) return;
  chrome.storage.local.get(SYNC_KEYS, (data) => {
    const updates = {};
    for (const key of SYNC_KEYS) {
      if (data[key] === undefined) continue;
      let size = 0;
      try { size = JSON.stringify({ [key]: data[key] }).length; } catch (_) { continue; }
      if (size > 7800) {
        logRoute('ERROR', 'Sync', `поле ${key} слишком большое для chrome.storage.sync (${size} байт)`);
        continue;
      }
      updates[key] = data[key];
    }
    if (Object.keys(updates).length === 0) return;
    chrome.storage.sync.set(updates, () => {
      if (chrome.runtime.lastError) {
        logRoute('ERROR', 'Sync', chrome.runtime.lastError.message);
      }
    });
  });
}

function scheduleSyncPush() {
  if (!syncEnabled || syncPushTimer) return;
  syncPushTimer = setTimeout(() => {
    syncPushTimer = null;
    pushSync();
  }, 600);
}

function pullSync() {
  return new Promise((resolve) => {
    if (!chrome.storage.sync) { resolve(false); return; }
    chrome.storage.sync.get(SYNC_KEYS, (data) => {
      const updates = {};
      for (const key of SYNC_KEYS) {
        if (data[key] !== undefined) updates[key] = data[key];
      }
      if (Object.keys(updates).length === 0) { resolve(false); return; }
      syncApplying = true;
      chrome.storage.local.set(updates, () => {
        syncApplying = false;
        logRoute('CONFIG', 'Sync', 'правила и настройки загружены из chrome.storage.sync');
        resolve(true);
      });
    });
  });
}

