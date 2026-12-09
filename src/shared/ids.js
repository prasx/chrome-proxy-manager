/**
 * Общие функции расширения.
 * Здесь живут только чистые помощники и UI-хелперы: файл подключается
 * и в service worker (importScripts), и в обычные страницы расширения.
 */

// ===================== ИДЕНТИФИКАТОРЫ =====================

/**
 * Сравнивает два идентификатора.
 */
function sameProxyId(a, b) {
  if (a == null || b == null) return false;
  return String(a) === String(b);
}

/**
 * Находит прокси-сервер по ID.
 */
function findProxyById(proxies, id) {
  return (proxies || []).find(p => sameProxyId(p.id, id));
}

/**
 * Приводит ID из data-атрибута к числу или строке.
 */
function parseProxyId(value) {
  if (value == null || value === '') return null;
  const str = String(value).trim();
  const num = Number(str);
  if (/^\d+(\.\d+)?$/.test(str) && Number.isFinite(num)) return num;
  return str;
}

