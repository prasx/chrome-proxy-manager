// ===================== СОБЫТИЯ ПРОКСИ =====================

if (chrome.proxy && chrome.proxy.onProxyError) {
  chrome.proxy.onProxyError.addListener((details) => {
    const message = typeof details === 'string'
      ? details
      : (details && (details.details || details.error)) || 'Неизвестная ошибка прокси';
    const isPacError = /pac|script|parse|javascript/i.test(String(message));
    recordProxyFailure(message, { rotate: !isPacError, reason: 'proxy error' });
  });
}

