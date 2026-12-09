// ===================== СОСТОЯНИЕ =====================

/** @type {{proxyList: Array, directList: Array, proxies: Array, activeProxyId: (string|null), extensionEnabled: boolean, autoProxyEnabled: boolean, killSwitchEnabled: boolean}} */
let cachedConfig = {
  proxyList: [],
  directList: [],
  proxies: [],
  activeProxyId: null,
  extensionEnabled: true,
  autoProxyEnabled: true,
  killSwitchEnabled: false
};

let configReady = false;
const configReadyWaiters = [];
let applyInFlight = false;
let applyPending = false;
let lastAppliedSignature = '';
const applyIdleWaiters = [];

let logBuffer = '';
let logFlushTimer = null;
let logFlushInFlight = false;
let logEpoch = 0;

let statsSaveTimer = null;
let lastStatsSaveAt = 0;

/** Активный тест: в это время нельзя перезаписывать PAC обычной конфигурацией. */
let testSession = null;
/**
 * Активная проверка активного прокси. Смена PAC во время сетевого запроса
 * заставляет Chrome закрыть соединение до отправки заголовков (в логах прокси
 * это выглядит как transaction-end-before-headers), поэтому на время проверки
 * изменения конфигурации откладываются.
 */
let probeSession = false;
let lastProxyError = null;
let lastIssue = null;
let acknowledgedIssueKey = '';
let issueMuteUntil = 0;
let activeHealthFailures = 0;
let lastAutoSwitchAt = 0;
let lastHealthIssueAt = 0;

/** Переключение не может идти одновременно из двух путей (здоровье и fallback). */
let switchInFlight = false;

/** Попытки авто-прокси, чтобы не долбить storage на каждый ресурс. */
const autoProxyAttempts = new Map();
let lastAutoNotifyAt = 0;

/** Ошибки активного прокси (для автоматического fallback). */
const proxyFailures = new Map();
let lastFallbackAt = 0;
let lastFallbackNotifyAt = 0;
let lastAuthWarningAt = 0;
let lastConfigErrorNotifyAt = 0;
let lastProxyErrorLog = { message: '', at: 0 };

/** Собранные домены вкладок: tabId -> Set<string>. */
const tabDomains = new Map();
let tabDomainsSessionReady = false;
const tabDomainsWaiters = [];
let sessionSaveTimer = null;

/** Состояние загрузки вкладки для авто-прокси по таймауту. */
const tabLoadTimers = new Map();
const lastReloadByTab = new Map();

/** Счётчики и почасовая статистика за текущий день. */
const activityStats = {
  proxy: 0,
  direct: 0,
  daily: [],
  dailyDate: '',
  domains: {}
};

