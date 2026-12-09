/**
 * UI language: Russian (default) and English.
 *
 * The pages are authored in Russian. When uiLanguage is "en", this script
 * translates text nodes and the label attributes (placeholder, title,
 * aria-label, alt) in place, and keeps watching for dynamically rendered UI.
 * Technical logs and diagnostics keep their original text.
 */
(function () {
  const EN = {
    // ---------- static UI ----------
    "5 с": "5 s",
    "Chrome не поддерживает авторизацию SOCKS4/SOCKS5. Используйте привязку по IP или HTTP(S)-прокси.":
      "Chrome does not support SOCKS4/SOCKS5 authentication. Use IP binding or an HTTP(S) proxy.",
    "Chrome не поддерживает авторизацию на SOCKS4/SOCKS5 через расширения. Для таких прокси используйте привязку по IP или HTTP-прокси.":
      "Chrome does not support SOCKS4/SOCKS5 authentication through extensions. For such proxies, use IP binding or an HTTP proxy.",
    "Chrome не поддерживает логин и пароль для SOCKS4/5: используйте привязку по IP или HTTP(S)-прокси.":
      "Chrome does not support a username and password for SOCKS4/5: use IP binding or an HTTP(S) proxy.",
    "IP или hostname": "IP or hostname",
    "Proxy Manager настроен. Дальше можно добавить правила и посмотреть статистику в панели управления.":
      "Proxy Manager is configured. You can add rules and view statistics in the dashboard.",
    "Proxy Manager: настройки": "Proxy Manager: settings",
    "Proxy Manager: панель управления": "Proxy Manager: dashboard",
    "Proxy Manager: первый запуск": "Proxy Manager: first run",
    "URL для проверки маршрута": "URL to test the route",
    "«HTTPS» означает TLS-соединение с самим прокси, а не «прокси для HTTPS-сайтов». Обычный HTTP-прокси выбирается как «HTTP».":
      "“HTTPS” means a TLS connection to the proxy itself, not a proxy for HTTPS sites. A regular HTTP proxy is selected as “HTTP”.",
    "Авто": "Auto",
    "Авто-добавление связанных доменов": "Auto-add related domains",
    "Авто-прокси": "Auto-proxy",
    "Авто-прокси по таймауту": "Auto-proxy on timeout",
    "Авто: недоступные сайты добавляются в прокси": "Auto: unreachable sites are added to the proxy",
    "Автоматически добавлять недоступные сайты в список прокси": "Automatically add unreachable sites to the proxy list",
    "Автоматический режим": "Automatic mode",
    "Автопереключение серверов": "Server auto-switching",
    "Авторизация (необязательно)": "Authentication (optional)",
    "Адрес": "Address",
    "Адрес прокси": "Proxy address",
    "Активный прокси-сервер": "Active proxy server",
    "Безопасность": "Security",
    "Блокировать весь трафик при обрыве соединения с прокси": "Block all traffic if the proxy connection drops",
    "Блокировать трафик при обрыве соединения с прокси": "Block traffic if the proxy connection drops",
    "В прокси": "Via proxy",
    "Введите URL…": "Enter a URL…",
    "Введите адрес: покажем, пойдёт он через прокси или напрямую, какое правило сработало и какую цепочку вернул PAC.":
      "Enter an address: we will show whether it goes through the proxy or direct, which rule matched and what chain the PAC returned.",
    "Вернуть выбранные маршруты к текущим правилам": "Reset the selected routes to the current rules",
    "Версия": "Version",
    "Версия, ссылки и управление конфигурацией": "Version, links and configuration",
    "Внешний IP": "External IP",
    "Внешний IP и отклик в одном месте.": "External IP and latency in one place.",
    "Время ожидания перед добавлением в прокси": "Wait time before adding to the proxy",
    "Время ожидания перед добавлением в прокси (2-30 сек)": "Wait time before adding to the proxy (2-30 s)",
    "Все": "All",
    "Все правила": "All rules",
    "Всего запросов": "Total requests",
    "Глобальный переключатель прокси": "Global proxy switch",
    "Готово": "Done",
    "Далее": "Next",
    "Данные": "Data",
    "Действия": "Actions",
    "Добавить": "Add",
    "Добавить сервер": "Add server",
    "Добавьте прокси-сервер. Его можно проверить прямо здесь.": "Add a proxy server. You can test it right here.",
    "Добро пожаловать в Proxy Manager": "Welcome to Proxy Manager",
    "Домен для списка напрямую": "Domain for the direct list",
    "Домен для списка прокси": "Domain for the proxy list",
    "Домены страницы": "Page domains",
    "Если активный сервер перестал отвечать, трафик уходит на резервный.":
      "If the primary server stops responding, traffic moves to a reserve.",
    "Если основная страница не открылась за указанное время, её домен добавляется в прокси":
      "If the main page does not load in time, its domain is added to the proxy",
    "Если страница не загрузилась за указанное время, домены добавляются в прокси":
      "If the page does not load in time, domains are added to the proxy",
    "Загрузить из синхронизации": "Load from sync",
    "Загрузить правила и настройки из chrome.storage.sync": "Load rules and settings from chrome.storage.sync",
    "Задержка таймаута": "Timeout delay",
    "Задержка таймаута (сек)": "Timeout delay (s)",
    "Задержка таймаута в секундах": "Timeout delay in seconds",
    "Закрыть": "Close",
    "Заполните хост и порт прокси": "Fill in the proxy host and port",
    "Защита WebRTC": "WebRTC protection",
    "Защита данных и предотвращение утечек": "Data protection and leak prevention",
    "Защита от утечек и блокировка трафика при сбое прокси": "Leak protection and traffic blocking on proxy failure",
    "Изменения сохраняются автоматически": "Changes are saved automatically",
    "Иконка расширения на панели Chrome открывает быстрый доступ к состоянию прокси.":
      "The extension icon in Chrome gives quick access to proxy status.",
    "Импорт настроек": "Import settings",
    "Как расширение ведёт себя в фоне и при ошибках загрузки": "How the extension behaves in the background and on load errors",
    "Конфиг": "Config",
    "Лицензия": "License",
    "Логи": "Logs",
    "Логин": "Username",
    "Логин и пароль применяются к HTTP- и HTTPS-прокси автоматически.":
      "Username and password are applied to HTTP and HTTPS proxies automatically.",
    "Маршрутизация, ошибки и автоматические переключения": "Routing, errors and automatic switches",
    "Мой прокси": "My proxy",
    "Назад": "Back",
    "Название": "Name",
    "Напрямую": "Direct",
    "Настройки": "Settings",
    "Настройки сервера": "Server settings",
    "Настройте прокси": "Set up a proxy",
    "Начать": "Start",
    "Недоступные сайты добавляются в прокси, остальное идёт напрямую.":
      "Unreachable sites go through the proxy; everything else goes direct.",
    "Необязательно": "Optional",
    "Несколько прокси": "Multiple proxies",
    "Нет настроенного прокси: при включённом Kill switch сайты не будут открываться.":
      "No proxy configured: with Kill switch on, sites will not open.",
    "О расширении": "About",
    "Обзор": "Overview",
    "Обновить": "Refresh",
    "Общие": "General",
    "Основной сервер используется для проверки IP. Дополнительные образуют резервную цепочку в указанном порядке.":
      "The primary server is used for IP checks. Additional servers form the fallback chain in the listed order.",
    "Основные": "General",
    "Отклик": "Latency",
    "Открыть панель управления": "Open dashboard",
    "Отменить": "Cancel",
    "Очистить логи": "Clear logs",
    "Ошибка прокси": "Proxy error",
    "Ошибки": "Errors",
    "Панель управления": "Dashboard",
    "Пароль": "Password",
    "Переключать основной сервер при сбое или если резерв заметно быстрее":
      "Switch the primary server on failure or when a reserve is notably faster",
    "Поведение расширения при запуске и в фоне": "Extension behavior on startup and in the background",
    "Подсказка": "Hint",
    "Поиск по правилам": "Search rules",
    "Поиск по правилам напрямую": "Search direct rules",
    "Поиск по правилам прокси": "Search proxy rules",
    "Поиск...": "Search...",
    "Показывать системные уведомления о смене сервера и ошибках прокси":
      "Show system notifications about server switches and proxy errors",
    "Порт": "Port",
    "Порт прокси": "Proxy port",
    "Правил": "Rules",
    "Правил пока нет": "No rules yet",
    "Правила": "Rules",
    "Правила маршрутизации": "Routing rules",
    "Правила, проверка прокси и автоматическое переключение при сбоях.":
      "Rules, proxy checks and automatic switching on failure.",
    "Предотвращает утечку реального IP через WebRTC": "Prevents real IP leaks through WebRTC",
    "При анализе страницы автоматически добавлять связанные домены":
      "Automatically add related domains when analyzing a page",
    "При добавлении домена из контекстного меню добавлять и связанные домены вкладки":
      "When adding a domain from the context menu, add the tab's related domains too",
    "Применить": "Apply",
    "Проверить": "Check",
    "Проверить все": "Check all",
    "Проверить ещё раз": "Check again",
    "Проверить маршрут": "Check route",
    "Проверить прокси": "Check proxy",
    "Проверка": "Check",
    "Проверка и статистика": "Checks and statistics",
    "Проверяем прокси…": "Checking the proxy…",
    "Проверяем…": "Checking…",
    "Прокси": "Proxy",
    "Прокси NL": "Proxy NL",
    "Прокси включён": "Proxy enabled",
    "Пропустить настройку": "Skip setup",
    "Разделы настроек": "Settings sections",
    "Разделы панели": "Dashboard sections",
    "Расширение включено": "Extension enabled",
    "Расширение решает, какой трафик отправить через прокси, а какой оставить напрямую. Настройка займёт меньше минуты.":
      "The extension decides which traffic goes through the proxy and which stays direct. Setup takes less than a minute.",
    "Режим": "Mode",
    "Режим работы прокси": "Proxy mode",
    "Репозиторий": "Repository",
    "Роль": "Role",
    "Ручной": "Manual",
    "Ручной: через прокси идут только сайты из ваших правил": "Manual: only sites from your rules go through the proxy",
    "Сбросить статистику": "Reset statistics",
    "Сервер": "Server",
    "Серверов": "Servers",
    "Серверы": "Servers",
    "Синхронизация правил и настроек": "Sync rules and settings",
    "Скопировать версию, настройки без паролей, статусы и последние логи":
      "Copy version, settings without passwords, statuses and recent logs",
    "Скопировать диагностику": "Copy diagnostics",
    "Скрыть сообщение": "Hide message",
    "Сменить сервер": "Change server",
    "Собираем домены…": "Collecting domains…",
    "События": "Events",
    "Состояние прокси, статистика и последние события": "Proxy status, statistics and recent events",
    "Сохранить": "Save",
    "Сохранить и далее": "Save and continue",
    "Список обновляется автоматически. Нажмите, чтобы обновить сейчас": "The list updates automatically. Click to refresh now",
    "Список серверов": "Server list",
    "Таймаут загрузки": "Load timeout",
    "Текущее состояние": "Current state",
    "Тип": "Type",
    "Топ доменов": "Top domains",
    "Уведомления Chrome": "Chrome notifications",
    "Удалить": "Delete",
    "Укажите, какие сайты открывать через прокси, а какие напрямую":
      "Choose which sites go through the proxy and which go direct",
    "Укажите, какие сайты открывать через прокси, а какие напрямую. Список «Напрямую» имеет приоритет.":
      "Choose which sites go through the proxy and which go direct. The “Direct” list takes priority.",
    "Управление прокси-серверами и проверка их доступности": "Manage proxy servers and check availability",
    "Управляйте поведением Proxy Manager": "Manage Proxy Manager behavior",
    "Управляйте поведением Proxy Manager под свои задачи": "Manage Proxy Manager for your workflow",
    "Фильтр событий": "Event filter",
    "Хост": "Host",
    "Через chrome.storage.sync; серверы и пароли не синхронизируются":
      "Via chrome.storage.sync; servers and passwords are not synced",
    "Через прокси": "Via proxy",
    "Что умеет Proxy Manager": "What Proxy Manager does",
    "Экспорт логов": "Export logs",
    "Экспорт настроек": "Export settings",
    "Экспорт, импорт и управление статистикой": "Export, import and statistics",
    "Управление статистикой и диагностикой": "Statistics and diagnostics",
    "Это займёт пару секунд": "This takes a couple of seconds",
    "нет данных": "no data",
    "Язык": "Language",
    "Язык интерфейса расширения": "Extension interface language",

    // ---------- dynamic labels and messages ----------
    "Прокси работает": "Proxy works",
    "Прокси не отвечает": "Proxy is not responding",
    "Прокси выключен": "Proxy is off",
    "Прокси не выбран": "No proxy selected",
    "Трафик идёт напрямую, правила не применяются": "Traffic goes direct; rules are not applied",
    "Добавьте сервер в панели управления": "Add a server in the dashboard",
    "Пара секунд": "A couple of seconds",
    "Проверка…": "Checking…",
    "Работает": "Works",
    "Ошибка": "Error",
    "Прокси недоступен": "Proxy unreachable",
    "Основной": "Primary",
    "Дополнительный": "Additional",
    "Сделать основным": "Make primary",
    "Все серверы проверены": "All servers checked",
    "Нет серверов": "No servers",
    "Нет событий": "No events",
    "Пока нет данных": "No data yet",
    "Нет настроенных серверов": "No configured servers",
    "Включён": "On",
    "Выключен": "Off",
    "Выключено": "Off",
    "Все правила выключены": "All rules are off",
    "Весь трафик идёт напрямую": "All traffic goes direct",
    "Добавьте сервер и выберите его активным": "Add a server and make it active",
    "Прокси переключён": "Proxy switched",
    "Нужна авторизация": "Authentication required",
    "Настройки не применились": "Settings were not applied",
    "Таймаут: прокси не ответил": "Timeout: the proxy did not respond",
    "Прокси недоступен или отклоняет соединение": "Proxy is unreachable or rejects the connection",
    "Заблокировано (Kill switch)": "Blocked (Kill switch)",
    "нет совпадений": "no matches",
    "Правило:": "Rule:",
    "PAC:": "PAC:",
    "Диагностика скопирована": "Diagnostics copied",
    "Не удалось скопировать диагностику": "Could not copy diagnostics",
    "Сервер сохранён": "Server saved",
    "Сервер добавлен": "Server added",
    "Конфигурация импортирована": "Configuration imported",
    "Статистика сброшена": "Statistics reset",
    "Нельзя удалить последний прокси": "You cannot delete the last proxy",
    "Нет настроенных серверов для проверки": "No configured servers to check",
    "Укажите IP или корректный hostname": "Enter an IP or a valid hostname",
    "Порт должен быть от 1 до 65535": "Port must be between 1 and 65535",
    "Фоновый процесс не ответил": "Background process did not respond",
    "Таймаут проверки": "Check timed out",
    "Нет настроенного прокси": "No proxy configured",
    "Авто-прокси (ресурс)": "Auto-proxy (resource)",
    "Авто-прокси (таймаут)": "Auto-proxy (timeout)",
    "Изменить сервер": "Edit server",
    "Проверка не удалась": "The check failed",
    "Прокси не ответил": "The proxy did not respond",
    "Ошибка импорта": "Import error",
    "Сбросить статистику запросов и топ доменов?": "Reset request statistics and top domains?",
    "Удалить прокси": "Delete proxy",
    "Это расширение управляет маршрутизацией трафика через прокси.":
      "This extension manages traffic routing through proxies.",
    "Kill switch включён, но нет настроенного прокси: трафик будет блокироваться":
      "Kill switch is on, but no proxy is configured: traffic will be blocked",
    "Kill switch включён: при обрыве прокси трафик блокируется":
      "Kill switch is on: traffic is blocked if the proxy connection drops",
    "Kill switch включён: без прокси сайты не открываются. Добавьте сервер или выключите защиту.":
      "Kill switch is on: sites will not open without a proxy. Add a server or turn the protection off.",
    "Выключить прокси": "Turn proxy off",
    "Включить прокси": "Turn proxy on",
    "Правила выключены вместе с прокси": "Rules are off along with the proxy",
    "Правила не работают: прокси не настроен": "Rules do not work: no proxy configured",
    "Chrome не смог соединиться с прокси.": "Chrome could not connect to the proxy.",
    "Chrome не установил SOCKS-соединение — вероятно, неверный тип прокси.":
      "Chrome did not establish a SOCKS connection; the proxy type may be wrong.",
    "Адрес прокси недоступен из этой сети.": "The proxy address is unreachable from this network.",
    "Ошибка TLS с прокси — проверьте, нужен ли тип HTTPS.": "TLS error with the proxy; check whether the HTTPS type is needed.",
    "Порт прокси закрыт или сервис не слушает.": "The proxy port is closed or nothing is listening.",
    "Прокси не пропускает HTTPS-туннель (CONNECT).": "The proxy does not allow the HTTPS tunnel (CONNECT).",
    "Прокси требует авторизацию, и учётные данные не приняты.":
      "The proxy requires authentication and the credentials were rejected.",
    "Соединение с прокси сброшено — проверьте фаервол, DPI и порт прокси.":
      "The proxy connection was reset; check the firewall, DPI and proxy port.",
    "Таймаут соединения.": "Connection timed out.",
    "Прокси не ответил за 12 секунд": "The proxy did not respond in 12 seconds",
    "Все серверы проверены": "All servers checked",
    "Проверить ещё раз": "Check again",
    "Доменов не найдено. Обновите страницу и попробуйте ещё раз.":
      "No domains found. Refresh the page and try again.",
    "Домены не найдены": "No domains found",
    "Другой тест уже выполняется": "Another test is already running",
    "Идёт тест прокси": "Proxy test in progress",
    "Логи очищены": "Logs cleared",
    "Логи очищены автоматически": "Logs cleared automatically",
    "Логи пусты": "Logs are empty",
    "Не удалось добавить правило": "Could not add the rule",
    "Не удалось получить домены вкладки": "Could not get the tab domains",
    "Не удалось проверить прокси": "Could not test the proxy",
    "Не удалось разобрать адрес": "Could not parse the address",
    "Не удалось сбросить статистику": "Could not reset statistics",
    "Неверный формат": "Invalid format",
    "Неверный формат файла": "Invalid file format",
    "Недоступен": "Unavailable",
    "Неизвестная ошибка прокси": "Unknown proxy error",
    "Нет адресов для проверки": "No addresses to check",
    "Нет данных о доменах": "No domain data",
    "Нечего загружать из синхронизации": "Nothing to load from sync",
    "Новый сервер": "New server",
    "Откройте обычную страницу, чтобы увидеть её домены": "Open a regular page to see its domains",
    "Очистить все логи?": "Clear all logs?",
    "Переключение прокси": "Proxy switched",
    "Порт должен быть числом от 1 до 65535": "Port must be a number between 1 and 65535",
    "Правила и настройки загружены из синхронизации": "Rules and settings loaded from sync",
    "Проверяем соединение…": "Checking the connection…",
    "Прокси не выбран или настроен не полностью": "No proxy selected or not fully configured",
    "Прокси не найден": "Proxy not found",
    "Прокси не настроен": "Proxy is not configured",
    "Прокси недоступен, резервных серверов нет": "Proxy unreachable, no reserves",
    "Прокси работает, но сервис определения IP недоступен": "The proxy works, but the IP check service is unavailable",
    "Пустой ответ от сервиса проверки IP": "Empty response from the IP check service",
    "Пустой ответ фонового процесса": "Empty response from the background process",
    "Связанные домены добавлены": "Related domains added",
    "Смотрим, какие домены загружает вкладка…": "Looking at the domains the tab loads…",
    "Сначала включите синхронизацию в настройках": "Enable sync in the settings first",
    "Собираем…": "Collecting…",
    "Список": "List",
    "Тест": "Test",
    "Тестовый режим снят по таймауту": "Test mode removed after a timeout",
    "Точных правил для выбранных доменов не было.": "There were no exact rules for the selected domains.",
    "Убрать правило для этого домена": "Remove the rule for this domain",
    "Укажите IP-адрес или корректный hostname": "Enter an IP address or a valid hostname",
    "Фоновый процесс не ответил — попробуйте ещё раз": "The background process did not respond; try again",
    "Фоновый процесс расширения не ответил": "The extension background process did not respond",
    "Часть доменов могла не собраться. Обновите страницу и нажмите «Обновить».":
      "Some domains may not have been collected. Refresh the page and press “Refresh”.",
    "домен": "domain",
    "домена": "domains",
    "доменов": "domains",
    "не отвечает": "not responding",
    "не принимает соединение": "rejects the connection",
    "не установил туннель": "did not establish the tunnel",
    "недоступен": "unreachable",
    "нет активного прокси": "no active proxy",
    "нет прокси": "no proxy",
    "отдаёт ошибку сертификата": "returns a certificate error",
    "требует авторизацию": "requires authentication"
  };

  const PATTERNS = [
    [/^Проверено в (.+)$/i, "Checked at $1"],
    [/^Прокси не ответил за (\d+) секунд(?:ы)?$/i, "Proxy did not respond in $1 seconds"],
    [/^(\d+) мс$/i, "$1 ms"],
    [/^IP (.+), (\d+) мс$/i, "IP $1, $2 ms"],
    [/^(.+), резерв: (\d+)$/i, "$1, backup: $2"],
    [/^Проверить (.+)$/i, "Check $1"],
    [/^Изменить (.+)$/i, "Edit $1"],
    [/^Удалить (.+)$/i, "Delete $1"],
    [/^Сделать основным$/i, "Make primary"],
    [/^Прокси (.+) не отвечает$/i, "Proxy $1 is not responding"],
    [/^Активный: (.+)$/i, "Active: $1"],
    [/^Активный прокси: (.+)$/i, "Active proxy: $1"],
    [/^Правило: (.+)$/i, "Rule: $1"],
    [/^Ошибка: (.+)$/i, "Error: $1"],
    [/^Ошибка импорта: (.+)$/i, "Import error: $1"],
    [/^(\d+) с$/i, "$1 s"],
    [/^Код ошибки Chrome: (\d+)\.$/i, "Chrome error code: $1."],
    [/^Маршрут для (.+)$/i, "Route for $1"],
    [/^Не удалось применить настройки прокси: (.+)$/i, "Could not apply proxy settings: $1"],
    [/^Проверяем (\d+)\/(\d+)$/i, "Checking $1/$2"],
    [/^Прокси (\d+)$/i, "Proxy $1"],
    [/^Правил (\d+), активны (\d+)$/i, "$1 rules, $2 active"],
    [/^Правил (\d+), все активны$/i, "$1 rules, all active"],
    [/^Применить \((.+)\)$/i, "Apply ($1)"],
    [/^Прокси отвечает, (\d+) мс \(сервис определения IP недоступен\)$/i,
      "Proxy responds, $1 ms (IP check service unavailable)"],
    [/^Прокси отвечает: IP (.+), (\d+) мс$/i, "Proxy responds: IP $1, $2 ms"],
    [/^Требуется логин и пароль для (.+)$/i, "Username and password required for $1"],
    [/^Убрать правило для (.+)$/i, "Remove the rule for $1"],
    [/^(.+) добавлен в список прокси$/i, "$1 added to the proxy list"],
    [/^(.+) добавлен в список напрямую$/i, "$1 added to the direct list"],
    [/^(.+) удалён из всех списков$/i, "$1 removed from all lists"],
    [/^Добавлено: (.+)$/i, "Added: $1"],
    [/^Перемещено: (.+)$/i, "Moved: $1"],
    [/^Прокси (.+) недоступен, резервных серверов нет$/i, "Proxy $1 is unreachable, no reserves"],
    [/^Прокси (.+) недоступен, резервные серверы не ответили$/i, "Proxy $1 is unreachable, reserves did not respond"],
    [/^Прокси (.+) не отвечает\. Активный: (.+)$/i, "Proxy $1 is not responding. Active: $2"],
    [/^Прокси (.+) недоступен$/i, "Proxy $1 is unreachable"],
    [/^Неверный тип: сервер работает как (.+), а выбран (.+)\. Смените тип в настройках сервера\.$/i,
      "Wrong type: the server works as $1, but $2 is selected. Change the type in the server settings."],
    [/^(.+) \(правило: (.+)\)$/i, "$1 (rule: $2)"],
    [/^Удалить прокси «(.+)»\?$/i, "Delete proxy “$1”?"]
  ];

  const ATTRS = ["placeholder", "title", "aria-label", "alt"];
  let active = false;
  let observer = null;

  function translate(value) {
    const text = String(value == null ? "" : value);
    const trimmed = text.trim();
    if (!trimmed) return text;

    const normalized = trimmed.replace(/\s+/g, " ");
    const direct = EN[normalized];
    if (direct) return text.replace(trimmed, direct);

    for (const [re, replacement] of PATTERNS) {
      if (re.test(normalized)) {
        return text.replace(trimmed, normalized.replace(re, replacement));
      }
    }
    return text;
  }

  function translateElement(el) {
    if (!el || el.nodeType !== 1) return;
    for (const attr of ATTRS) {
      if (!el.hasAttribute(attr)) continue;
      const value = el.getAttribute(attr);
      const next = translate(value);
      if (next !== value) el.setAttribute(attr, next);
    }
  }

  function translateTree(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      const parent = root.parentElement;
      if (parent && (parent.tagName === "SCRIPT" || parent.tagName === "STYLE")) return;
      const next = translate(root.nodeValue);
      if (next !== root.nodeValue) root.nodeValue = next;
      return;
    }
    if (root.nodeType === 1) translateElement(root);

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null);
    let node = walker.nextNode();
    while (node) {
      if (node.nodeType === 3) {
        const parent = node.parentElement;
        if (!parent || (parent.tagName !== "SCRIPT" && parent.tagName !== "STYLE")) {
          const next = translate(node.nodeValue);
          if (next !== node.nodeValue) node.nodeValue = next;
        }
      } else {
        translateElement(node);
      }
      node = walker.nextNode();
    }
  }

  function observe() {
    if (observer) return;
    observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "characterData") {
          translateTree(mutation.target);
        } else if (mutation.type === "childList") {
          mutation.addedNodes.forEach(node => translateTree(node));
        } else if (mutation.type === "attributes") {
          translateElement(mutation.target);
        }
      }
    });
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  function apply(language) {
    document.documentElement.lang = language === "en" ? "en" : "ru";
    if (language !== "en") return;
    translateTree(document.documentElement);
    observe();
  }

  try {
    chrome.storage.local.get(["uiLanguage"], (data) => {
      const language = data && data.uiLanguage === "en" ? "en" : "ru";
      apply(language);
    });
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.uiLanguage) location.reload();
    });
  } catch (_) {
    // Not an extension page: leave the authored Russian UI.
  }
})();
