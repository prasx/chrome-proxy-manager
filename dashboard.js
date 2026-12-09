// ============= DASHBOARD =============

const $ = id => document.getElementById(id);

let data = {
  proxyList: [],
  directList: [],
  proxies: [],
  activeProxyId: null,
  extensionEnabled: true,
  autoProxyEnabled: true,
  killSwitchEnabled: false,
  proxyHealth: {},
  proxyHistory: {}
};

let currentPage = 'overview';

/** Состояние проверки активного прокси. */
const health = {
  state: 'idle',
  ip: null,
  latencyMs: null,
  message: '',
  checkedAt: 0
};
let healthProbing = false;
let healthPending = false;
let healthTimer = null;
let lastProbedKey = '';

/** Результаты проверки серверов: id -> {state, ip, latencyMs, message}. */
const testResults = new Map();

// ============= ЗАГРУЗКА =============

function loadData(callback) {
  chrome.storage.local.get(
    ['proxyList', 'directList', 'proxies', 'activeProxyId', 'extensionEnabled', 'autoProxyEnabled', 'killSwitchEnabled', 'proxyHealth', 'proxyHistory'],
    (result) => {
      data.proxyList = (Array.isArray(result.proxyList) ? result.proxyList : []).filter(item => item && typeof item === 'object');
      data.directList = (Array.isArray(result.directList) ? result.directList : []).filter(item => item && typeof item === 'object');
      data.proxies = (Array.isArray(result.proxies) ? result.proxies : []).filter(item => item && typeof item === 'object');
      data.activeProxyId = result.activeProxyId == null ? null : result.activeProxyId;
      data.extensionEnabled = result.extensionEnabled !== false;
      data.autoProxyEnabled = result.autoProxyEnabled !== false;
      data.killSwitchEnabled = result.killSwitchEnabled === true;
      data.proxyHealth = result.proxyHealth && typeof result.proxyHealth === 'object'
        ? result.proxyHealth
        : {};
      data.proxyHistory = result.proxyHistory && typeof result.proxyHistory === 'object'
        ? result.proxyHistory
        : {};

      renderAll();
      maybeProbeHealth(false);
      if (currentPage === 'settings') initSettingsPage();
      if (typeof callback === 'function') callback();
    }
  );
}

function proxyConfigKey() {
  return JSON.stringify([
    data.extensionEnabled,
    data.activeProxyId,
    data.proxies.map(p => [p.id, p.host, p.port, p.type, p.enabled !== false, p.username ? 1 : 0])
  ]);
}

function renderAll() {
  renderOverview();
  renderServers();
  renderActivity();
  renderRules();
  updateConnectionBar();
}

// ============= НАВИГАЦИЯ =============

function navigateTo(page) {
  currentPage = page;
  document.querySelectorAll('.page-content').forEach(el => { el.style.display = 'none'; });
  const target = $('page-' + page);
  if (target) target.style.display = '';

  document.querySelectorAll('.nav-item[data-page]').forEach(item => {
    const active = item.dataset.page === page;
    item.classList.toggle('active', active);
    item.setAttribute('aria-current', active ? 'page' : 'false');
  });

  if (page === 'settings') initSettingsPage();
  if (page === 'activity') renderActivity();
}

document.querySelectorAll('.nav-item[data-page]').forEach(item => {
  item.addEventListener('click', () => navigateTo(item.dataset.page));
});

// ============= ПРОВЕРКА ПРОКСИ =============

function setConnection(statusText, metaText, stateClass) {
  const status = $('dashStatus');
  const meta = $('dashMeta');
  status.textContent = statusText;
  status.className = 'connection-status-text' + (stateClass ? ' ' + stateClass : '');
  meta.textContent = metaText || '—';
  meta.className = 'connection-meta' + (stateClass === 'error' ? ' error' : '');
}

function updateConnectionBar() {
  const toggle = $('dashToggle');
  const active = findProxyById(data.proxies, data.activeProxyId);

  toggle.classList.toggle('on', data.extensionEnabled);
  toggle.setAttribute('aria-checked', data.extensionEnabled ? 'true' : 'false');
  toggle.setAttribute('aria-label', data.extensionEnabled ? 'Выключить прокси' : 'Включить прокси');

  const testBtn = $('dashTestActiveBtn');
  testBtn.disabled = healthProbing || !data.extensionEnabled || !isProxyConfigured(active);
  testBtn.textContent = healthProbing ? 'Проверяем…' : 'Проверить';

  if (!data.extensionEnabled) {
    setConnection('Выключено', 'Весь трафик идёт напрямую', 'off');
    return;
  }

  if (!isProxyConfigured(active)) {
    setConnection(
      'Прокси не настроен',
      data.killSwitchEnabled
        ? 'Kill switch включён: сайты не будут открываться'
        : 'Добавьте сервер и выберите его активным',
      'error'
    );
    return;
  }

  const proxyName = active.name || active.host;
  const address = `${active.host}:${active.port}, ${displayProxyType(active.type)}`;

  if (health.state === 'checking' || healthProbing) {
    setConnection('Проверяем…', `${proxyName} — ${address}`, 'checking');
    return;
  }

  if (health.state === 'online') {
    const latency = Math.round(health.latencyMs || 0);
    setConnection(
      'Прокси работает',
      `${proxyName} — ${address} — IP ${health.ip}, ${latency} мс`,
      ''
    );
    return;
  }

  if (health.state === 'error') {
    const extra = data.proxies.filter(isProxyConfigured).length > 1
      ? ', резервные серверы могут использоваться'
      : '';
    setConnection(
      'Прокси не отвечает',
      (health.message || `${proxyName} — ${address}`) + extra,
      'error'
    );
    return;
  }

  setConnection('Проверяем…', `${proxyName} — ${address}`, 'checking');
}

function maybeProbeHealth(force) {
  const key = proxyConfigKey();
  if (!force && key === lastProbedKey) return;
  lastProbedKey = key;
  probeHealth();
}

function probeHealth() {
  if (healthProbing) {
    healthPending = true;
    return;
  }
  const active = findProxyById(data.proxies, data.activeProxyId);

  if (!data.extensionEnabled) {
    health.state = 'off';
    updateConnectionBar();
    return;
  }

  if (!isProxyConfigured(active)) {
    health.state = 'empty';
    updateConnectionBar();
    return;
  }

  if (healthTimer) clearTimeout(healthTimer);
  healthProbing = true;
  health.state = 'checking';
  health.message = '';
  updateConnectionBar();

  healthTimer = setTimeout(() => {
    if (!healthProbing) return;
    healthProbing = false;
    health.state = 'error';
    health.message = 'Прокси не ответил за 6 секунд';
    updateConnectionBar();
  }, 6000);

  chrome.runtime.sendMessage({ action: 'probeActiveProxy' }, (response) => {
    const error = chrome.runtime.lastError;
    if (healthTimer) { clearTimeout(healthTimer); healthTimer = null; }
    healthProbing = false;

    if (error || !response) {
      health.state = 'error';
      health.message = 'Фоновый процесс расширения не ответил';
    } else if (response.success) {
      health.state = 'online';
      health.ip = response.ip;
      health.latencyMs = response.latencyMs;
      health.checkedAt = Date.now();
    } else {
      health.state = 'error';
      health.message = response.message || 'Прокси не отвечает';
    }
    updateConnectionBar();

    if (healthPending) {
      healthPending = false;
      probeHealth();
    }
  });
}

// ============= ОБЗОР =============

function renderOverview() {
  const activeProxy = findProxyById(data.proxies, data.activeProxyId);

  $('dashServerCount').textContent = String(data.proxies.length);
  $('dashRulesCount').textContent = String(data.proxyList.length + data.directList.length);
  $('navRulesBadge').textContent = String(data.proxyList.length + data.directList.length);
  $('dashMode').textContent = data.autoProxyEnabled ? 'Авто' : 'Список';

  const container = $('overviewServers');
  const ordered = orderedProxies();
  if (data.proxies.length === 0) {
    container.innerHTML = '<div class="empty-state">Нет серверов. Добавьте первый прокси, чтобы включить маршрутизацию.</div>';
  } else {
    container.innerHTML = ordered.map(proxy => {
      const isActive = sameProxyId(proxy.id, data.activeProxyId);
      const configured = isProxyConfigured(proxy);
      const reserve = configured && !isActive;
      return `<div class="overview-server${isActive ? ' is-active' : ''}">
        ${proxyDot(proxy.id, isActive && configured)}
        <div class="overview-server__info">
          <div class="overview-server__name">${escapeHtml(proxy.name || 'Без имени')}</div>
          <div class="overview-server__meta">${escapeHtml(proxy.host || '—')}:${escapeHtml(proxy.port || '—')}, ${escapeHtml(displayProxyType(proxy.type))}${configured ? '' : ', не настроен'}</div>
        </div>
        ${isActive ? '<span class="active-pill">Основной</span>' : reserve ? '<span class="reserve-pill">Дополнительный</span>' : ''}
      </div>`;
    }).join('');
  }

  chrome.runtime.sendMessage({ action: 'getStats' }, (response) => {
    if (chrome.runtime.lastError) return;
    if (!response || !response.stats) return;
    const stats = response.stats;
    const total = (stats.proxy || 0) + (stats.direct || 0);
    $('ovStatTotal').textContent = String(total);
    $('ovStatProxy').textContent = String(stats.proxy || 0);
    $('ovStatDirect').textContent = String(stats.direct || 0);

    const domains = stats.domains || {};
    const entries = Object.entries(domains)
      .map(([domain, counts]) => [domain, counts, (counts.proxy || 0) + (counts.direct || 0)])
      .sort((a, b) => b[2] - a[2])
      .slice(0, 20);

    const topEl = $('ovTopDomains');
    if (entries.length === 0) {
      topEl.innerHTML = '<div class="logs-empty">Пока нет данных</div>';
    } else {
      topEl.innerHTML = entries.map(([domain, counts], index) => `<div class="domain-row">
        <span class="domain-rank">${index + 1}</span>
        <span class="domain-name">${escapeHtml(domain)}</span>
        <span class="domain-counts"><span class="domain-proxy">${counts.proxy || 0}</span> / <span class="domain-direct">${counts.direct || 0}</span></span>
      </div>`).join('');
    }
  });
}

$('dashToggle').addEventListener('click', () => {
  chrome.storage.local.set({ extensionEnabled: !data.extensionEnabled }, () => {
    data.extensionEnabled = !data.extensionEnabled;
    renderAll();
    probeHealth();
  });
});
$('dashChangeBtn').addEventListener('click', () => navigateTo('servers'));
$('overviewAddServer').addEventListener('click', () => {
  navigateTo('servers');
  $('serversAddBtn').click();
});
$('dashTestActiveBtn').addEventListener('click', probeHealth);

// ============= СЕРВЕРЫ =============

function renderTestResult(result) {  if (!result) return '<span class="server-test">—</span>';
  if (result.state === 'checking') return '<span class="server-test">Проверка…</span>';
  if (result.state === 'success') {
    const latency = `${Math.round(result.latencyMs || 0)} мс`;
    if (!result.ip) {
      // Прокси отвечает, но сервис определения IP через него недоступен.
      return `<span class="server-test is-good">Работает<span class="server-test__detail">, ${latency}</span></span>`;
    }
    const ip = `IP ${escapeHtml(result.ip)}`;
    return `<span class="server-test is-good">${ip}<span class="server-test__detail">, ${latency}</span></span>`;
  }
  return `<span class="server-test is-error">Ошибка<span class="server-test__detail">${escapeHtml(result.message || 'Прокси недоступен')}</span></span>`;
}

function proxyHistoryPoints(proxyId) {
  const list = data.proxyHistory && data.proxyHistory[String(proxyId)];
  if (!Array.isArray(list)) return [];
  return list
    .filter(point => point && Number.isFinite(Number(point.latency)))
    .slice(-24);
}

function jitterFor(proxyId) {
  const values = proxyHistoryPoints(proxyId).map(point => Number(point.latency));
  if (values.length < 2) return null;
  let sum = 0;
  for (let i = 1; i < values.length; i += 1) sum += Math.abs(values[i] - values[i - 1]);
  return Math.round(sum / (values.length - 1));
}

function sparklineSvg(proxyId) {
  const values = proxyHistoryPoints(proxyId).map(point => Number(point.latency));
  if (values.length < 2) return '';
  const width = 64;
  const height = 16;
  const pad = 1.5;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values.map((value, index) => {
    const x = pad + (index / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((value - min) / range) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return `<svg class="server-sparkline" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function renderHistoryCell(proxyId) {
  const spark = sparklineSvg(proxyId);
  if (!spark) return '';
  const jitter = jitterFor(proxyId);
  const title = jitter == null ? 'История пинга' : `История пинга, джиттер ±${jitter} мс`;
  return `<span class="server-spark" title="${title}">${spark}${jitter != null ? `<span class="server-jitter">±${jitter} мс</span>` : ''}</span>`;
}

function proxyHealthFor(proxyId) {
  return data.proxyHealth[String(proxyId)] || null;
}

function proxyHealthTestResult(proxyId) {
  const health = proxyHealthFor(proxyId);
  if (!health) return null;
  if (health.status === 'online') {
    return { state: 'success', ip: health.ip || '', latencyMs: health.latencyMs || 0 };
  }
  if (health.status === 'offline') {
    return { state: 'error', message: health.message || 'Недоступен' };
  }
  return null;
}

function proxyDot(proxyId, isActive) {
  const health = proxyHealthFor(proxyId);
  if (health && health.status === 'online') {
    return `<span class="server-dot online" aria-hidden="true" title="Доступен${health.latencyMs ? `, ${Math.round(health.latencyMs)} мс` : ''}"></span>`;
  }
  if (health && health.status === 'offline') {
    return '<span class="server-dot error" aria-hidden="true" title="Недоступен"></span>';
  }
  if (isActive) {
    return '<span class="server-dot online" aria-hidden="true" title="Основной прокси"></span>';
  }
  return '<span class="server-dot offline" aria-hidden="true" title="Дополнительный прокси"></span>';
}

function orderedProxies() {
  const active = data.proxies.find(proxy => sameProxyId(proxy.id, data.activeProxyId));
  if (!active) return data.proxies.slice();
  return [
    active,
    ...data.proxies.filter(proxy => !sameProxyId(proxy.id, active.id))
  ];
}

function renderServers() {
  const tbody = $('serversTableBody');
  if (!tbody) return;

  if (data.proxies.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="logs-empty">Нет серверов</td></tr>';
    return;
  }

  const ordered = orderedProxies();
  tbody.innerHTML = ordered.map((proxy, index) => {
    const id = String(proxy.id);
    const isActive = sameProxyId(proxy.id, data.activeProxyId);
    const hostValid = !proxy.host || String(proxy.host).trim() === '' || isValidProxyHost(proxy.host);
    const portValid = !proxy.port || isValidPort(proxy.port);
    const socksWarning = isSocksProxyType(proxy.type) && (String(proxy.username || '').trim() || String(proxy.password || '').trim());
    const type = normalizeProxyType(proxy.type) || 'SOCKS5';
    const typeValue = type === 'PROXY' ? 'PROXY' : type;
    const testResult = testResults.get(id) || proxyHealthTestResult(id);
    const roleControls = isActive ? '' : `<div class="role-controls">
      <button class="role-select" type="button" data-id="${escapeHtml(id)}" data-action="select" title="Сделать основным">Сделать основным</button>
      <button class="role-move" type="button" data-id="${escapeHtml(id)}" data-action="up" title="Выше в резервной цепочке" aria-label="Поднять в резервной цепочке" ${index <= 1 ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg></button>
      <button class="role-move" type="button" data-id="${escapeHtml(id)}" data-action="down" title="Ниже в резервной цепочке" aria-label="Опустить в резервной цепочке" ${index >= ordered.length - 1 ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg></button>
    </div>`;

    return `<tr data-proxy-id="${escapeHtml(id)}">
      <td>
        <span class="server-status">
          ${proxyDot(id, isActive)}
          <input type="text" class="proxy-item__field" value="${escapeHtml(proxy.name || '')}" data-id="${escapeHtml(id)}" data-field="name" placeholder="Название" aria-label="Название сервера" style="max-width:140px;">
        </span>
      </td>
      <td class="server-role-cell">
        <span class="role-pill ${isActive ? 'is-primary' : ''}">${isActive ? 'Основной' : 'Дополнительный'}</span>
        ${roleControls}
      </td>
      <td><input type="text" class="proxy-item__field ${hostValid ? '' : 'invalid'}" value="${escapeHtml(proxy.host || '')}" data-id="${escapeHtml(id)}" data-field="host" placeholder="IP или hostname" aria-label="Хост прокси" aria-invalid="${hostValid ? 'false' : 'true'}"></td>
      <td><input type="number" class="proxy-item__field ${portValid ? '' : 'invalid'}" value="${escapeHtml(proxy.port || '')}" data-id="${escapeHtml(id)}" data-field="port" placeholder="Порт" aria-label="Порт прокси" aria-invalid="${portValid ? 'false' : 'true'}" min="1" max="65535" style="max-width:82px;"></td>
      <td>
        <select class="proxy-item__field" data-id="${escapeHtml(id)}" data-field="type" aria-label="Тип прокси" style="min-width:96px;">
          <option value="SOCKS5" ${typeValue === 'SOCKS5' ? 'selected' : ''}>SOCKS5</option>
          <option value="SOCKS" ${typeValue === 'SOCKS' ? 'selected' : ''}>SOCKS4</option>
          <option value="PROXY" ${typeValue === 'PROXY' ? 'selected' : ''}>HTTP</option>
          <option value="HTTPS" ${typeValue === 'HTTPS' ? 'selected' : ''}>HTTPS</option>
        </select>
        <input type="text" class="proxy-item__field" value="${escapeHtml(proxy.group || '')}" data-id="${escapeHtml(id)}" data-field="group" placeholder="Группа" aria-label="Группа серверов" style="max-width:120px;margin-top:4px;">
      </td>
      <td>
        <input type="text" class="proxy-item__field" value="${escapeHtml(proxy.username || '')}" data-id="${escapeHtml(id)}" data-field="username" placeholder="Логин" aria-label="Логин прокси" autocomplete="off" style="max-width:110px;margin-bottom:4px;">
        <input type="password" class="proxy-item__field" value="${escapeHtml(proxy.password || '')}" data-id="${escapeHtml(id)}" data-field="password" placeholder="Пароль" aria-label="Пароль прокси" autocomplete="new-password" style="max-width:110px;">
        ${socksWarning ? '<span class="inline-warning">Chrome не умеет авторизоваться на SOCKS — используйте IP-привязку или HTTP(S)</span>' : ''}
      </td>
      <td class="server-test-cell" data-test-id="${escapeHtml(id)}" aria-live="polite">${renderTestResult(testResult)}${renderHistoryCell(id)}</td>
      <td>
        <div class="server-actions">
          <button class="server-btn" type="button" title="Проверить прокси" aria-label="Проверить ${escapeHtml(proxy.name || proxy.host || 'прокси')}" data-id="${escapeHtml(id)}" data-action="test">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
          </button>
          <button class="server-btn is-danger" type="button" title="Удалить" aria-label="Удалить ${escapeHtml(proxy.name || proxy.host || 'прокси')}" data-id="${escapeHtml(id)}" data-action="delete">
            <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </td>
    </tr>`;
  }).join('');

  setupServerHandlers();
}

function updateServerTestCell(proxyId) {
  const cell = document.querySelector(`.server-test-cell[data-test-id="${CSS.escape(String(proxyId))}"]`);
  if (cell) cell.innerHTML = renderTestResult(testResults.get(String(proxyId)));
}

function runServerTest(proxyId, button) {
  const id = String(proxyId);
  if (testResults.get(id) && testResults.get(id).state === 'checking') return Promise.resolve(null);

  return new Promise(resolve => {
    testResults.set(id, { state: 'checking' });
    updateServerTestCell(id);
    if (button) button.disabled = true;

    let settled = false;
    let timer = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      testResults.set(id, result);
      updateServerTestCell(id);
      if (button) button.disabled = false;
      if (sameProxyId(proxyId, data.activeProxyId)) probeHealth();
      resolve(result);
    };

    // Явная проверка ждёт медленный прокси до 8 секунд, затем диагностика
    // проверяет туннель и альтернативные типы — суммарно до ~17 секунд.
    timer = setTimeout(() => {
      finish({ state: 'error', message: 'Таймаут проверки' });
    }, 25000);

    chrome.runtime.sendMessage({ action: 'testProxy', proxyId: id }, (response) => {
      const error = chrome.runtime.lastError;
      if (error || !response) {
        finish({ state: 'error', message: 'Фоновый процесс не ответил' });
      } else if (response.success) {
        finish({ state: 'success', ip: response.ip, latencyMs: response.latencyMs });
      } else {
        finish({ state: 'error', message: response.message || 'Прокси недоступен' });
      }
    });
  });
}

async function runAllServerTests() {
  const button = $('serversTestAllBtn');
  if (!button || button.disabled) return;

  const configured = data.proxies.filter(isProxyConfigured);
  if (configured.length === 0) {
    showToast('Нет настроенных серверов для проверки', 'info');
    return;
  }

  const label = button.textContent;
  button.disabled = true;
  for (let i = 0; i < configured.length; i++) {
    button.textContent = `Проверяем ${i + 1}/${configured.length}`;
    await runServerTest(configured[i].id);
  }
  button.disabled = false;
  button.textContent = label;
  showToast('Все серверы проверены', 'success');
}

function moveProxy(proxyId, direction) {
  const ordered = orderedProxies();
  const index = ordered.findIndex(proxy => sameProxyId(proxy.id, proxyId));
  if (index <= 0) return;

  const target = direction === 'up' ? index - 1 : index + 1;
  if (target <= 0 || target >= ordered.length) return;

  [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
  chrome.storage.local.set({ proxies: ordered }, () => loadData());
}

function setupServerHandlers() {
  const tbody = $('serversTableBody');
  if (!tbody || tbody.dataset.handlersReady === '1') return;
  tbody.dataset.handlersReady = '1';

  tbody.addEventListener('change', (event) => {
    const target = event.target;
    const field = target.dataset.field;
    if (!field) return;
    const id = parseProxyId(target.dataset.id);
    const proxy = findProxyById(data.proxies, id);
    if (!proxy) return;

    let value = target.value;
    if (field === 'port') {
      value = String(value).trim() === '' ? '' : parseInt(value, 10);
      if (value !== '' && !isValidPort(value)) {
        target.classList.add('invalid');
        target.setAttribute('aria-invalid', 'true');
        showToast('Порт должен быть от 1 до 65535', 'error');
        return;
      }
    }
    if (field === 'host') {
      value = String(value).trim();
      if (value !== '' && !isValidProxyHost(value)) {
        target.classList.add('invalid');
        target.setAttribute('aria-invalid', 'true');
        showToast('Укажите IP или корректный hostname', 'error');
        return;
      }
    }

    chrome.storage.local.get(['proxies'], (result) => {
      const proxies = Array.isArray(result.proxies) ? result.proxies : [];
      const updated = proxies.map(item => sameProxyId(item.id, id) ? { ...item, [field]: value } : item);
      testResults.delete(String(id));
      updateServerTestCell(id);
      chrome.storage.local.set({ proxies: updated }, () => loadData());
    });
  });

  tbody.addEventListener('input', (event) => {
    const target = event.target;
    const field = target.dataset.field;
    if (field === 'host') {
      const invalid = target.value.trim() !== '' && !isValidProxyHost(target.value);
      target.classList.toggle('invalid', invalid);
      target.setAttribute('aria-invalid', invalid ? 'true' : 'false');
    } else if (field === 'port') {
      const invalid = target.value !== '' && !isValidPort(target.value);
      target.classList.toggle('invalid', invalid);
      target.setAttribute('aria-invalid', invalid ? 'true' : 'false');
    }
  });

  tbody.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button || !tbody.contains(button)) return;
    const id = parseProxyId(button.dataset.id);
    const action = button.dataset.action;

    if (action === 'up' || action === 'down') {
      moveProxy(id, action);
      return;
    }

    if (action === 'select') {
      const selected = findProxyById(data.proxies, id);
      if (!selected) return;
      const ordered = [
        selected,
        ...data.proxies.filter(proxy => !sameProxyId(proxy.id, id))
      ];
      chrome.storage.local.set({ activeProxyId: id, proxies: ordered }, () => {
        loadData(() => probeHealth());
      });
      return;
    }

    if (action === 'delete') {
      const proxy = findProxyById(data.proxies, id);
      if (!proxy) return;
      if (!confirm(`Удалить прокси «${proxy.name || proxy.host || 'без имени'}»?`)) return;
      if (data.proxies.length <= 1) {
        showToast('Нельзя удалить последний прокси', 'error');
        return;
      }

      chrome.storage.local.get(['proxies', 'activeProxyId'], (result) => {
        const proxies = (Array.isArray(result.proxies) ? result.proxies : []).filter(p => !sameProxyId(p.id, id));
        const updates = { proxies };
        if (sameProxyId(result.activeProxyId, id)) {
          const next = proxies.filter(isProxyConfigured)[0] || proxies[0];
          updates.activeProxyId = next ? next.id : null;
          if (next) {
            updates.proxies = [next, ...proxies.filter(p => !sameProxyId(p.id, next.id))];
          }
        }
        chrome.storage.local.set(updates, () => loadData());
      });
      return;
    }

    if (action === 'test') {
      runServerTest(id, button);
    }
  });
}

$('serversTestAllBtn').addEventListener('click', () => {
  void runAllServerTests();
});

$('serversAddBtn').addEventListener('click', () => {
  chrome.storage.local.get(['proxies', 'activeProxyId'], (result) => {
    const proxies = Array.isArray(result.proxies) ? result.proxies : [];
    const id = crypto.randomUUID();
    proxies.push({
      id,
      name: `Прокси ${proxies.length + 1}`,
      host: '',
      port: '',
      type: 'SOCKS5',
      enabled: true,
      username: '',
      password: ''
    });
    // Если основного сервера ещё нет, первый добавленный сразу становится
    // основным: иначе браузер продолжает ходить через старую запись,
    // а новая строка выглядит «настроенной», но не используется.
    const hasActive = proxies.some(p => sameProxyId(p.id, result.activeProxyId));
    const updates = { proxies };
    if (!hasActive) updates.activeProxyId = id;
    chrome.storage.local.set(updates, () => {
      loadData(() => {
        const input = document.querySelector(`#serversTableBody input[data-id="${CSS.escape(id)}"][data-field="host"]`);
        if (input) input.focus();
      });
    });
  });
});

// ============= ЛОГИ =============

function parseLogs(logsStr) {
  if (!logsStr) return [];
  return logsStr.trim().split('\n').reverse().reduce((acc, line) => {
    if (!line.trim()) return acc;
    const match = line.match(/\[(.*?)\]\s+(\w+):\s+(\w+)\s+-\s+(.*?)\s+->\s+(.*?)(?:\s+\(matched:\s+(.*?)\))?$/);
    if (match) {
      acc.push({ time: match[1], category: match[2], type: match[3], domain: match[4], route: match[5], rule: match[6] || '' });
    } else {
      const common = line.match(/\[(.*?)\]\s+(\w+):\s+(.*?)\s+-\s+(.*)$/);
      if (common) {
        acc.push({ time: common[1], category: common[2], type: common[3].toUpperCase(), domain: '', route: common[4], rule: '' });
      }
    }
    return acc;
  }, []);
}

function applyLogFilter(logs) {
  const filter = $('activityFilter') ? $('activityFilter').value : 'all';
  if (filter === 'all') return logs;
  return logs.filter(log => {
    if (filter === 'PROXY' || filter === 'DIRECT') return log.type === filter;
    return log.category === filter;
  });
}

function logLabel(log) {
  if (/^PROXY TEST/.test(log.type)) return 'Тест';
  if (log.category === 'ERROR') return 'Ошибка';
  if (log.category === 'CONFIG') return 'Конфиг';
  if (log.category === 'AUTO') return 'Авто';
  return log.type;
}

function renderActivityList(container, limit) {
  chrome.storage.local.get(['routeLogs'], (result) => {
    const logs = applyLogFilter(parseLogs(result.routeLogs));
    const filtered = typeof limit === 'number' ? logs.slice(0, limit) : logs;

    if (filtered.length === 0) {
      container.innerHTML = '<div class="logs-empty">Нет событий</div>';
      return;
    }

    const fragment = document.createDocumentFragment();
    filtered.forEach(log => {
      const item = document.createElement('div');
      item.className = 'activity-item';

      const icon = document.createElement('span');
      icon.className = 'activity-icon ' + (
        log.type === 'PROXY' ? 'proxy'
          : log.category === 'CONFIG' ? 'config'
            : log.category === 'ERROR' ? 'error'
              : log.category === 'AUTO' ? 'auto'
                : 'direct'
      );
      icon.setAttribute('aria-hidden', 'true');

      const text = document.createElement('span');
      text.className = 'activity-text';
      const label = logLabel(log);
      if (log.domain) {
        text.textContent = `${label}: ${log.domain}`;
        if (log.rule) text.textContent += ` (правило: ${log.rule})`;
        if (log.route) text.title = log.route;
      } else {
        text.textContent = `${label}: ${log.route}`;
      }

      const time = document.createElement('span');
      time.className = 'activity-time';
      time.textContent = log.time;

      item.appendChild(icon);
      item.appendChild(text);
      item.appendChild(time);
      fragment.appendChild(item);
    });

    container.innerHTML = '';
    container.appendChild(fragment);
  });
}

function renderActivity() {
  renderActivityList($('activityFull'), 300);
}

$('activityFilter').addEventListener('change', renderActivity);
$('clearLogsBtn').addEventListener('click', () => {
  if (!confirm('Очистить все логи?')) return;
  chrome.storage.local.set({ routeLogs: '' }, () => {
    renderActivity();
    showToast('Логи очищены', 'success');
  });
});
$('exportLogsBtn').addEventListener('click', () => {
  chrome.storage.local.get(['routeLogs'], (result) => {
    const logs = result.routeLogs || '';
    if (!logs.trim()) {
      showToast('Логи пусты', 'info');
      return;
    }
    const now = new Date();
    const filename = `proxy-logs-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}.txt`;
    const blob = new Blob([logs], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  });
});

// ============= ПРАВИЛА =============

function renderRules() {
  const proxyContainer = $('proxyRuleList');
  const directContainer = $('directRuleList');
  setupRuleListHandlers(proxyContainer, loadData);
  setupRuleListHandlers(directContainer, loadData);
  const groups = [...new Set([
    ...data.proxies.map(p => String(p.group || '').trim()),
    ...data.proxyList.map(r => String(r.group || '').trim())
  ].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
  renderSiteList(data.proxyList, proxyContainer, 'proxyList', $('proxyRuleSearch'), $('proxyRuleCount'), groups);
  renderSiteList(data.directList, directContainer, 'directList', $('directRuleSearch'), $('directRuleCount'));
}

function addRule(inputId, listKey) {
  const input = $(inputId);
  if (!input) return;
  addToList(input.value, listKey, (result) => {
    if (!result.ok) {
      showToast(result.message || 'Не удалось добавить правило', 'error');
      return;
    }
    input.value = '';
    loadData();
    input.focus();
    showToast(result.moved ? `Перемещено: ${result.value}` : `Добавлено: ${result.value}`, 'success');
  });
}

$('addProxyRuleBtn').addEventListener('click', () => addRule('proxyRuleInput', 'proxyList'));
$('addDirectRuleBtn').addEventListener('click', () => addRule('directRuleInput', 'directList'));
$('proxyRuleInput').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') addRule('proxyRuleInput', 'proxyList');
});
$('directRuleInput').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') addRule('directRuleInput', 'directList');
});
$('proxyRuleSearch').addEventListener('input', renderRules);
$('directRuleSearch').addEventListener('input', renderRules);

// ============= ПРОВЕРКА МАРШРУТА (PAC DEBUG) =============

/**
 * Повторяет решение сгенерированного PAC без eval: CSP расширения
 * запрещает new Function, поэтому считаем по тем же правилам и цепочкам.
 */
function simulateRoute(url, host) {
  const activeProxy = findProxyById(data.proxies, data.activeProxyId);
  const activeRoute = isProxyConfigured(activeProxy) ? proxyToPacString(activeProxy) : 'DIRECT';

  if (IP_CHECK_HOSTS.some(base => host === base || host.endsWith('.' + base))) {
    return activeRoute;
  }

  const valid = value => {
    const pattern = String(value || '').trim().toLowerCase();
    return Boolean(pattern) && isValidDomain(pattern);
  };
  const directRule = data.directList.find(site =>
    site && site.enabled !== false && valid(site.value) && hostMatches(host, site.value, url)
  );
  if (directRule) return 'DIRECT';

  const proxyRule = data.proxyList.find(site =>
    site && site.enabled !== false && valid(site.value) && hostMatches(host, site.value, url)
  );
  if (proxyRule) {
    const groupChain = proxyRule.group
      ? buildGroupChain(data.proxies, proxyRule.group, activeProxy, data.killSwitchEnabled === true)
      : null;
    const chain = groupChain || buildProxyReturnChain(data.proxies, activeProxy, data.killSwitchEnabled === true);
    return chain || 'DIRECT';
  }

  return data.killSwitchEnabled === true ? 'PROXY 0.0.0.0:0' : 'DIRECT';
}

function testRoute() {
  const input = $('routeTestInput');
  const box = $('routeTestResult');
  if (!input || !box) return;

  const raw = String(input.value || '').trim();
  if (!raw) {
    box.textContent = 'Введите URL…';
    return;
  }

  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw);
  } catch (_) {
    box.textContent = 'Не удалось разобрать адрес';
    return;
  }
  const host = url.hostname.toLowerCase();

  let decision = '';
  try {
    decision = simulateRoute(url.href, host);
  } catch (error) {
    box.textContent = 'Ошибка проверки: ' + ((error && error.message) || error);
    return;
  }

  const directRule = data.directList.find(s => s && s.enabled !== false && hostMatches(host, s.value, url.href));
  const proxyRule = directRule ? null : data.proxyList.find(s => s && s.enabled !== false && hostMatches(host, s.value, url.href));
  const matched = directRule
    ? { route: 'DIRECT', value: directRule.value, group: '' }
    : proxyRule
      ? { route: 'PROXY', value: proxyRule.value, group: String(proxyRule.group || '') }
      : null;

  const blocked = /0\.0\.0\.0:0/.test(decision);
  const verdict = blocked ? 'Заблокировано (Kill switch)' : decision === 'DIRECT' ? 'Напрямую' : 'Через прокси';
  const ruleText = matched
    ? `<code>${escapeHtml(matched.value)}</code> (${matched.route === 'PROXY' ? 'прокси' : 'напрямую'}${matched.group ? `, группа ${escapeHtml(matched.group)}` : ''})`
    : 'нет совпадений';

  box.innerHTML =
    `<div><strong>${escapeHtml(verdict)}</strong> · <code>${escapeHtml(host)}</code></div>` +
    `<div>Правило: ${ruleText}</div>` +
    (blocked ? '' : `<div>PAC: <code>${escapeHtml(decision)}</code></div>`);
}

$('routeTestBtn').addEventListener('click', testRoute);
$('routeTestInput').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') testRoute();
});

// ============= НАСТРОЙКИ =============

let settingsData = {
  extensionEnabled: true,
  autoProxyEnabled: true,
  autoProxyTimeoutEnabled: false,
  autoProxyTimeout: 5,
  autoAddRelated: false,
  webrtcProtectionEnabled: false,
  killSwitchEnabled: false,
  notificationsEnabled: true,
  autoSwitchEnabled: true,
  syncEnabled: false
};

function updateKillSwitchWarning() {
  const warning = $('killSwitchWarning');
  if (!warning) return;
  const configured = data.proxies.filter(isProxyConfigured).length;
  warning.hidden = !(settingsData.killSwitchEnabled && configured === 0);
}

function updateSettingsSummary() {
  const proxyState = $('settingsProxyState');
  const serverState = $('settingsServerState');
  const modeState = $('settingsModeState');
  const rulesState = $('settingsRulesState');
  const active = findProxyById(data.proxies, data.activeProxyId);

  if (proxyState) {
    proxyState.textContent = data.extensionEnabled ? 'Включён' : 'Выключен';
    proxyState.className = 'settings-summary__value ' + (data.extensionEnabled ? 'is-on' : 'is-off');
  }
  if (serverState) {
    serverState.textContent = active
      ? (active.name || `${active.host}:${active.port}`)
      : '—';
  }
  if (modeState) modeState.textContent = data.autoProxyEnabled ? 'Авто' : 'Ручной';
  if (rulesState) rulesState.textContent = String(data.proxyList.length + data.directList.length);
}

function updateTimeoutControls() {
  const input = $('dashTimeoutInput');
  const output = $('dashTimeoutValue');
  const row = $('timeoutRow');
  if (!input) return;

  input.disabled = !settingsData.autoProxyTimeoutEnabled;
  if (row) row.classList.toggle('is-disabled', !settingsData.autoProxyTimeoutEnabled);
  if (output) output.textContent = `${settingsData.autoProxyTimeout} с`;
  const min = parseInt(input.min, 10) || 2;
  const max = parseInt(input.max, 10) || 30;
  const pct = Math.max(0, Math.min(100, ((settingsData.autoProxyTimeout - min) / (max - min)) * 100));
  input.style.setProperty('--fill', pct + '%');
}

function saveSettingsData() {
  let timeout = parseInt(settingsData.autoProxyTimeout, 10) || 5;
  timeout = Math.min(30, Math.max(2, timeout));
  settingsData.autoProxyTimeout = timeout;

  chrome.storage.local.set({
    extensionEnabled: settingsData.extensionEnabled,
    autoProxyEnabled: settingsData.autoProxyEnabled,
    autoProxyTimeoutEnabled: settingsData.autoProxyTimeoutEnabled,
    autoProxyTimeout: timeout,
    autoAddRelated: settingsData.autoAddRelated,
    webrtcProtectionEnabled: settingsData.webrtcProtectionEnabled,
    killSwitchEnabled: settingsData.killSwitchEnabled,
    notificationsEnabled: settingsData.notificationsEnabled,
    autoSwitchEnabled: settingsData.autoSwitchEnabled,
    syncEnabled: settingsData.syncEnabled
  });

  chrome.runtime.sendMessage({ action: 'setWebrtcPolicy', enabled: settingsData.webrtcProtectionEnabled }, () => {
    void chrome.runtime.lastError;
  });

  data.extensionEnabled = settingsData.extensionEnabled;
  data.autoProxyEnabled = settingsData.autoProxyEnabled;
  data.killSwitchEnabled = settingsData.killSwitchEnabled;
  updateKillSwitchWarning();
  updateTimeoutControls();
  updateSettingsSummary();
  renderOverview();
  updateConnectionBar();
}

function initSettingsPage() {
  chrome.storage.local.get(
    ['extensionEnabled', 'autoProxyEnabled', 'autoProxyTimeoutEnabled', 'autoProxyTimeout',
      'autoAddRelated', 'webrtcProtectionEnabled', 'killSwitchEnabled', 'notificationsEnabled', 'autoSwitchEnabled', 'syncEnabled'],
    (result) => {
      settingsData.extensionEnabled = result.extensionEnabled !== false;
      settingsData.autoProxyEnabled = result.autoProxyEnabled !== false;
      settingsData.autoProxyTimeoutEnabled = result.autoProxyTimeoutEnabled === true;
      settingsData.autoProxyTimeout = Math.min(30, Math.max(2, parseInt(result.autoProxyTimeout, 10) || 5));
      settingsData.autoAddRelated = result.autoAddRelated === true;
      settingsData.webrtcProtectionEnabled = result.webrtcProtectionEnabled === true;
      settingsData.killSwitchEnabled = result.killSwitchEnabled === true;
      settingsData.notificationsEnabled = result.notificationsEnabled !== false;
      settingsData.autoSwitchEnabled = result.autoSwitchEnabled !== false;
      settingsData.syncEnabled = result.syncEnabled === true;

      document.querySelectorAll('#page-settings .toggle-switch[data-key]').forEach(sw => {
        const key = sw.dataset.key;
        sw.classList.toggle('on', settingsData[key] === true);
        sw.setAttribute('aria-checked', settingsData[key] === true ? 'true' : 'false');
        sw.onclick = () => {
          settingsData[key] = !settingsData[key];
          sw.classList.toggle('on', settingsData[key]);
          sw.setAttribute('aria-checked', settingsData[key] ? 'true' : 'false');
          if (key === 'autoProxyTimeoutEnabled') updateTimeoutControls();
          saveSettingsData();
        };
      });

      const timeoutInput = $('dashTimeoutInput');
      if (timeoutInput) {
        timeoutInput.value = String(settingsData.autoProxyTimeout);
        timeoutInput.oninput = () => {
          settingsData.autoProxyTimeout = Math.min(30, Math.max(2, parseInt(timeoutInput.value, 10) || 5));
          updateTimeoutControls();
        };
        timeoutInput.onchange = saveSettingsData;
      }

      $('dashAboutVersion').textContent = chrome.runtime.getManifest().version;
      updateTimeoutControls();
      updateKillSwitchWarning();
      updateSettingsSummary();
    }
  );
}

// ============= ЭКСПОРТ / ИМПОРТ =============

$('dashExportBtn').addEventListener('click', () => {
  chrome.storage.local.get([
    'proxyList', 'directList', 'proxies', 'activeProxyId',
    'extensionEnabled', 'autoProxyEnabled', 'autoProxyTimeoutEnabled',
    'autoProxyTimeout', 'autoAddRelated', 'webrtcProtectionEnabled',
    'killSwitchEnabled', 'notificationsEnabled', 'autoSwitchEnabled'
  ], (result) => {
    const config = {
      version: '1.2',
      exportDate: new Date().toISOString(),
      proxyList: result.proxyList || [],
      directList: result.directList || [],
      proxies: result.proxies || [],
      activeProxyId: result.activeProxyId || null,
      extensionEnabled: result.extensionEnabled !== false,
      autoProxyEnabled: result.autoProxyEnabled !== false,
      autoProxyTimeoutEnabled: result.autoProxyTimeoutEnabled === true,
      autoProxyTimeout: result.autoProxyTimeout || 5,
      autoAddRelated: result.autoAddRelated === true,
      webrtcProtectionEnabled: result.webrtcProtectionEnabled === true,
      killSwitchEnabled: result.killSwitchEnabled === true,
      notificationsEnabled: result.notificationsEnabled !== false,
      autoSwitchEnabled: result.autoSwitchEnabled !== false
    };
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proxy-config-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
});

// ============= ДИАГНОСТИКА =============

function copyDiagnostics() {
  const keys = [
    'routeLogs', 'proxyHealth', 'proxies', 'proxyList', 'directList', 'activeProxyId', 'lastIssue',
    'extensionEnabled', 'autoProxyEnabled', 'autoSwitchEnabled', 'autoProxyTimeoutEnabled',
    'autoProxyTimeout', 'autoAddRelated', 'webrtcProtectionEnabled', 'killSwitchEnabled',
    'notificationsEnabled'
  ];

  chrome.storage.local.get(keys, async (d) => {
    const version = chrome.runtime.getManifest().version;
    const proxies = (Array.isArray(d.proxies) ? d.proxies : []).map(p => ({
      name: p.name || '',
      host: p.host || '',
      port: p.port || '',
      type: p.type || '',
      enabled: p.enabled !== false,
      group: p.group || '',
      hasAuth: Boolean(String(p.username || '').trim() || String(p.password || '').trim())
    }));
    const health = d.proxyHealth && typeof d.proxyHealth === 'object' ? d.proxyHealth : {};
    const logs = String(d.routeLogs || '').trim().split('\n').slice(-120).join('\n');
    const text = [
      `Proxy Manager ${version}`,
      `Date: ${new Date().toISOString()}`,
      `UA: ${navigator.userAgent}`,
      `extensionEnabled=${d.extensionEnabled !== false} autoProxyEnabled=${d.autoProxyEnabled !== false} autoSwitchEnabled=${d.autoSwitchEnabled !== false}`,
      `killSwitchEnabled=${d.killSwitchEnabled === true} notificationsEnabled=${d.notificationsEnabled !== false}`,
      `timeoutEnabled=${d.autoProxyTimeoutEnabled === true} timeout=${d.autoProxyTimeout || 5}`,
      `activeProxyId=${d.activeProxyId == null ? 'null' : d.activeProxyId}`,
      `proxies:\n${JSON.stringify(proxies, null, 2)}`,
      `proxyHealth:\n${JSON.stringify(health, null, 2)}`,
      `lastIssue:\n${JSON.stringify(d.lastIssue || null, null, 2)}`,
      `rules: proxyList=${Array.isArray(d.proxyList) ? d.proxyList.length : 0} directList=${Array.isArray(d.directList) ? d.directList.length : 0}`,
      `routeLogs (last 120):\n${logs || '(пусто)'}`
    ].join('\n\n');

    try {
      await navigator.clipboard.writeText(text);
      showToast('Диагностика скопирована', 'success');
    } catch (_) {
      showToast('Не удалось скопировать диагностику', 'error');
    }
  });
}

$('dashDiagnosticsBtn').addEventListener('click', copyDiagnostics);

$('dashSyncPullBtn').addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'syncPull' }, (response) => {
    if (chrome.runtime.lastError) {
      showToast('Фоновый процесс не ответил', 'error');
      return;
    }
    if (!response || !response.success) {
      showToast(response && response.error === 'sync-disabled'
        ? 'Сначала включите синхронизацию в настройках'
        : 'Нечего загружать из синхронизации', 'error');
      return;
    }
    loadData();
    showToast('Правила и настройки загружены из синхронизации', 'success');
  });
});

$('dashImportBtn').addEventListener('click', () => {  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,application/json';
  fileInput.onchange = (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      try {
        const config = JSON.parse(String(loadEvent.target.result));
        if (!Array.isArray(config.proxyList) && !Array.isArray(config.directList) && !Array.isArray(config.proxies)) {
          throw new Error('Неверный формат файла');
        }
        const updates = {};
        const arrayKeys = ['proxyList', 'directList', 'proxies'];
        arrayKeys.forEach(key => {
          if (Array.isArray(config[key])) updates[key] = config[key].filter(item => item && typeof item === 'object');
        });
        const scalarKeys = [
          'extensionEnabled', 'autoProxyEnabled', 'autoProxyTimeoutEnabled',
          'autoProxyTimeout', 'autoAddRelated', 'webrtcProtectionEnabled', 'killSwitchEnabled',
          'notificationsEnabled', 'autoSwitchEnabled'
        ];
        scalarKeys.forEach(key => {
          if (config[key] !== undefined) updates[key] = config[key];
        });
        if (config.activeProxyId !== undefined) updates.activeProxyId = config.activeProxyId;
        if (Array.isArray(updates.proxies) && updates.proxies.length > 0 && !updates.activeProxyId) {
          updates.activeProxyId = updates.proxies[0].id;
        }
        chrome.storage.local.set(updates, () => {
          loadData();
          showToast('Конфигурация импортирована', 'success');
        });
      } catch (error) {
        showToast('Ошибка импорта: ' + (error.message || error), 'error');
      }
    };
    reader.readAsText(file);
  };
  fileInput.click();
});

$('dashResetStatsBtn').addEventListener('click', () => {
  if (!confirm('Сбросить статистику запросов и топ доменов?')) return;
  chrome.runtime.sendMessage({ action: 'resetStats' }, () => {
    if (chrome.runtime.lastError) {
      showToast('Не удалось сбросить статистику', 'error');
      return;
    }
    showToast('Статистика сброшена', 'success');
    loadData();
  });
});

// ============= ЖИВОЕ ОБНОВЛЕНИЕ =============

const scheduleReload = debounce(() => {
  const active = document.activeElement;
  if (active && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) return;
  loadData();
}, 250);

chrome.storage.onChanged.addListener((changes) => {
  const relevant = ['proxyList', 'directList', 'proxies', 'activeProxyId', 'extensionEnabled', 'autoProxyEnabled', 'killSwitchEnabled', 'proxyHealth', 'proxyHistory'];
  if (relevant.some(key => changes[key])) scheduleReload();
});

// ============= СТАРТ =============

loadData(() => {
  const initialPage = location.hash.replace('#', '');
  if (['overview', 'servers', 'activity', 'rules', 'settings'].includes(initialPage)) {
    navigateTo(initialPage);
  }
});
