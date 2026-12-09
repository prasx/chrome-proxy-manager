/** Системные уведомления Chrome (настройка «Уведомления Chrome»). */
let notificationsEnabled = true;

/** Язык интерфейса для системных уведомлений. */
let uiLanguage = 'ru';

function loadUiLanguage() {
  chrome.storage.local.get(['uiLanguage'], (data) => {
    uiLanguage = data.uiLanguage === 'en' ? 'en' : 'ru';
  });
}

const NOTIFICATION_TITLES_EN = {
  'Авто-прокси': 'Auto-proxy',
  'Переключение прокси': 'Proxy switched',
  'Удалено из списков': 'Removed from lists',
  'Связанные домены добавлены': 'Related domains added'
};

function translateNotification(title, message) {
  if (uiLanguage !== 'en') return { title, message };
  const translatedTitle = NOTIFICATION_TITLES_EN[title] || title;
  let translatedMessage = message;
  const rules = [
    [/^Активный прокси: (.+)$/, 'Active proxy: $1'],
    [/^(.+) — добавлено в список прокси(?: \((.+)\))?$/, '$1 added to the proxy list$2'],
    [/^(.+) удалён из всех списков$/, '$1 removed from all lists'],
    [/^Автоматически добавлено (\d+) связанных доменов$/, 'Automatically added $1 related domains'],
    [/^Не удалось применить настройки прокси\. Откройте панель управления и проверьте конфигурацию\.$/,
      'Could not apply proxy settings. Open the dashboard and check the configuration.']
  ];
  for (const [re, replacement] of rules) {
    if (re.test(message)) {
      translatedMessage = message.replace(re, replacement);
      break;
    }
  }
  return { title: translatedTitle, message: translatedMessage };
}

function loadNotificationPreference() {
  chrome.storage.local.get(['notificationsEnabled'], (data) => {
    notificationsEnabled = data.notificationsEnabled !== false;
  });
}

/** Показывает системное уведомление, если пользователь их не отключил. */
function notifyUser(title, message) {
  if (!chrome.notifications || !notificationsEnabled) return;
  // Перечитываем настройку перед показом: service worker мог проснуться
  // после того, как пользователь уже выключил уведомления.
  chrome.storage.local.get(['notificationsEnabled'], (data) => {
    if (data.notificationsEnabled === false) return;
    const translated = translateNotification(title, message);
    try {
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'src/assets/logo.png',
        title: translated.title,
        message: translated.message
      }, () => { void chrome.runtime.lastError; });
    } catch (_) { /* уведомления недоступны */ }
  });
}
