// ===================== КОНТЕКСТНОЕ МЕНЮ =====================

function createContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'addToProxyList', title: 'Добавить в список прокси', contexts: ['page', 'link'] });
    chrome.contextMenus.create({ id: 'addToDirectList', title: 'Добавить в список напрямую', contexts: ['page', 'link'] });
    chrome.contextMenus.create({ id: 'separator1', type: 'separator', contexts: ['page', 'link'] });
    chrome.contextMenus.create({ id: 'removeFromLists', title: 'Удалить из всех списков', contexts: ['page', 'link'] });
  });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  let domain = '';
  try {
    if (info.linkUrl) domain = new URL(info.linkUrl).hostname;
    else if (info.pageUrl) domain = new URL(info.pageUrl).hostname;
  } catch (_) { return; }
  if (!domain) return;

  chrome.storage.local.get(['proxyList', 'directList', 'autoAddRelated'], (data) => {
    const proxyList = Array.isArray(data.proxyList) ? data.proxyList : [];
    const directList = Array.isArray(data.directList) ? data.directList : [];
    const autoAddRelated = data.autoAddRelated === true;

    const addDomain = (listKey, title, message) => {
      enqueueStorage(resolve => {
        chrome.storage.local.get(['proxyList', 'directList'], (fresh) => {
          const list = Array.isArray(fresh[listKey]) ? fresh[listKey] : [];
          const otherKey = listKey === 'proxyList' ? 'directList' : 'proxyList';
          const other = Array.isArray(fresh[otherKey]) ? fresh[otherKey] : [];
          if (list.some(s => String(s.value).toLowerCase() === domain.toLowerCase()) ||
              other.some(s => String(s.value).toLowerCase() === domain.toLowerCase())) {
            resolve(false);
            return;
          }
          list.push({ id: crypto.randomUUID(), value: domain, enabled: true });
          chrome.storage.local.set({ [listKey]: list }, () => {
            notifyUser(title, message);
            resolve(true);
          });
        });
      }).then((added) => {
        if (added !== false && autoAddRelated && tab) addRelatedDomains(tab.id, listKey);
      });
    };

    if (info.menuItemId === 'addToProxyList') {
      addDomain('proxyList', 'Добавлено в прокси', `${domain} добавлен в список прокси`);
    } else if (info.menuItemId === 'addToDirectList') {
      addDomain('directList', 'Добавлено в напрямую', `${domain} добавлен в список напрямую`);
    } else if (info.menuItemId === 'removeFromLists') {
      const newProxyList = proxyList.filter(s => String(s.value).toLowerCase() !== domain.toLowerCase());
      const newDirectList = directList.filter(s => String(s.value).toLowerCase() !== domain.toLowerCase());
      chrome.storage.local.set({ proxyList: newProxyList, directList: newDirectList }, () => {
        notifyUser('Удалено из списков', `${domain} удалён из всех списков`);
      });
    }
  });
});

