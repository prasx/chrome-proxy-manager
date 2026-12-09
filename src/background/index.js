/**
 * Service worker entry point.
 *
 * Chrome loads classic workers one file at a time; importScripts keeps the
 * shared scope and the load order explicit. Feature modules below register
 * their own chrome.* listeners and export functions through that shared scope.
 */
importScripts(
  // Pure shared helpers, also used by the extension pages.
  "../shared/ids.js",
  "../shared/validation.js",
  "../shared/utils.js",
  "../shared/domains.js",
  "../shared/rules.js",
  "../shared/pac.js",
  "../shared/badge.js",

  // Worker state and primitives.
  "./constants.js",
  "./state.js",
  "./utils.js",
  "./notifications.js",
  "./sync.js",
  "./config.js",
  "./logging.js",
  "./stats.js",
  "./badge.js",
  "./storage-queue.js",

  // Proxy lifecycle.
  "./health.js",
  "./fallback.js",
  "./auth.js",
  "./proxy-events.js",
  "./webrtc.js",

  // Navigation and request routing.
  "./tabs.js",
  "./requests.js",
  "./testing.js",

  // Entry points and initialization (must stay last).
  "./context-menu.js",
  "./related-domains.js",
  "./messaging.js",
  "./lifecycle.js"
);
