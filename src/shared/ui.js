// ===================== РЕНДЕРИНГ СПИСКА ПРАВИЛ =====================

const expandedGroups = new Set();

/**
 * Рендерит список правил (прокси/direct) с группировкой и поиском.
 * @param {Array} sites Список правил
 * @param {HTMLElement} container DOM-контейнер
 * @param {'proxyList'|'directList'} listType
 * @param {HTMLInputElement} [searchInput]
 * @param {HTMLElement} [countEl]
 */
function renderSiteList(sites, container, listType, searchInput, countEl) {
  if (!container) return;
  const query = searchInput && searchInput.value ? searchInput.value.toLowerCase().trim() : '';
  const all = sites || [];
  const filtered = query ? all.filter(s => String(s.value).toLowerCase().includes(query)) : all;

  if (countEl) {
    countEl.textContent = query ? `${filtered.length} из ${all.length}` : String(all.length);
  }

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">${query
      ? 'Ничего не найдено'
      : 'Пока пусто — добавьте домен выше'}</div>`;
    return;
  }

  const groups = groupDomainsByBase(filtered);
  const fragment = document.createDocumentFragment();

  groups.forEach(group => {
    const groupDiv = document.createElement('div');
    groupDiv.className = 'domain-group';

    if (group.sites.length > 1) {
      const mainSite = group.sites.find(s => s.value === group.base) || group.sites[0];
      const otherSites = group.sites.filter(s => s !== mainSite);
      const enabledCount = group.sites.filter(s => s.enabled).length;
      const disabledCount = group.sites.length - enabledCount;
      const expanded = expandedGroups.has(group.base);
      const toggleLabel = mainSite.enabled ? 'Отключить' : 'Включить';

      const subsHtml = otherSites.map(site => `<div class="site-item subdomain-item">
          <div class="site-item__name">${escapeHtml(site.value)}</div>
          <div class="site-item__actions">
            <button type="button" class="site-item__toggle ${site.enabled ? 'active' : ''}" role="switch" aria-checked="${site.enabled ? 'true' : 'false'}" aria-label="${site.enabled ? 'Отключить' : 'Включить'}: ${escapeHtml(site.value)}" data-id="${escapeHtml(site.id)}" data-list="${listType}"></button>
            <button type="button" class="delete-btn" aria-label="Удалить ${escapeHtml(site.value)}" data-id="${escapeHtml(site.id)}" data-list="${listType}">&times;</button>
          </div>
        </div>`).join('');

      groupDiv.innerHTML = `<div class="domain-group__header" data-group="${escapeHtml(group.base)}">
        <button type="button" class="domain-group__expand" aria-expanded="${expanded ? 'true' : 'false'}" aria-label="${expanded ? 'Свернуть' : 'Развернуть'} группу ${escapeHtml(group.base)}">${expanded ? '&#9660;' : '&#9654;'}</button>
        <div class="site-item__name">${escapeHtml(mainSite.value)}
          <span class="sub-count on" title="Включено">${enabledCount}</span>
          ${disabledCount > 0 ? `<span class="sub-count off" title="Отключено">${disabledCount}</span>` : ''}
        </div>
        <div class="site-item__actions">
          <button type="button" class="site-item__toggle ${mainSite.enabled ? 'active' : ''}" role="switch" aria-checked="${mainSite.enabled ? 'true' : 'false'}" aria-label="${toggleLabel}: ${escapeHtml(mainSite.value)}" data-id="${escapeHtml(mainSite.id)}" data-list="${listType}"></button>
          <button type="button" class="delete-btn" aria-label="Удалить ${escapeHtml(mainSite.value)}" data-id="${escapeHtml(mainSite.id)}" data-list="${listType}">&times;</button>
        </div>
      </div>
      <div class="domain-group__subs"${expanded ? '' : ' hidden'}>${subsHtml}</div>`;
    } else {
      const site = group.sites[0];
      groupDiv.innerHTML = `<div class="site-item">
        <div class="site-item__name">${escapeHtml(site.value)}</div>
        <div class="site-item__actions">
          <button type="button" class="site-item__toggle ${site.enabled ? 'active' : ''}" role="switch" aria-checked="${site.enabled ? 'true' : 'false'}" aria-label="${site.enabled ? 'Отключить' : 'Включить'}: ${escapeHtml(site.value)}" data-id="${escapeHtml(site.id)}" data-list="${listType}"></button>
          <button type="button" class="delete-btn" aria-label="Удалить ${escapeHtml(site.value)}" data-id="${escapeHtml(site.id)}" data-list="${listType}">&times;</button>
        </div>
      </div>`;
    }
    fragment.appendChild(groupDiv);
  });

  container.innerHTML = '';
  container.appendChild(fragment);
}

/**
 * Навешивает делегированные обработчики на список правил.
 * @param {HTMLElement} container
 * @param {Function} onDataChange Колбэк после удаления/переключения
 */
function setupRuleListHandlers(container, onDataChange) {
  if (!container || container.dataset.handlersReady === '1') return;
  container.dataset.handlersReady = '1';

  const toggleGroup = (trigger) => {
    const header = trigger.closest('.domain-group__header');
    if (!header) return;
    const subs = header.nextElementSibling;
    if (!subs || !subs.classList.contains('domain-group__subs')) return;
    const expanded = subs.hidden;
    subs.hidden = !expanded;
    const button = header.querySelector('.domain-group__expand');
    if (button) {
      button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      button.innerHTML = expanded ? '&#9660;' : '&#9654;';
      button.setAttribute('aria-label', `${expanded ? 'Свернуть' : 'Развернуть'} группу ${header.dataset.group}`);
    }
    header.classList.toggle('expanded', expanded);
    if (expanded) expandedGroups.add(header.dataset.group);
    else expandedGroups.delete(header.dataset.group);
  };

  container.addEventListener('click', (e) => {
    const deleteBtn = e.target.closest('.delete-btn');
    if (deleteBtn) {
      e.preventDefault();
      e.stopPropagation();
      deleteSite(parseProxyId(deleteBtn.dataset.id), deleteBtn.dataset.list, onDataChange);
      return;
    }
    const toggle = e.target.closest('.site-item__toggle');
    if (toggle) {
      e.preventDefault();
      e.stopPropagation();
      toggleSite(parseProxyId(toggle.dataset.id), toggle.dataset.list,
        toggle.getAttribute('aria-checked') !== 'true', onDataChange);
      return;
    }
    const header = e.target.closest('.domain-group__header');
    if (header && !e.target.closest('.site-item__actions')) {
      e.preventDefault();
      e.stopPropagation();
      toggleGroup(header);
    }
  });
}
