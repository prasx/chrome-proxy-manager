// ===================== ЗНАЧОК И БЕЙДЖ =====================

function showBadge(text) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: BADGE_COLORS[text] || '#111111' });
  chrome.action.setTitle({ title: 'Proxy Manager' });
}

let iconDotState = '';
let iconDotTimer = null;

/**
 * Маленькая точка в правом верхнем углу иконки:
 * красная для ошибки, жёлтая для информации (смена сервера).
 * Иконки лежат готовыми PNG-файлами: не зависим от Canvas в service worker
 * и не показываем текстовый «!» ни при каких условиях.
 */
function renderIconDot(state) {
  if (typeof chrome.action.setIcon !== 'function') return;
  chrome.action.setIcon({ path: state ? DOT_ICON_PATHS[state] : DEFAULT_ICON_PATHS }, () => {
    void chrome.runtime.lastError;
  });
}

function setIconDot(state, ttlMs) {
  if (iconDotTimer) { clearTimeout(iconDotTimer); iconDotTimer = null; }
  iconDotState = state;
  renderIconDot(state);
  if (state === 'info' && ttlMs) {
    iconDotTimer = setTimeout(() => {
      iconDotTimer = null;
      if (iconDotState === 'info') {
        iconDotState = '';
        renderIconDot('');
      }
    }, ttlMs);
    if (iconDotTimer && typeof iconDotTimer.unref === 'function') iconDotTimer.unref();
  }
}

function clearIconDot() {
  if (iconDotTimer) { clearTimeout(iconDotTimer); iconDotTimer = null; }
  if (!iconDotState) return;
  iconDotState = '';
  renderIconDot('');
}

/**
 * Запоминает причину ошибки или события рядом с иконкой и делает её
 * видимой в попапе, подсказке иконки и логах. Ошибка — красная точка,
 * смена сервера (fallback) — жёлтая.
 */
function setIssue(kind, message, proxyId, detail) {
  const text = String(message || 'Ошибка прокси').slice(0, 300);
  const issueKey = `${kind}:${text}`;

  // После «Скрыть» не возвращаем тот же значок из-за повторяющейся
  // ошибки в течение минуты. Другие ошибки показываются сразу.
  if (issueKey === acknowledgedIssueKey && Date.now() < issueMuteUntil) return;

  lastIssue = {
    at: Date.now(),
    kind,
    message: text,
    detail: detail ? String(detail).slice(0, 300) : '',
    proxyId: proxyId ? String(proxyId) : null
  };
  chrome.storage.local.set({ lastIssue });
  const isInfo = kind === 'fallback';
  setIconDot(isInfo ? 'info' : 'error', isInfo ? INFO_DOT_TTL : 0);
  chrome.action.setTitle({ title: `Proxy Manager: ${text.slice(0, 120)}` });
}

function proxyErrorText(message) {
  const raw = String(message || '');
  if (/ERR_PROXY_CONNECTION_FAILED/.test(raw)) return 'не принимает соединение';
  if (/ERR_TUNNEL_CONNECTION_FAILED/.test(raw)) return 'не установил туннель';
  if (/ERR_SOCKS_CONNECTION/.test(raw)) return 'не отвечает';
  if (/ERR_PROXY_AUTH/.test(raw)) return 'требует авторизацию';
  if (/ERR_PROXY_CERTIFICATE/.test(raw)) return 'отдаёт ошибку сертификата';
  return 'недоступен';
}

