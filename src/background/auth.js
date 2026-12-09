// ===================== АВТОРИЗАЦИЯ ПРОКСИ =====================

let lastAuthSuccessLogAt = 0;

function handleAuthRequired(details, callback) {
  if (!details || !details.isProxy) {
    // Авторизацию сайта отдаём Chrome, но колбэк обязателен: с asyncBlocking
    // Chrome ждёт ответа и без него держит запрос до таймаута.
    callback({});
    return;
  }

  const challenger = details.challenger;
  const where = challenger && challenger.host
    ? `${challenger.host}:${challenger.port}`
    : 'прокси';
  const now = Date.now();

  const proxy = findProxyForAuthChallenge(challenger, cachedConfig.proxies, cachedConfig.activeProxyId);
  if (proxy) {
    if (now - lastAuthSuccessLogAt > 10000) {
      lastAuthSuccessLogAt = now;
      logRoute('CONFIG', 'Proxy auth', `${where} — отправлены учётные данные`);
    }
    callback({
      authCredentials: {
        username: String(proxy.username || ''),
        password: String(proxy.password || '')
      }
    });
    return;
  }

  if (now - lastAuthWarningAt > 10000) {
    lastAuthWarningAt = now;
    logRoute('ERROR', 'Proxy auth', `Требуется логин и пароль для ${where}`);
    setIssue('auth', `Требуется логин и пароль для ${where}`);
  }
  callback({});
}

if (chrome.webRequest && chrome.webRequest.onAuthRequired) {
  try {
    chrome.webRequest.onAuthRequired.addListener(
      handleAuthRequired,
      { urls: ['<all_urls>'] },
      ['asyncBlocking']
    );
  } catch (error) {
    logRoute('ERROR', 'Proxy auth listener', String(error && error.message || error));
  }
}

