// ===================== КОНСТАНТЫ =====================

const CONFIG_KEYS = ['proxyList', 'directList', 'proxies', 'activeProxyId', 'extensionEnabled', 'autoProxyEnabled', 'killSwitchEnabled'];
const MAX_LOG_SIZE = 50000;
const MAX_STAT_DOMAINS = 400;
const STATS_SAVE_DELAY = 1200;
const LOG_FLUSH_DELAY = 400;
const AUTO_PROXY_COOLDOWN = 15000;
const AUTO_NOTIFY_COOLDOWN = 30000;
const RELOAD_COOLDOWN = 5000;
const FALLBACK_FAILURE_WINDOW = 60000;
const FALLBACK_COOLDOWN = 30000;
// Данные о здоровье прокси считаются свежими не дольше 5 минут.
const HEALTH_FRESH_MS = 5 * 60 * 1000;
// Минимальная разница в пинге для переключения на «более быстрый» сервер (защита от шума измерений).
const FASTER_MIN_DELTA_MS = 50;
const MAINTENANCE_ALARM = 'proxyManagerMaintenance';
const RESTORE_ALARM = 'proxyManagerRestoreProxy';
const HEALTH_ALARM = 'proxyManagerHealth';

const RETRYABLE_ERRORS = [
  'net::ERR_NAME_NOT_RESOLVED',
  'net::ERR_NAME_RESOLUTION_FAILED',
  'net::ERR_CONNECTION_REFUSED',
  'net::ERR_CONNECTION_TIMED_OUT',
  'net::ERR_TIMED_OUT',
  'net::ERR_CONNECTION_RESET',
  'net::ERR_CONNECTION_CLOSED',
  'net::ERR_ADDRESS_UNREACHABLE',
  'net::ERR_ADDRESS_INVALID',
  'net::ERR_NETWORK_ACCESS_DENIED',
  'net::ERR_NAME_UNRESOLVED'
];

const PROXY_ERRORS = [
  'net::ERR_PROXY_CONNECTION_FAILED',
  'net::ERR_TUNNEL_CONNECTION_FAILED',
  'net::ERR_PROXY_AUTH_UNSUPPORTED',
  'net::ERR_PROXY_AUTH_REQUESTED',
  'net::ERR_PROXY_CERTIFICATE_INVALID',
  'net::ERR_SOCKS_CONNECTION_FAILED',
  'net::ERR_SOCKS_CONNECTION_HOST_UNREACHABLE',
  'net::ERR_MANDATORY_PROXY_CONFIGURATION_FAILED'
];

const ALL_RETRYABLE_ERRORS = RETRYABLE_ERRORS.concat(PROXY_ERRORS);

const BADGE_COLORS = { P: '#17a34a', D: '#d97706', A: '#2f6feb' };
const DEFAULT_ICON_PATHS = { 16: 'src/assets/logo.png', 48: 'src/assets/logo.png', 128: 'src/assets/logo.png' };
const DOT_ICON_PATHS = {
  error: {
    16: 'src/assets/icons/error-16.png', 32: 'src/assets/icons/error-32.png',
    48: 'src/assets/icons/error-48.png', 128: 'src/assets/icons/error-128.png'
  },
  info: {
    16: 'src/assets/icons/info-16.png', 32: 'src/assets/icons/info-32.png',
    48: 'src/assets/icons/info-48.png', 128: 'src/assets/icons/info-128.png'
  }
};
const INFO_DOT_TTL = 15000;

