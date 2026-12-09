// ===================== ОЧЕРЕДЬ ЗАПИСИ В STORAGE =====================

let storageQueue = Promise.resolve();

function enqueueStorage(task) {
  const run = () => new Promise((resolve) => {
    try { task(resolve); } catch (_) { resolve(null); }
  });
  storageQueue = storageQueue.then(run, run);
  return storageQueue;
}

/**
 * Добавляет домены в список правил, если их ещё нет ни в одном списке.
 * Все автоматические добавления идут через очередь — параллельные
 * read-modify-write больше не теряют правила.
 * @returns {Promise<string[]>} добавленные значения
 */
function addAutoProxyRules(domains) {
  const unique = [...new Set((domains || [])
    .map(value => normalizeDomain(value))
    .filter(value => value && isAutoProxyCandidate(value)))];

  if (unique.length === 0) return Promise.resolve([]);

  return enqueueStorage(resolve => {
    chrome.storage.local.get(['proxyList', 'directList'], (data) => {
      let proxyList = Array.isArray(data.proxyList) ? data.proxyList : [];
      const directList = Array.isArray(data.directList) ? data.directList : [];
      const added = [];

      for (const domain of unique) {
        const lower = domain.toLowerCase();
        if (proxyList.some(s => String(s.value).toLowerCase() === lower)) continue;
        if (directList.some(s => String(s.value).toLowerCase() === lower)) continue;
        if (directList.some(s => s.enabled !== false && hostMatches(domain, s.value))) continue;
        if (!domain.startsWith('*.') && proxyList.some(s => s.enabled !== false && hostMatches(domain, s.value))) continue;
        proxyList.push({ id: crypto.randomUUID(), value: domain, enabled: true });
        added.push(domain);
      }

      if (added.length === 0) { resolve([]); return; }
      chrome.storage.local.set({ proxyList }, () => resolve(added));
    });
  });
}

function canAttemptAutoProxy(domain) {
  const key = String(domain).toLowerCase();
  const now = Date.now();
  const last = autoProxyAttempts.get(key) || 0;
  if (now - last < AUTO_PROXY_COOLDOWN) return false;
  autoProxyAttempts.set(key, now);
  if (autoProxyAttempts.size > 600) {
    const oldest = autoProxyAttempts.keys().next().value;
    autoProxyAttempts.delete(oldest);
  }
  return true;
}

function notifyAutoProxy(domains, detail) {
  const now = Date.now();
  if (now - lastAutoNotifyAt < AUTO_NOTIFY_COOLDOWN) return;
  lastAutoNotifyAt = now;
  const list = domains.slice(0, 3).join(', ') + (domains.length > 3 ? ` и ещё ${domains.length - 3}` : '');
  notifyUser('Авто-прокси', `${list} — добавлено в список прокси${detail ? ` (${detail})` : ''}`);
}

