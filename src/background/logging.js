// ===================== ЛОГИ =====================

function logRoute(type, action, details) {
  const time = new Date().toLocaleTimeString('ru-RU');
  logBuffer += `[${time}] ${type}: ${action} - ${details}\n`;
  if (logBuffer.length > MAX_LOG_SIZE) {
    logBuffer = logBuffer.slice(-MAX_LOG_SIZE);
  }
  scheduleLogFlush();
}

function scheduleLogFlush() {
  if (logFlushTimer) return;
  logFlushTimer = setTimeout(() => {
    logFlushTimer = null;
    flushLogs();
  }, LOG_FLUSH_DELAY);
}

function flushLogs() {
  if (!logBuffer) return;
  if (logFlushInFlight) {
    scheduleLogFlush();
    return;
  }

  const chunk = logBuffer;
  const epoch = logEpoch;
  logBuffer = '';
  logFlushInFlight = true;

  chrome.storage.local.get(['routeLogs'], (data) => {
    if (epoch !== logEpoch) {
      logFlushInFlight = false;
      if (logBuffer) scheduleLogFlush();
      return;
    }
    let logs = (data.routeLogs || '') + chunk;
    if (logs.length > MAX_LOG_SIZE) logs = logs.slice(-MAX_LOG_SIZE);
    chrome.storage.local.set({ routeLogs: logs }, () => {
      logFlushInFlight = false;
      if (logBuffer) scheduleLogFlush();
    });
  });
}

function maybeCleanupLogs() {
  chrome.storage.local.get(['lastLogCleanup'], (data) => {
    const last = Number(data.lastLogCleanup) || 0;
    // Первый запуск после обновления: не стираем историю, просто ставим отметку.
    if (!last) {
      chrome.storage.local.set({ lastLogCleanup: Date.now() });
      return;
    }
    if (Date.now() - last < 3 * 60 * 60 * 1000) return;
    chrome.storage.local.set({ routeLogs: '', lastLogCleanup: Date.now() }, () => {
      logRoute('CONFIG', 'Auto-cleanup', 'Логи очищены автоматически');
    });
  });
}

