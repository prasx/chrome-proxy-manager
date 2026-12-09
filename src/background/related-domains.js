// ===================== СВЯЗАННЫЕ ДОМЕНЫ =====================

function addRelatedDomains(tabId, listKey) {
  const domains = tabDomains.get(tabId);
  if (!domains || domains.size === 0) return;

  const otherKey = listKey === 'proxyList' ? 'directList' : 'proxyList';
  enqueueStorage(resolve => {
    chrome.storage.local.get([listKey, otherKey], (data) => {
      const list = Array.isArray(data[listKey]) ? data[listKey] : [];
      const otherList = Array.isArray(data[otherKey]) ? data[otherKey] : [];
      let addedCount = 0;

      domains.forEach(domain => {
        const lower = String(domain).toLowerCase();
        if (list.some(s => String(s.value).toLowerCase() === lower)) return;
        if (otherList.some(s => String(s.value).toLowerCase() === lower)) return;
        if (list.some(s => s.enabled !== false && hostMatches(domain, s.value))) return;
        if (otherList.some(s => s.enabled !== false && hostMatches(domain, s.value))) return;
        list.push({ id: crypto.randomUUID(), value: domain, enabled: true });
        addedCount++;
      });

      if (addedCount === 0) { resolve(0); return; }
      chrome.storage.local.set({ [listKey]: list }, () => {
        notifyUser('Связанные домены добавлены', `Автоматически добавлено ${addedCount} связанных доменов`);
        resolve(addedCount);
      });
    });
  });
}

