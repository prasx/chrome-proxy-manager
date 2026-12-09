// ===================== ДОМЕННЫЕ ГРУППЫ =====================

const TWO_LEVEL_TLDS = new Set([
  'co.uk', 'com.au', 'co.jp', 'com.br', 'co.in', 'co.za',
  'com.ru', 'net.ru', 'org.ru', 'co.nz', 'co.kr', 'com.cn',
  'co.id', 'com.tr', 'com.mx', 'com.ar', 'co.il', 'com.sg'
]);

/**
 * Извлекает базовый домен (2-й или 3-й уровень с учётом двухуровневых TLD).
 */
function extractBaseDomain(domain) {
  let value = String(domain || '').trim().toLowerCase();
  const slash = value.indexOf('/');
  if (slash !== -1) value = value.slice(0, slash);
  if (value.startsWith('*.')) value = value.slice(2);
  if (!value.includes('.')) return value;
  if (isValidIP(value)) return value;
  const parts = value.split('.');
  if (parts.length === 2) return value;
  const lastTwo = parts.slice(-2).join('.');
  if (TWO_LEVEL_TLDS.has(lastTwo)) return parts.length >= 3 ? parts.slice(-3).join('.') : value;
  return parts.slice(-2).join('.');
}

/**
 * Признак «плавающего» поддомена CDN/балансировщика.
 */
function looksDynamicSubdomain(label) {
  if (!label) return false;
  if (/^(cdn|cache|edge|node|server|static|img|image|media|video|assets?|data|web|rr|api)\d*$/i.test(label)) return true;
  if (/^[a-z0-9]+-{2,}/i.test(label)) return true;
  if (/^[a-z]+\d{2,}$/i.test(label)) return true;
  if (/^\d{1,3}-/.test(label)) return true;
  if (/^[a-f0-9]{12,}$/i.test(label)) return true;
  return false;
}

/**
 * Нормализует домен для правил.
 * Раньше любой поддомен 3-го уровня превращался в *.example.com,
 * из-за чего авто-прокси неожиданно заворачивал целые сайты.
 * Теперь wildcard появляется только для явно динамических поддоменов.
 */
function normalizeDomain(domain) {
  if (!domain) return '';
  let value = String(domain).trim().toLowerCase().replace(/\.$/, '');
  const slash = value.indexOf('/');
  if (slash !== -1) value = value.slice(0, slash);
  if (!value) return '';
  if (isValidIP(value)) return value;
  const parts = value.split('.');
  if (parts.length < 3) return value;
  if (!looksDynamicSubdomain(parts[0])) return value;
  const base = extractBaseDomain(value);
  return base && base !== value ? '*.' + base : value;
}

/**
 * Хост, который безопасно добавить в список прокси по ошибке загрузки.
 * Локальные адреса не трогаем: через прокси они всё равно не откроются.
 */
function isAutoProxyCandidate(host) {
  if (!host) return false;
  const value = String(host).trim().toLowerCase().replace(/\.$/, '');
  if (!value) return false;
  if (value === 'localhost' || value.endsWith('.localhost') || value.endsWith('.local')) return false;
  if (value.endsWith('.onion')) return false;
  if (isValidIP(value)) {
    if (/^127\./.test(value)) return false;
    if (/^10\./.test(value)) return false;
    if (/^192\.168\./.test(value)) return false;
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(value)) return false;
    if (value === '::1' || value === '0.0.0.0') return false;
  }
  return true;
}

/**
 * Группирует домены по базовому домену, сортирует — базовый домен первым.
 * @returns {Array<{base: string, sites: Array}>}
 */
function groupDomainsByBase(sites) {
  const groups = {};
  (sites || []).forEach(site => {
    const base = extractBaseDomain(site && site.value);
    if (!groups[base]) groups[base] = { base, sites: [] };
    groups[base].sites.push(site);
  });

  const sorted = Object.values(groups);
  sorted.forEach(group => {
    group.sites.sort((a, b) => {
      if (a.value === group.base || a.value === '*.' + group.base) return -1;
      if (b.value === group.base || b.value === '*.' + group.base) return 1;
      const aW = String(a.value).startsWith('*.');
      const bW = String(b.value).startsWith('*.');
      if (aW && !bW) return -1;
      if (!aW && bW) return 1;
      return String(a.value).localeCompare(String(b.value));
    });
  });
  return sorted;
}

