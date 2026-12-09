// ===================== БЕЙДЖ =====================

function clearBadge() {
  chrome.action.setBadgeText({ text: '' });
  chrome.action.setBadgeBackgroundColor({ color: [0, 0, 0, 0] });
  chrome.action.setTitle({ title: 'Proxy Manager' });
  // В service worker точка на иконке рисуется отдельно; в страницах её нет.
  if (typeof clearIconDot === 'function') clearIconDot();
}
