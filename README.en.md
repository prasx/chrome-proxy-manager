# Proxy Manager

A Chrome extension for per-site traffic routing through local and remote proxies (SOCKS4/SOCKS5, HTTP/HTTPS) using a PAC script.

[Русская версия](README.md)

<p align="center">
  <img src="docs/screenshots/popup.png" width="420" alt="Proxy Manager popup with active tab domains" />
</p>

<p align="center"><em>Popup: active tab domains, current route and active proxy status</em></p>

## Features

- **Active tab domains** — the popup collects the domains of the current tab and shows which are already routed. For each domain you can choose “Proxy” or “Direct”, apply the changes, or remove the exact rule.
- **Proxy checks** — external IP, latency and clear states: working, not responding, no proxy selected, disabled. If the proxy answers but the IP-check service is blocked, the proxy is not marked dead.
- **Proxy type detection** — if the server answers with a different protocol (e.g. SOCKS5 is selected but the server is HTTP), the check reports which type works instead of “unreachable”.
- **Modes** — a compact **Auto / Manual** switch in the popup header.
- **Two rule lists** — “Via proxy” and “Direct”; the direct list wins.
- **Multiple proxy servers** — a primary server, a fallback chain and background health checks. The primary is chosen in the “Role” column, reserves can be reordered, and the popup has a quick server switcher. If the primary does not respond, the extension tests reserves with a fast ping and switches to a working one; auto-switching can be turned off.
- **Russian and English UI** — the first run asks for the language on a start screen, and it can be changed later in the settings; pages and system notifications apply it without a browser restart.
- **Route tester (PAC debug)** — enter a URL in the dashboard to see whether it goes via proxy or direct, which rule matched and what chain the PAC returned.
- **Fast ping** — IP-check requests run in parallel; a single request has a 6 s timeout (8 s for an explicit dashboard test) so a slow proxy is not dropped before CONNECT. “Test all” runs servers one by one; statuses and latency are shown in the table.
- **HTTP/HTTPS proxy auth** — username and password are supplied automatically. Chrome does not support SOCKS4/SOCKS5 authentication through extensions; the UI warns about it.
- **Auto-proxy** — unreachable sites are added to the proxy list on load errors or timeout.
- **Kill switch** — blocks traffic when the proxy connection fails; the popup shows a badge when it is enabled.
- **WebRTC protection** — prevents real IP leaks.
- **Dashboard** — overview, servers with IP checks, rules, logs and settings.
- **Readable errors** — the popup shows the reason, details go to the logs; a notification opens the log on click.
- **Status dot** — a red dot on the icon for errors, an amber dot when switching to a reserve (the primary failed). A planned switch to a faster server shows no dot and no notification. Chrome system notifications can be turned on or off in the settings.
- **Settings** — state summary, timeout slider, WebRTC protection, Kill switch, server auto-switching, rules/settings sync and statistics reset.
- **Sync and diagnostics** — rules and settings can be synced through `chrome.storage.sync` (servers and passwords are not synced), and “Copy diagnostics” collects the version, statuses and recent logs into one text.

## Screenshots

The screenshots are illustrative: domains, IPs and ports are fictional.

### Overview

<p align="center">
  <img src="docs/screenshots/dashboard-overview.png" alt="Dashboard overview" />
</p>

### Settings

<p align="center">
  <img src="docs/screenshots/dashboard-settings.png" alt="Proxy Manager settings" />
</p>

## How routing works

For every request, the PAC script checks the rules in order:

1. **Direct** list (enabled entries) → `DIRECT`
2. **Via proxy** list (enabled entries) → proxy chain
3. Otherwise → `DIRECT` (or `PROXY 0.0.0.0:0` when Kill switch is on)

The external-IP check (`api.ipify.org`, `ipinfo.io`) always goes strictly through the **active** proxy: if one service is unreachable, the other is used, so the popup and dashboard report the selected server rather than a reserve or a direct connection.

### Fallback chain

For entries in the “Via proxy” list the browser receives a chain like:

```text
SOCKS5 127.0.0.1:1080; SOCKS5 192.168.1.2:1080; DIRECT
```

- the selected (active) proxy goes first;
- then the other configured proxies with host and port;
- finally `DIRECT`, unless Kill switch is enabled.

On proxy errors (`ERR_PROXY_CONNECTION_FAILED`, `ERR_TUNNEL_CONNECTION_FAILED` and similar) the extension logs the failure and, after repeated errors, switches the active server. The IP-test mode does not change the active server and always restores the working configuration.

## Route tester

The “Rules” page has a **“Check route”** block: enter a URL and the extension runs the same PAC Chrome receives, showing the decision (`DIRECT`, a proxy chain or a Kill-switch block) and the matched rule.

## Sync

The **“Sync rules and settings”** setting moves rule lists and settings between devices through `chrome.storage.sync`. Servers, usernames and passwords are **not** synced. “Load from sync” in the dashboard applies the stored rules/settings; enabling the toggle uploads the current state to sync.

## Diagnostics

The **“Copy diagnostics”** button in the dashboard settings collects the extension version, settings (without passwords), the server list with an auth flag, statuses, the last error and the last 120 log lines — ready to attach to a bug report.

## Modes

The switch is in the popup header, next to the settings button:

- **Auto** — unreachable sites are automatically added to the proxy list.
- **Manual** — only sites from your rules use the proxy.

If the proxy is disabled, the modes are unavailable. The current mode is persisted.

## Multiple servers and switching

- For domains in the “Via proxy” list the PAC returns a chain: primary → additional servers in order → `DIRECT`. The browser starts using a reserve immediately without waiting for the background check.
- The primary server is selected with “Make primary” in the “Role” column; additional servers can be reordered with arrows, which changes the fallback chain order.
- Once a minute the extension checks the primary. If it fails twice in a row, reserves are tested with a fast ping and the first available becomes primary. Auto-switching can be disabled in settings.
- If no server responds, the popup and logs show the reason.
- Server statuses and the last latency are shown in the table; “Test all” checks servers one by one.

## Active tab domains

When the popup opens it requests the domains of the active tab:

- shows the main domain and related domains loaded by the page;
- the list refreshes while the popup is open: new domains appear, disappeared ones are removed;
- external rule changes (e.g. after auto-proxy) are reflected immediately;
- marks domains already covered by rules and the current route;
- lets you choose “Proxy” or “Direct” for each domain;
- **Apply** is enabled only when there are changes;
- the **×** button removes the exact rule for a domain;
- **Cancel** restores the current rules.

If a domain remains covered by a wildcard rule, a warning with the rule name appears after clearing.

## Auto-proxy

Auto-proxy works in two modes:

1. **By error** — on navigation or resource load errors the domain is added to the proxy list and the page is reloaded once with loop protection.
2. **By timeout** — if the main page does not load within the configured time (2–30 s), its domain and unfinished resources are added to the proxy. If the page already loaded, slow trackers and ads do not reload the tab.

A wildcard is created only for clearly dynamic subdomains (`cdn3.example.com` → `*.example.com`). Regular subdomains are added exactly (`mail.google.com`) so auto-proxy does not wrap whole sites.

## Proxy authentication

- **HTTP/HTTPS**: the username and password from the server settings are supplied on the proxy auth challenge.
- **SOCKS4/SOCKS5**: Chrome does not support passing credentials for SOCKS proxies through extensions. Use IP binding or an HTTP(S) proxy. The UI shows a warning.

### SOCKS5 with username and password

Chrome offers only the “no authentication” method in the SOCKS handshake, so a server requiring a username and password (e.g. Dante with `method: username`) rejects the connection. This is a browser limitation, not an extension one.

Workarounds:

1. **Bind by IP** on the proxy server for a static IP.
2. **Use an HTTP proxy with Basic auth** (Squid, 3proxy) and select the HTTP type in the extension.
3. **Run a local relay** (e.g. `gost -L socks5://127.0.0.1:1080 -F socks5://user:pass@server:1080`) and point the extension at `127.0.0.1:1080` without credentials.

Credentials are stored locally in the Chrome profile and are never sent anywhere except the proxy itself.

## Security

- **No content scripts and no external messaging.** The extension never injects into sites, and web pages cannot send commands to the service worker.
- **No remote code and no `eval`.** The PAC is built locally from validated hosts, ports and rules. The UI loads no third-party scripts; the Manrope and JetBrains Mono fonts ship with the extension (OFL) instead of being fetched from Google Fonts.
- **Proxy passwords** live only in `chrome.storage.local`; they are not synced or exported. Chrome does not encrypt extension storage, so OS profile protection remains the user's responsibility.
- **Proxy authentication** returns the username and password only on an exact `host:port` match with a configured server; site authentication never receives proxy credentials.
- **Logs and diagnostics** may contain visited domains. Diagnostics are copied only on demand and never include passwords.
- **Broad permissions** (`<all_urls>`, `webRequest`, `tabs`) are required to route traffic, test proxies and collect tab domains; no content scripts are used.

## Settings

The settings page shows the current state and changes parameters without a reload:

- summary: proxy enabled, active server, mode and rule count;
- auto-proxy timeout slider (2–30 s);
- WebRTC protection and Kill switch, with a warning when no proxy is configured;
- Chrome system notifications about server switches and proxy errors;
- server auto-switching;
- rules/settings sync;
- statistics reset.

## Rule patterns

| Pattern | Matches |
|---|---|
| `google.com` | `google.com`, `mail.google.com` |
| `*.ru` | `yandex.ru`, `mail.ru` |
| `*.google.com` | subdomains of `google.com` |
| `192.168.1.1` | that IP |
| `example.com/api` | URLs containing `/api` on that domain |

## Project structure

```text
manifest.json            Chrome manifest and entry point
src/
  background/            service worker; index.js loads feature modules
    index.js             importScripts and load order
    auth.js              proxy authentication
    config.js            PAC generation and applying settings
    health.js            health checks and auto-switching
    requests.js          request routing, errors and timeouts
    testing.js           proxy checks and diagnostics
    ...
  shared/                pure helpers: ids, validation, domains, rules, PAC, UI list
  pages/                 popup, dashboard, settings, onboarding
  ui/                    styles.css and i18n.js
  assets/                logo, icons, self-hosted fonts
_locales/                manifest localization (required at this path by Chrome)
docs/                    screenshots
tests/                   node:test
scripts/                 check.mjs
```

There is no build step: Chrome loads `manifest.json`, the service worker loads modules through `importScripts`, and pages load shared modules with plain `<script>` tags in a fixed order.

## Installation

Requires **Chrome 108 or newer**.

1. Download a release or clone the repository.
2. Open `chrome://extensions/`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the extension folder.
5. The setup wizard opens: choose a language, add a proxy, test it and save.

## Quick start

1. Add a proxy in the onboarding wizard or the dashboard.
2. Add domains to the “Via proxy” / “Direct” lists or use the active-tab domains in the popup.
3. Choose **Auto** or **Manual** in the popup header.
4. Click “Check” in the popup or dashboard to see the external IP and latency.

## Development

The project needs no build step: plain JS/HTML/CSS.

```bash
npm test        # PAC/rules unit tests + service worker integration tests
npm run check   # JS syntax check
```

## Reliability

- Configuration is applied sequentially: fast changes never leave a stale PAC.
- The proxy test restores settings on timeout even if the service worker was suspended.
- Logs are written with debounce and cleaned by alarm rather than a timer that sleeps with the service worker.
- Statistics are saved with throttling and do not grow indefinitely.
- Proxy errors are separated from site network errors so reload loops and extra rules are avoided.
- Identical proxy settings are not re-applied: `chrome.proxy.settings.get` is checked before `set` to avoid connection-pool resets.

## Troubleshooting

If the proxy works but the extension says “unreachable”:

1. **Check the proxy type.** HTTP is a plain HTTP proxy (CONNECT), HTTPS means TLS to the proxy itself, SOCKS4/SOCKS5 are SOCKS. With the wrong type Chrome sends a non-HTTP handshake and the proxy closes the connection. The explicit check in the dashboard (“Servers” → “Check”) probes the working type and reports it.
2. **Check authentication.** For HTTP/HTTPS proxies the extension supplies credentials; SOCKS does not support them — use IP binding.
3. **Read the Chrome error code.** `net::ERR_SOCKS_CONNECTION_FAILED` points to a wrong type or SOCKS auth; `ERR_CONNECTION_RESET` / `ERR_CONNECTION_CLOSED` means the path to the proxy is reset (firewall, DPI, port); `ERR_TIMED_OUT` means no response.
4. **`NONE_NONE/000` and `transaction-end-before-headers` in Squid logs** mean a TCP connection without an HTTP request. A batch with the same timestamp is not a proxy refusal: Chrome closes idle sockets when the PAC changes and cancels requests on timeout. Look for `CONNECT` lines with status 200 instead. The extension does not change the PAC during checks and waits 6–8 seconds before aborting.

## Limitations

- Chrome does not support SOCKS4/SOCKS5 authentication through extensions.
- Kill switch without a configured proxy blocks traffic; the UI warns about it.
- Clearing a domain in the popup removes only exact rules. If a wildcard covers the domain, edit it in the dashboard.

## Links

- [GitHub](https://github.com/prasx/chrome-proxy-manager)
- [Report an issue](https://github.com/prasx/chrome-proxy-manager/issues)
- [Releases](https://github.com/prasx/chrome-proxy-manager/releases)

## License

MIT
