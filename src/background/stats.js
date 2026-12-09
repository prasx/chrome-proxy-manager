// ===================== СТАТИСТИКА =====================

function initDaily(now) {
  activityStats.daily = Array(24).fill(0).map((_, i) => {
    const date = new Date(now || Date.now());
    date.setHours(i, 0, 0, 0);
    return { proxy: 0, direct: 0, timestamp: date.getTime() };
  });
  activityStats.dailyDate = new Date(now || Date.now()).toDateString();
}

function initStats() {
  chrome.storage.local.get(['activityStats'], (data) => {
    if (data.activityStats && typeof data.activityStats === 'object') {
      Object.assign(activityStats, data.activityStats);
    }
    if (!Array.isArray(activityStats.daily) || activityStats.daily.length !== 24 ||
        activityStats.dailyDate !== new Date().toDateString()) {
      initDaily();
    }
    if (!activityStats.domains || typeof activityStats.domains !== 'object') {
      activityStats.domains = {};
    }
    pruneStatsDomains();
  });
}

function saveStatsNow() {
  lastStatsSaveAt = Date.now();
  chrome.storage.local.set({ activityStats });
}

function saveStatsSoon() {
  clearTimeout(statsSaveTimer);
  if (Date.now() - lastStatsSaveAt > 5000) {
    saveStatsNow();
    return;
  }
  statsSaveTimer = setTimeout(saveStatsNow, STATS_SAVE_DELAY);
}

function pruneStatsDomains() {
  const entries = Object.entries(activityStats.domains);
  if (entries.length <= MAX_STAT_DOMAINS) return;
  entries.sort((a, b) =>
    ((b[1].proxy || 0) + (b[1].direct || 0)) - ((a[1].proxy || 0) + (a[1].direct || 0))
  );
  activityStats.domains = Object.fromEntries(entries.slice(0, Math.floor(MAX_STAT_DOMAINS * 0.75)));
}

function updateStats(routeType, domain) {
  if (!domain) return;
  const now = new Date();
  if (activityStats.dailyDate !== now.toDateString()) initDaily(now);

  if (routeType === 'PROXY') activityStats.proxy++;
  else activityStats.direct++;

  const key = String(domain).toLowerCase();
  if (!activityStats.domains[key]) activityStats.domains[key] = { proxy: 0, direct: 0 };
  if (routeType === 'PROXY') activityStats.domains[key].proxy++;
  else activityStats.domains[key].direct++;

  const hour = now.getHours();
  if (!activityStats.daily[hour]) activityStats.daily[hour] = { proxy: 0, direct: 0 };
  if (routeType === 'PROXY') activityStats.daily[hour].proxy++;
  else activityStats.daily[hour].direct++;

  pruneStatsDomains();
  saveStatsSoon();
}

