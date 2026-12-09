// ===================== ПРАВИЛА МАРШРУТИЗАЦИИ =====================

/**
 * Нормализует введённое значение домена.
 * URL-схема и хвостовой слэш отбрасываются, путь сохраняется:
 * так паттерны вида "/api" и "example.com/watch?v=" продолжают работать.
 */
function normalizeRuleValue(value) {
  let v = String(value == null ? '' : value).trim();
  if (!v || /\s/.test(v)) return '';

  const scheme = v.match(/^[a-z][a-z0-9+.-]*:\/\//i);
  if (scheme) {
    const rest = v.slice(scheme[0].length);
    if (rest.includes('*')) {
      v = rest;
    } else {
      try {
        const url = new URL(v);
        let path = url.pathname === '/' ? '' : url.pathname;
        v = url.hostname + path + (url.search || '');
      } catch (_) {
        return '';
      }
    }
  } else if (v.startsWith('//')) {
    const rest = v.slice(2);
    if (rest.includes('*')) {
      v = rest;
    } else {
      try {
        const url = new URL('http://' + rest);
        let path = url.pathname === '/' ? '' : url.pathname;
        v = url.hostname + path + (url.search || '');
      } catch (_) {
        return '';
      }
    }
  } else if (!v.includes('*') && !v.includes('/')) {
    try {
      v = new URL('http://' + v).hostname;
    } catch (_) {
      // оставляем как есть — валидация ниже покажет ошибку
    }
  } else if (!v.includes('*')) {
    const slash = v.indexOf('/');
    const hostPart = v.slice(0, slash);
    const rest = v.slice(slash);
    try {
      v = new URL('http://' + hostPart).hostname + rest;
    } catch (_) {
      // оставляем как есть
    }
  }

  if (v.endsWith('/')) v = v.slice(0, -1);
  if (v.startsWith('.') && !v.startsWith('*.')) v = '*' + v;
  return v.toLowerCase();
}

/**
 * Валидация домена или паттерна для правил (включая путь и wildcard).
 */
function isValidDomain(domain) {
  if (!domain || typeof domain !== 'string') return false;
  let value = domain.trim();
  if (!value || /\s/.test(value)) return false;

  let path = '';
  const slash = value.indexOf('/');
  if (slash !== -1) {
    path = value.slice(slash);
    value = value.slice(0, slash);
    if (!path || path === '/') return false;
  }

  if (value === '*' || value === '*.' || value === '') {
    return false;
  }

  let hostPart = value.startsWith('.') ? value.slice(1) : value;
  if (hostPart.startsWith('*.')) hostPart = hostPart.slice(2);
  if (hostPart.includes('*')) {
    const probe = hostPart.replace(/\*/g, 'a');
    return isValidHostname(probe) || isValidIP(probe);
  }
  if (/^\d+(\.\d+){3}$/.test(hostPart)) return isValidIP(hostPart);
  return isValidHostname(hostPart) || isValidIP(hostPart);
}

/**
 * Разделяет правило на хостовую и путевую части.
 */
function splitRulePattern(pattern) {
  const value = String(pattern || '').trim().toLowerCase();
  const slash = value.indexOf('/');
  if (slash === -1) return { hostPart: value, pathPart: '' };
  return { hostPart: value.slice(0, slash), pathPart: value.slice(slash) };
}

/**
 * Escapes regexp special characters (кроме *).
 */
function globToRegexSource(glob) {
  return String(glob).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
}

/**
 * Проверяет соответствие хоста (и, при наличии, пути) правилу.
 */
function hostMatches(host, pattern, url) {
  if (!host || !pattern) return false;
  const target = String(host).toLowerCase().replace(/\.$/, '');
  const { hostPart, pathPart } = splitRulePattern(pattern);

  let hostOk = true;
  if (hostPart && hostPart !== '*') {
    if (hostPart.startsWith('*.')) {
      const domain = hostPart.slice(2);
      hostOk = target === domain || target.endsWith('.' + domain);
    } else if (hostPart.includes('*')) {
      hostOk = new RegExp('^' + globToRegexSource(hostPart) + '$', 'i').test(target);
    } else {
      hostOk = target === hostPart || target.endsWith('.' + hostPart);
    }
  }
  if (!hostOk) return false;
  if (!pathPart) return true;
  if (!url) return false;

  const targetUrl = String(url).toLowerCase();
  if (pathPart.includes('*')) {
    return new RegExp(globToRegexSource(pathPart), 'i').test(targetUrl);
  }
  return targetUrl.includes(pathPart);
}

/**
 * Добавляет домен в список правил с кросс-проверкой.
 * Если домен есть в противоположном списке — перемещает.
 * @param {string} value
 * @param {'proxyList'|'directList'} listKey
 * @param {(result: {ok: boolean, reason?: string, message?: string, value?: string, moved?: boolean}) => void} [done]
 */
function addToList(value, listKey, done) {
  const callback = typeof done === 'function' ? done : () => {};
  if (listKey !== 'proxyList' && listKey !== 'directList') {
    callback({ ok: false, reason: 'list', message: 'Неизвестный список' });
    return;
  }

  const v = normalizeRuleValue(value);
  if (!v) {
    callback({ ok: false, reason: 'empty', message: 'Введите домен' });
    return;
  }
  if (!isValidDomain(v)) {
    callback({ ok: false, reason: 'invalid', message: 'Неверный формат домена' });
    return;
  }

  const otherKey = listKey === 'proxyList' ? 'directList' : 'proxyList';
  chrome.storage.local.get([listKey, otherKey], (data) => {
    const list = data[listKey] || [];
    const otherList = data[otherKey] || [];
    const lower = v.toLowerCase();
    if (list.some(s => String(s.value).toLowerCase() === lower)) {
      callback({ ok: false, reason: 'duplicate', message: 'Уже в списке' });
      return;
    }

    const newOtherList = otherList.filter(s => String(s.value).toLowerCase() !== lower);
    const moved = newOtherList.length !== otherList.length;
    list.push({ id: crypto.randomUUID(), value: v, enabled: true });
    const updates = { [listKey]: list };
    if (moved) updates[otherKey] = newOtherList;
    chrome.storage.local.set(updates, () => {
      callback({ ok: true, value: v, moved });
    });
  });
}

/**
 * Удаляет правило из списка.
 */
function deleteSite(id, listKey, onSaved) {
  if (id == null || !listKey) return;
  chrome.storage.local.get([listKey], (data) => {
    const list = (data[listKey] || []).filter(s => !sameProxyId(s.id, id));
    chrome.storage.local.set({ [listKey]: list }, () => {
      if (typeof onSaved === 'function') onSaved();
    });
  });
}

/**
 * Включает/отключает правило.
 */
function toggleSite(id, listKey, enabled, onSaved) {
  if (id == null || !listKey) return;
  chrome.storage.local.get([listKey], (data) => {
    const list = (data[listKey] || []).map(s => sameProxyId(s.id, id) ? { ...s, enabled } : s);
    chrome.storage.local.set({ [listKey]: list }, () => {
      if (typeof onSaved === 'function') onSaved();
    });
  });
}

/**
 * Применяет изменения маршрутов для доменов открытой страницы.
 * Для изменённого домена старые точные правила удаляются из обоих списков,
 * затем добавляется выбранный маршрут (или ничего, если mode === null).
 * Возвращает новые списки и предупреждения, не записывая storage.
 *
 * @param {Array} proxyList
 * @param {Array} directList
 * @param {Array<{domain: string, mode: ('proxy'|'direct'|null)}>} changes
 */
function applyRuleChanges(proxyList, directList, changes) {
  let nextProxy = (Array.isArray(proxyList) ? proxyList : [])
    .filter(item => item && typeof item === 'object').slice();
  let nextDirect = (Array.isArray(directList) ? directList : [])
    .filter(item => item && typeof item === 'object').slice();

  const changed = (changes || []).filter(change => change && change.domain);
  const changedValues = new Set(changed.map(change => String(change.domain).toLowerCase()));
  let removed = 0;

  const removeExact = list => list.filter(site => {
    if (changedValues.has(String(site.value).toLowerCase())) {
      removed++;
      return false;
    }
    return true;
  });

  nextProxy = removeExact(nextProxy);
  nextDirect = removeExact(nextDirect);

  let addedProxy = 0;
  let addedDirect = 0;
  const conflicts = [];

  changed.forEach(change => {
    const domain = String(change.domain).toLowerCase();
    if (change.mode === 'proxy') {
      const blocker = nextDirect.find(site => site.enabled !== false && hostMatches(domain, site.value));
      if (blocker) {
        conflicts.push(`${domain} (${blocker.value})`);
        return;
      }
      nextProxy.push({ id: crypto.randomUUID(), value: domain, enabled: true });
      addedProxy++;
    } else if (change.mode === 'direct') {
      nextDirect.push({ id: crypto.randomUUID(), value: domain, enabled: true });
      addedDirect++;
    }
  });

  const remaining = [];
  changed.filter(change => change.mode === null).forEach(change => {
    const domain = String(change.domain).toLowerCase();
    const direct = nextDirect.find(site => site.enabled !== false && hostMatches(domain, site.value));
    const proxy = direct ? null : nextProxy.find(site => site.enabled !== false && hostMatches(domain, site.value));
    const matched = direct || proxy;
    if (matched) remaining.push(`${domain} (${matched.value})`);
  });

  return {
    proxyList: nextProxy,
    directList: nextDirect,
    removed,
    addedProxy,
    addedDirect,
    conflicts,
    remaining
  };
}

