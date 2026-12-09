// ============= SETTINGS — КЭШ =============

let settings = {
  extensionEnabled: true, autoProxyEnabled: true,
  autoProxyTimeoutEnabled: false, autoProxyTimeout: 5, autoAddRelated: false,
  webrtcProtectionEnabled: false, killSwitchEnabled: false, notificationsEnabled: true,
  autoSwitchEnabled: true,
  syncEnabled: false,
  uiLanguage: 'ru',
  proxyList: [], directList: []
};

// ============= ЗАГРУЗКА =============

function loadSettings(cb) {
  chrome.storage.local.get(['extensionEnabled', 'autoProxyEnabled', 'autoProxyTimeoutEnabled', 'autoProxyTimeout', 'autoAddRelated', 'webrtcProtectionEnabled', 'killSwitchEnabled', 'notificationsEnabled', 'autoSwitchEnabled', 'syncEnabled', 'uiLanguage', 'proxyList', 'directList'], (d) => {
    settings.extensionEnabled = d.extensionEnabled !== false;
    settings.autoProxyEnabled = d.autoProxyEnabled !== false;
    settings.autoProxyTimeoutEnabled = d.autoProxyTimeoutEnabled === true;
    settings.autoProxyTimeout = parseInt(d.autoProxyTimeout, 10) || 5;
    settings.autoAddRelated = d.autoAddRelated === true;
    settings.webrtcProtectionEnabled = d.webrtcProtectionEnabled === true;
    settings.killSwitchEnabled = d.killSwitchEnabled === true;
    settings.notificationsEnabled = d.notificationsEnabled !== false;
    settings.autoSwitchEnabled = d.autoSwitchEnabled !== false;
    settings.syncEnabled = d.syncEnabled === true;
    settings.uiLanguage = d.uiLanguage === 'en' ? 'en' : 'ru';
    settings.proxyList = d.proxyList || [];
    settings.directList = d.directList || [];
    renderAll();
    if (cb) cb();
  });
}

// ============= ВКЛАДКИ =============

const tabs = document.querySelectorAll('.settings-nav-item');
const sections = document.querySelectorAll('.settings-section');

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const id = tab.dataset.tab;
    sections.forEach(s => { s.style.display = s.dataset.tab === id ? '' : 'none'; });
  });
});

// ============= ПЕРЕКЛЮЧАТЕЛИ =============

function saveSettings() {
  const timeoutInput = document.getElementById('timeoutInput');
  let timeout = parseInt(timeoutInput?.value, 10) || 5;
  if (timeout < 2) timeout = 2;
  if (timeout > 30) timeout = 30;

  chrome.storage.local.set({
    extensionEnabled: settings.extensionEnabled,
    autoProxyEnabled: settings.autoProxyEnabled,
    autoProxyTimeoutEnabled: settings.autoProxyTimeoutEnabled,
    autoProxyTimeout: timeout,
    autoAddRelated: settings.autoAddRelated,
    webrtcProtectionEnabled: settings.webrtcProtectionEnabled,
    killSwitchEnabled: settings.killSwitchEnabled,
    notificationsEnabled: settings.notificationsEnabled,
    autoSwitchEnabled: settings.autoSwitchEnabled,
    syncEnabled: settings.syncEnabled
  });
  chrome.runtime.sendMessage({ action: 'setWebrtcPolicy', enabled: settings.webrtcProtectionEnabled }, () => {
    void chrome.runtime.lastError;
  });
}

function initToggles() {
  document.querySelectorAll('.toggle-switch[data-key]').forEach(sw => {
    const key = sw.dataset.key;
    sw.setAttribute('role', 'switch');
    sw.classList.toggle('on', settings[key] === true);
    sw.setAttribute('aria-checked', settings[key] === true ? 'true' : 'false');
    sw.onclick = () => {
      settings[key] = !settings[key];
      sw.classList.toggle('on', settings[key]);
      sw.setAttribute('aria-checked', settings[key] ? 'true' : 'false');
      saveSettings();
    };
  });
  const timeoutInput = document.getElementById('timeoutInput');
  if (timeoutInput) {
    timeoutInput.value = settings.autoProxyTimeout;
    timeoutInput.onchange = saveSettings;
  }
}

// ============= ПРАВИЛА =============

function renderRules() {
  const proxyContainer = document.getElementById('settingsProxyList');
  const directContainer = document.getElementById('settingsDirectList');
  setupRuleListHandlers(proxyContainer, loadSettings);
  setupRuleListHandlers(directContainer, loadSettings);
  renderSiteList(settings.proxyList, proxyContainer, 'proxyList',
    document.getElementById('settingsProxySearch'), document.getElementById('settingsProxyCount'));
  renderSiteList(settings.directList, directContainer, 'directList',
    document.getElementById('settingsDirectSearch'), document.getElementById('settingsDirectCount'));
}

// ============= ПОЛНЫЙ РЕНДЕР =============

function renderAll() {
  initToggles();
  renderRules();
  const langSelect = document.getElementById('uiLanguage');
  if (langSelect) langSelect.value = settings.uiLanguage;
  document.getElementById('aboutVersion').textContent = chrome.runtime.getManifest().version;
}

// ============= ОБРАБОТЧИКИ =============

document.getElementById('uiLanguage')?.addEventListener('change', (e) => {
  const language = e.target.value === 'en' ? 'en' : 'ru';
  settings.uiLanguage = language;
  chrome.storage.local.set({ uiLanguage: language });
});

document.getElementById('addSettingsProxyBtn')?.addEventListener('click', () => {
  const input = document.getElementById('settingsProxyInput');
  addToList(input.value, 'proxyList', (result) => {
    if (!result.ok) { showToast(result.message || 'Не удалось добавить правило', 'error'); return; }
    input.value = '';
    loadSettings();
    showToast(result.moved ? `Перемещено: ${result.value}` : `Добавлено: ${result.value}`, 'success');
  });
});
document.getElementById('settingsProxyInput')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('addSettingsProxyBtn').click();
});

document.getElementById('addSettingsDirectBtn')?.addEventListener('click', () => {
  const input = document.getElementById('settingsDirectInput');
  addToList(input.value, 'directList', (result) => {
    if (!result.ok) { showToast(result.message || 'Не удалось добавить правило', 'error'); return; }
    input.value = '';
    loadSettings();
    showToast(result.moved ? `Перемещено: ${result.value}` : `Добавлено: ${result.value}`, 'success');
  });
});
document.getElementById('settingsDirectInput')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('addSettingsDirectBtn').click();
});

document.getElementById('settingsProxySearch')?.addEventListener('input', renderRules);
document.getElementById('settingsDirectSearch')?.addEventListener('input', renderRules);



document.getElementById('resetStatsBtn')?.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'resetStats' }, () => showToast('Статистика сброшена', 'success'));
});

document.getElementById('backLink')?.addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/dashboard/dashboard.html') });
});

// ============= ИНИЦИАЛИЗАЦИЯ =============

loadSettings();
