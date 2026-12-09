// ===================== ДОМЕНЫ ВКЛАДОК =====================

function scheduleTabDomainsSave() {
  if (sessionSaveTimer) return;
  sessionSaveTimer = setTimeout(() => {
    sessionSaveTimer = null;
    if (!chrome.storage.session) return;
    const payload = {};
    let count = 0;
    for (const [tabId, set] of tabDomains.entries()) {
      if (count >= 50) break;
      payload[tabId] = [...set].slice(0, 100);
      count++;
    }
    try {
      chrome.storage.session.set({ tabDomains: payload });
    } catch (_) { /* storage.session может быть недоступен */ }
  }, 700);
}

function whenTabDomainsReady(cb) {
  if (tabDomainsSessionReady) { cb(); return; }
  tabDomainsWaiters.push(cb);
}

function restoreTabDomains() {
  if (!chrome.storage.session) {
    tabDomainsSessionReady = true;
    tabDomainsWaiters.splice(0).forEach(cb => cb());
    return;
  }
  try {
    chrome.storage.session.get(['tabDomains'], (data) => {
      const saved = data && data.tabDomains;
      if (saved && typeof saved === 'object') {
        Object.entries(saved).forEach(([tabId, values]) => {
          const id = Number(tabId);
          if (!Number.isFinite(id)) return;
          tabDomains.set(id, new Set(Array.isArray(values) ? values : []));
        });
      }
      tabDomainsSessionReady = true;
      tabDomainsWaiters.splice(0).forEach(cb => cb());
    });
  } catch (_) {
    tabDomainsSessionReady = true;
    tabDomainsWaiters.splice(0).forEach(cb => cb());
  }
}

function rememberTabDomain(tabId, host) {
  if (!Number.isFinite(tabId) || tabId < 0) return;
  const domain = normalizeDomain(host);
  if (!domain) return;
  if (!tabDomains.has(tabId)) tabDomains.set(tabId, new Set());
  const set = tabDomains.get(tabId);
  set.add(domain);
  if (set.size > 100) set.delete(set.values().next().value);
  scheduleTabDomainsSave();
}

