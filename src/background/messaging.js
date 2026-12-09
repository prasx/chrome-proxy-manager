// ===================== СООБЩЕНИЯ =====================

function getRelatedDomainsForActiveTab(sendResponse) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || !tab.url || !/^https?:/i.test(tab.url)) {
      sendResponse({ mainDomain: null, relatedDomains: [], collecting: false });
      return;
    }

    let mainHost;
    try { mainHost = new URL(tab.url).hostname; } catch (_) {
      sendResponse({ mainDomain: null, relatedDomains: [], collecting: false });
      return;
    }

    const domains = tabDomains.get(tab.id);
    if (!domains || domains.size === 0) {
      sendResponse({ mainDomain: mainHost, relatedDomains: [], collecting: true });
      return;
    }

    const mainNorm = normalizeDomain(mainHost);
    const seen = new Set();
    const related = [];

    domains.forEach(domain => {
      if (domain === mainHost || domain === mainNorm) return;
      if (hostMatches(mainHost, domain)) return;
      const lower = String(domain).toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      related.push(domain);
    });
    related.sort((a, b) => a.localeCompare(b));

    sendResponse({ mainDomain: mainHost, relatedDomains: related, collecting: false });
  });
}

function getProxyStatus() {
  const configured = cachedConfig.proxies.filter(isProxyConfigured);
  const activeProxy = findProxyById(cachedConfig.proxies, cachedConfig.activeProxyId);
  return {
    extensionEnabled: cachedConfig.extensionEnabled,
    autoProxyEnabled: cachedConfig.autoProxyEnabled,
    killSwitchEnabled: cachedConfig.killSwitchEnabled,
    killSwitchActive: cachedConfig.killSwitchEnabled && configured.length === 0,
    configuredProxyCount: configured.length,
    proxyCount: cachedConfig.proxies.length,
    rulesCount: cachedConfig.proxyList.length + cachedConfig.directList.length,
    activeProxy: publicProxy(activeProxy),
    testInProgress: Boolean(testSession),
    lastProxyError,
    lastIssue
  };
}

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (!request || typeof request.action !== 'string') return;

  if (request.action === 'getRelatedDomains') {
    whenTabDomainsReady(() => getRelatedDomainsForActiveTab(sendResponse));
    return true;
  }

  if (request.action === 'getStats') {
    sendResponse({ stats: activityStats });
    return true;
  }

  if (request.action === 'resetStats') {
    activityStats.proxy = 0;
    activityStats.direct = 0;
    activityStats.domains = {};
    initDaily();
    saveStatsNow();
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'setWebrtcPolicy') {
    applyWebrtcPolicy(request.enabled === true, (error) => {
      sendResponse(error ? { success: false, error } : { success: true });
    });
    return true;
  }

  if (request.action === 'getWebrtcPolicy') {
    try {
      chrome.privacy.network.webRTCIPHandlingPolicy.get({}, (result) => {
        sendResponse({ enabled: result && result.value === 'proxy_only' });
      });
    } catch (error) {
      sendResponse({ enabled: false });
    }
    return true;
  }

  if (request.action === 'clearBadge') {
    clearBadge();
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'syncPull') {
    if (!syncEnabled) {
      sendResponse({ success: false, error: 'sync-disabled' });
      return true;
    }
    pullSync()
      .then((ok) => sendResponse({ success: ok }))
      .catch((error) => sendResponse({ success: false, error: String(error && error.message || error) }));
    return true;
  }

  if (request.action === 'acknowledgeIssue') {
    if (lastIssue) {
      acknowledgedIssueKey = `${lastIssue.kind}:${lastIssue.message}`;
      issueMuteUntil = Date.now() + 60000;
    }
    lastIssue = null;
    lastProxyError = null;
    chrome.storage.local.set({ lastIssue: null, lastProxyError: null }, () => {
      clearBadge();
      chrome.action.setTitle({ title: 'Proxy Manager' });
      sendResponse({ success: true });
    });
    return true;
  }

  if (request.action === 'getProxyStatus') {
    onConfigReady(() => {
      ensureConfigFresh().then(() => sendResponse(getProxyStatus()));
    });
    return true;
  }

  if (request.action === 'probeActiveProxy') {
    onConfigReady(() => {
      ensureConfigFresh().then(() => {
        applyProxyConfigNow();
        whenApplyIdle(() => {
          probeActiveProxy().then(result => sendResponse(result));
        });
      });
    });
    return true;
  }

  if (request.action === 'getActiveProxyIp') {
    onConfigReady(() => {
      ensureConfigFresh().then(() => {
        applyProxyConfigNow();
        whenApplyIdle(() => {
          probeActiveProxy().then(result => {
            sendResponse(result.success
              ? { success: true, ip: result.ip, latencyMs: result.latencyMs }
              : { success: false, error: result.message || result.error });
          });
        });
      });
    });
    return true;
  }

  if (request.action === 'testProxy' || request.action === 'testSpecificProxy') {
    onConfigReady(() => {
      ensureConfigFresh().then(() => {
        applyProxyConfigNow();
        whenApplyIdle(() => {
          runProxyTest(request.proxyId).then(result => sendResponse(result));
        });
      });
    });
    return true;
  }

  if (request.action === 'restoreProxySettings') {
    testSession = null;
    if (chrome.alarms) chrome.alarms.clear(RESTORE_ALARM);
    lastAppliedSignature = '';
    applyProxyConfigNow();
    sendResponse({ success: true });
    return true;
  }
});

