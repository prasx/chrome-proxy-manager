// ===================== WEBRTC =====================

function applyWebrtcPolicy(enabled, callback) {
  try {
    chrome.privacy.network.webRTCIPHandlingPolicy.set(
      { value: enabled ? 'proxy_only' : 'default' },
      () => {
        const error = chrome.runtime.lastError && chrome.runtime.lastError.message;
        if (callback) callback(error || null);
      }
    );
  } catch (error) {
    if (callback) callback(String(error && error.message || error));
  }
}

function applyStoredWebrtcPolicy() {
  chrome.storage.local.get(['webrtcProtectionEnabled'], (data) => {
    if (data.webrtcProtectionEnabled === true) applyWebrtcPolicy(true);
  });
}

