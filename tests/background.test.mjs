import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sharedFiles = ['ids', 'validation', 'utils', 'domains', 'rules', 'pac', 'badge', 'ui'];
const backgroundFiles = [
  'constants', 'state', 'utils', 'notifications', 'sync', 'config', 'logging', 'stats',
  'badge', 'storage-queue', 'health', 'fallback', 'auth', 'proxy-events', 'webrtc',
  'tabs', 'requests', 'testing', 'context-menu', 'related-domains', 'messaging', 'lifecycle'
];
const sharedSource = sharedFiles
  .map(name => fs.readFileSync(new URL(`../src/shared/${name}.js`, import.meta.url), 'utf8'))
  .join('\n');
const backgroundSource = backgroundFiles
  .map(name => fs.readFileSync(new URL(`../src/background/${name}.js`, import.meta.url), 'utf8'))
  .join('\n');

function makeEvent() {
  const listeners = [];
  return {
    listeners,
    addListener(fn) { listeners.push(fn); },
    emit(...args) { listeners.forEach(fn => fn(...args)); }
  };
}

const store = {};
let proxyValue = { mode: 'direct' };
const appliedProxyValues = [];
let lastMessageListener = null;
let runtimeLastError = null;
let activeTabUrl = 'https://example.com/page';
let notificationCreateCount = 0;

function readKeys(keys) {
  if (keys == null) return { ...store };
  if (typeof keys === 'string') return { [keys]: store[keys] };
  if (Array.isArray(keys)) {
    const out = {};
    keys.forEach(key => { out[key] = store[key]; });
    return out;
  }
  const out = {};
  Object.keys(keys).forEach(key => { out[key] = store[key] !== undefined ? store[key] : keys[key]; });
  return out;
}

const events = {
  installed: makeEvent(),
  startup: makeEvent(),
  message: makeEvent(),
  storageChanged: makeEvent(),
  beforeRequest: makeEvent(),
  errorOccurred: makeEvent(),
  completed: makeEvent(),
  authRequired: makeEvent(),
  navigationError: makeEvent(),
  tabRemoved: makeEvent(),
  tabReplaced: makeEvent(),
  contextClicked: makeEvent(),
  alarm: makeEvent(),
  proxyError: makeEvent()
};

const chrome = {
  runtime: {
    get lastError() { return runtimeLastError; },
    onInstalled: events.installed,
    onStartup: events.startup,
    onMessage: events.message,
    getManifest: () => ({ version: '0.8.0' }),
    getURL: path => 'chrome-extension://test/' + path
  },
  storage: {
    local: {
      get(keys, cb) { setTimeout(() => cb(readKeys(keys)), 0); },
      set(values, cb) { Object.assign(store, values); setTimeout(() => cb && cb(), 0); }
    },
    session: {
      get(keys, cb) { setTimeout(() => cb(readKeys(keys)), 0); },
      set(values, cb) { Object.assign(store, values); setTimeout(() => cb && cb(), 0); }
    },
    onChanged: events.storageChanged
  },
  proxy: {
    settings: {
      get(_options, cb) { setTimeout(() => cb({ value: proxyValue }), 0); },
      set(options, cb) {
        proxyValue = options.value;
        appliedProxyValues.push(options.value);
        setTimeout(() => cb && cb(), 0);
      }
    },
    onProxyError: events.proxyError
  },
  webRequest: {
    onBeforeRequest: events.beforeRequest,
    onErrorOccurred: events.errorOccurred,
    onCompleted: events.completed,
    onAuthRequired: events.authRequired
  },
  webNavigation: { onErrorOccurred: events.navigationError },
  tabs: {
    query(_query, cb) {
      setTimeout(() => cb([{ id: 7, url: activeTabUrl }]), 0);
    },
    reload(_tabId, _options, cb) { setTimeout(() => cb && cb(), 0); },
    update(_tabId, _options, cb) { setTimeout(() => cb && cb(), 0); },
    create() {},
    onRemoved: events.tabRemoved,
    onReplaced: events.tabReplaced
  },
  action: {
    setBadgeText() {},
    setBadgeBackgroundColor() {},
    setBadgeTextColor() {},
    setTitle() {},
    setIcon() {}
  },
  contextMenus: {
    removeAll(cb) { setTimeout(() => cb && cb(), 0); },
    create() {},
    onClicked: events.contextClicked
  },
  notifications: { create() { notificationCreateCount += 1; } },
  privacy: {
    network: {
      webRTCIPHandlingPolicy: {
        set(_value, cb) { setTimeout(() => cb && cb(), 0); },
        get(_options, cb) { setTimeout(() => cb({ value: 'default' }), 0); }
      }
    }
  },
  alarms: {
    create() {},
    clear(_name, cb) { if (cb) setTimeout(() => cb(), 0); },
    onAlarm: events.alarm
  }
};

const sandbox = {
  chrome,
  console,
  URL,
  URLSearchParams,
  AbortSignal,
  crypto: globalThis.crypto,
  setTimeout,
  clearTimeout,
  setInterval: () => 0,
  clearInterval: () => {},
  fetch: async () => ({
    ok: true,
    status: 200,
    json: async () => ({ ip: '203.0.113.7' })
  }),
  importScripts() {}
};
vm.createContext(sandbox);
vm.runInContext(sharedSource, sandbox);
vm.runInContext(backgroundSource, sandbox);

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Сбрасывает внутренние кулеры переключения (они живут в контексте sandbox). */
function resetSwitchCooldown() {
  vm.runInContext('lastAutoSwitchAt = 0; lastFallbackAt = 0; activeHealthFailures = 0; switchInFlight = false;', sandbox);
}

function sendMessage(payload) {
  return new Promise((resolve, reject) => {
    const listener = events.message.listeners[events.message.listeners.length - 1];
    if (!listener) { reject(new Error('No message listener')); return; }
    let settled = false;
    const timer = setTimeout(() => { if (!settled) reject(new Error('Message timeout')); }, 3000);
    const done = value => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const keepOpen = listener(payload, {}, done);
    if (keepOpen !== true && !settled) {
      // listener ответит асинхронно; ждём timeout
    }
  });
}

test('background starts, applies PAC and answers auth challenges', async () => {
  store.proxies = [{
    id: 'p1', name: 'Main', host: '127.0.0.1', port: 1080,
    type: 'SOCKS5', enabled: true, username: 'user', password: 'secret'
  }];
  store.activeProxyId = 'p1';
  store.proxyList = [{ id: 'r1', value: 'example.com', enabled: true }];
  store.directList = [{ id: 'r2', value: 'direct.test', enabled: true }];
  store.extensionEnabled = true;
  store.autoProxyEnabled = true;
  store.killSwitchEnabled = false;

  await delay(100);

  assert.ok(appliedProxyValues.length > 0, 'PAC should be applied on startup');
  const pac = proxyValue.pacScript.data;
  assert.match(pac, /SOCKS5 127\.0\.0\.1:1080/);
  assert.match(pac, /example\.com/);

  const authListener = events.authRequired.listeners[0];
  assert.ok(authListener, 'auth listener should be registered');
  const credentials = await new Promise(resolve => {
    authListener({ isProxy: true, challenger: { host: '127.0.0.1', port: 1080 } }, resolve);
  });
  assert.equal(credentials.authCredentials.username, 'user');
  assert.equal(credentials.authCredentials.password, 'secret');

  // Для авторизации сайта колбэк тоже обязателен, иначе Chrome ждёт до таймаута.
  const siteAuth = await new Promise(resolve => {
    authListener({ isProxy: false, challenger: {} }, resolve);
  });
  assert.equal(Object.keys(siteAuth).length, 0);

  events.beforeRequest.emit({
    url: 'https://example.com/page', tabId: 7, type: 'main_frame', requestId: '1'
  });
  await delay(50);

  const stats = await sendMessage({ action: 'getStats' });
  assert.equal(stats.stats.proxy, 1);
  assert.equal(stats.stats.direct, 0);

  const status = await sendMessage({ action: 'getProxyStatus' });
  assert.equal(status.extensionEnabled, true);
  assert.equal(status.activeProxy.id, 'p1');
  assert.equal(status.configuredProxyCount, 1);
});

test('proxy test returns IP and restores the normal PAC', async () => {
  const result = await sendMessage({ action: 'testProxy', proxyId: 'p1' });
  assert.equal(result.success, true);
  assert.equal(result.ip, '203.0.113.7');
  assert.ok(result.latencyMs >= 0);

  await delay(50);
  const restored = proxyValue.pacScript && proxyValue.pacScript.data;
  assert.match(restored, /example\.com/);
  assert.doesNotMatch(restored, /^function FindProxyForURL\(url, host\)\{if\(host==="api\.ipify\.org"/);
});

test('proxy test sees a proxy saved immediately before the message', async () => {
  store.proxies = [
    ...store.proxies,
    {
      id: 'p2', name: 'Fresh', host: '127.0.0.1', port: 1081,
      type: 'PROXY', enabled: true, username: '', password: ''
    }
  ];

  const result = await sendMessage({ action: 'testProxy', proxyId: 'p2' });
  assert.equal(result.success, true);
  assert.equal(result.ip, '203.0.113.7');

  const status = await sendMessage({ action: 'getProxyStatus' });
  assert.equal(status.proxyCount, 2);
  assert.equal(status.configuredProxyCount, 2);
});

test('related domains are scoped to the active tab', async () => {
  const response = await sendMessage({ action: 'getRelatedDomains' });
  assert.equal(response.mainDomain, 'example.com');
  assert.equal(response.relatedDomains.length, 0);
});

test('related domains ignore browser and extension pages', async () => {
  activeTabUrl = 'chrome-extension://test/popup.html';
  const response = await sendMessage({ action: 'getRelatedDomains' });
  assert.equal(response.mainDomain, null);
  activeTabUrl = 'https://example.com/page';
});

test('proxy error stores a visible issue reason and can be acknowledged', async () => {
  events.proxyError.emit({ details: 'net::ERR_PROXY_CONNECTION_FAILED', fatal: true });
  await delay(30);

  const status = await sendMessage({ action: 'getProxyStatus' });
  assert.equal(status.lastIssue.kind, 'proxy');
  assert.match(status.lastIssue.message, /не принимает соединение/);
  assert.match(status.lastIssue.detail, /ERR_PROXY_CONNECTION_FAILED/);

  const acknowledged = await sendMessage({ action: 'acknowledgeIssue' });
  assert.equal(acknowledged.success, true);
  await delay(30);

  const after = await sendMessage({ action: 'getProxyStatus' });
  assert.equal(after.lastIssue, null);
});

test('health check switches to a working reserve and records health', async () => {
  store.activeProxyId = 'p1';
  await delay(50);
  const originalFetch = sandbox.fetch;

  sandbox.fetch = async (url) => {
    if (String(url).includes('ipify')) throw new Error('active proxy is down');
    return { ok: true, status: 204, json: async () => ({}) };
  };

  try {
    events.alarm.emit({ name: 'proxyManagerHealth' });
    await delay(2200);

    const status = await sendMessage({ action: 'getProxyStatus' });
    assert.equal(status.activeProxy.id, 'p2');
    assert.equal(store.proxyHealth.p1.status, 'offline');
    assert.equal(store.proxyHealth.p2.status, 'online');
  } finally {
    sandbox.fetch = originalFetch;
  }
});

test('switches to the fastest available proxy when active is down, not the first in the list', async () => {
  store.proxies = [
    { id: 'p1', name: 'Main', host: '10.0.0.1', port: 1080, type: 'SOCKS5', enabled: true },
    { id: 'p2', name: 'Slow', host: '10.0.0.2', port: 1081, type: 'PROXY', enabled: true },
    { id: 'p3', name: 'Fast', host: '10.0.0.3', port: 1082, type: 'PROXY', enabled: true }
  ];
  store.activeProxyId = 'p1';
  store.proxyHealth = {};
  await sendMessage({ action: 'getProxyStatus' });

  const originalFetch = sandbox.fetch;
  sandbox.fetch = async (url) => {
    if (String(url).includes('ipify')) throw new Error('active proxy is down');
    // Запросы к сервисам идут параллельно: задержку определяет прокси,
    // через который сейчас идёт проверка (видно по первой строке тестового PAC).
    const pac = proxyValue.pacScript ? proxyValue.pacScript.data : '';
    await delay(/return "PROXY 10\.0\.0\.2:1081";/.test(pac) ? 120 : 20);
    return { ok: true, status: 204, json: async () => ({}) };
  };

  try {
    resetSwitchCooldown();
    events.alarm.emit({ name: 'proxyManagerHealth' });
    await delay(2600);

    const status = await sendMessage({ action: 'getProxyStatus' });
    assert.equal(status.activeProxy.id, 'p3', 'должен выбрать самый быстрый (p3), а не первый доступный (p2)');
    // Порядок списка сохранён — серверы не переупорядочиваются.
    assert.deepEqual(store.proxies.map(p => p.id), ['p1', 'p2', 'p3']);
    assert.ok(store.proxyHealth.p2.latencyMs > store.proxyHealth.p3.latencyMs, 'p2 медленнее p3');
  } finally {
    sandbox.fetch = originalFetch;
  }
});

test('keeps the active proxy when it is already the fastest available', async () => {
  store.proxies = [
    { id: 'p1', name: 'Main', host: '10.0.0.1', port: 1080, type: 'SOCKS5', enabled: true },
    { id: 'p2', name: 'Slow', host: '10.0.0.2', port: 1081, type: 'PROXY', enabled: true }
  ];
  store.activeProxyId = 'p1';
  store.proxyHealth = {
    p2: { status: 'online', latencyMs: 150, ip: '203.0.113.2', checkedAt: Date.now() }
  };
  await sendMessage({ action: 'getProxyStatus' });

  const originalFetch = sandbox.fetch;
  sandbox.fetch = async (url) => {
    if (String(url).includes('ipify')) {
      await delay(30);
      return { ok: true, status: 200, json: async () => ({ ip: '203.0.113.1' }) };
    }
    return { ok: true, status: 204, json: async () => ({}) };
  };

  try {
    resetSwitchCooldown();
    events.alarm.emit({ name: 'proxyManagerHealth' });
    await delay(1600);

    const status = await sendMessage({ action: 'getProxyStatus' });
    assert.equal(status.activeProxy.id, 'p1', 'активный должен остаться, если он уже самый быстрый');
  } finally {
    sandbox.fetch = originalFetch;
  }
});

test('switches to a clearly faster available proxy while active is healthy', async () => {
  store.proxies = [
    { id: 'p1', name: 'Main', host: '10.0.0.1', port: 1080, type: 'SOCKS5', enabled: true },
    { id: 'p3', name: 'Fast', host: '10.0.0.3', port: 1082, type: 'PROXY', enabled: true }
  ];
  store.activeProxyId = 'p1';
  store.proxyHealth = {
    p3: { status: 'online', latencyMs: 30, ip: '203.0.113.3', checkedAt: Date.now() }
  };
  await sendMessage({ action: 'getProxyStatus' });

  const originalFetch = sandbox.fetch;
  sandbox.fetch = async (url) => {
    if (String(url).includes('ipify')) {
      await delay(150);
      return { ok: true, status: 200, json: async () => ({ ip: '203.0.113.1' }) };
    }
    await delay(30);
    return { ok: true, status: 204, json: async () => ({}) };
  };

  try {
    resetSwitchCooldown();
    events.alarm.emit({ name: 'proxyManagerHealth' });
    await delay(2000);

    const status = await sendMessage({ action: 'getProxyStatus' });
    assert.equal(status.activeProxy.id, 'p3', 'должен переключиться на заметно более быстрый доступный сервер');
  } finally {
    sandbox.fetch = originalFetch;
  }
});

test('explicit test reports the protocol that actually works when the type is wrong', async () => {
  store.proxies = [
    { id: 'p1', name: 'Main', host: '10.0.0.1', port: 1080, type: 'SOCKS5', enabled: true },
    { id: 'p10', name: 'WrongSOCKS', host: '10.10.10.10', port: 1080, type: 'SOCKS5', enabled: true }
  ];
  store.activeProxyId = 'p1';
  await sendMessage({ action: 'getProxyStatus' });

  const originalFetch = sandbox.fetch;
  sandbox.fetch = async () => {
    const pac = proxyValue.pacScript ? proxyValue.pacScript.data : '';
    // Сервер — обычный HTTP-прокси: на SOCKS-рукопожатие он не отвечает.
    // Первая строка PAC — проба конкретного сервера, её и проверяем.
    if (/return "SOCKS5 10\.10\.10\.10:1080";/.test(pac)) throw new Error('Failed to fetch');
    return { ok: true, status: 204, json: async () => ({}) };
  };

  try {
    const result = await sendMessage({ action: 'testProxy', proxyId: 'p10' });
    assert.equal(result.success, false);
    assert.equal(result.error, 'type-mismatch');
    assert.equal(result.suggestedType, 'PROXY');
    assert.match(result.message, /HTTP/);
    await delay(50);
    assert.equal(store.proxyHealth.p10.status, 'offline');
  } finally {
    sandbox.fetch = originalFetch;
  }
});

test('a blocked IP-check service does not mark a working proxy as down', async () => {
  store.proxies = [
    { id: 'p11', name: 'HTTP proxy', host: '10.20.20.20', port: 3128, type: 'PROXY', enabled: true }
  ];
  store.activeProxyId = 'p11';
  await sendMessage({ action: 'getProxyStatus' });

  const originalFetch = sandbox.fetch;
  sandbox.fetch = async (url) => {
    const value = String(url);
    // Прокси не пропускает сервисы определения IP, но туннель работает.
    if (value.includes('ipify') || value.includes('ipinfo')) throw new Error('Failed to fetch');
    return { ok: true, status: 204, json: async () => ({}) };
  };

  try {
    const result = await sendMessage({ action: 'testProxy', proxyId: 'p11' });
    assert.equal(result.success, true);
    assert.equal(result.ip, null);
    assert.equal(result.note, 'ip-service-unreachable');
    await delay(50);
    assert.equal(store.proxyHealth.p11.status, 'online');
  } finally {
    sandbox.fetch = originalFetch;
  }
});

test('SOCKS5 with credentials explains the Chrome auth limitation', async () => {
  store.proxies = [
    {
      id: 'p12', name: 'Dante', host: '10.30.30.30', port: 1080,
      type: 'SOCKS5', enabled: true, username: 'user', password: 'secret'
    }
  ];
  store.activeProxyId = 'p12';
  await sendMessage({ action: 'getProxyStatus' });

  const originalFetch = sandbox.fetch;
  sandbox.fetch = async () => { throw new Error('Failed to fetch'); };

  try {
    const result = await sendMessage({ action: 'testProxy', proxyId: 'p12' });
    assert.equal(result.success, false);
    assert.match(result.message, /Chrome не поддерживает логин и пароль для SOCKS/);
  } finally {
    sandbox.fetch = originalFetch;
  }
});

test('net error hints explain transport failures, not auth', () => {
  const reset = vm.runInContext('describeNetError("net::ERR_CONNECTION_RESET")', sandbox);
  assert.match(reset, /сброшено/);
  const refused = vm.runInContext('describeNetError("net::ERR_CONNECTION_REFUSED")', sandbox);
  assert.match(refused, /закрыт/);
  const timeout = vm.runInContext('describeNetError("net::ERR_TIMED_OUT")', sandbox);
  assert.match(timeout, /Таймаут/);
});

test('system notifications respect the settings toggle', async () => {
  const count = notificationCreateCount;

  // Кэш service worker говорит «включено», но в storage уже «выключено»:
  // так бывает, если тумблер выключили, пока SW спал.
  store.notificationsEnabled = false;
  vm.runInContext('notificationsEnabled = true;', sandbox);
  vm.runInContext('notifyUser("Тест", "Сообщение");', sandbox);
  await delay(20);
  assert.equal(notificationCreateCount, count, 'при выключенных уведомлениях create не вызывается');

  store.notificationsEnabled = true;
  vm.runInContext('notifyUser("Тест", "Сообщение");', sandbox);
  await delay(20);
  assert.equal(notificationCreateCount, count + 1);
});

test('identical PAC is not re-applied through chrome.proxy.settings.set', async () => {
  await sendMessage({ action: 'getProxyStatus' });
  await delay(50);
  const before = appliedProxyValues.length;

  // Сбрасываем подпись, чтобы проверка дошла до сверки фактического значения.
  vm.runInContext('lastAppliedSignature = "";', sandbox);
  vm.runInContext('applyProxyConfigNow();', sandbox);
  await delay(100);

  assert.equal(appliedProxyValues.length, before, 'тот же PAC не должен устанавливаться повторно');
});

test('auto-switch can be disabled', async () => {
  store.proxies = [
    { id: 'p20', name: 'Main', host: '10.50.0.1', port: 1080, type: 'SOCKS5', enabled: true },
    { id: 'p21', name: 'Reserve', host: '10.50.0.2', port: 1080, type: 'SOCKS5', enabled: true }
  ];
  store.activeProxyId = 'p20';
  await sendMessage({ action: 'getProxyStatus' });
  vm.runInContext('autoSwitchEnabled = false;', sandbox);

  const originalFetch = sandbox.fetch;
  sandbox.fetch = async () => { throw new Error('Failed to fetch'); };

  try {
    resetSwitchCooldown();
    events.alarm.emit({ name: 'proxyManagerHealth' });
    await delay(1500);

    const status = await sendMessage({ action: 'getProxyStatus' });
    assert.equal(status.activeProxy.id, 'p20', 'при выключенном автопереключении сервер не меняется');
  } finally {
    sandbox.fetch = originalFetch;
    vm.runInContext('autoSwitchEnabled = true;', sandbox);
  }
});
