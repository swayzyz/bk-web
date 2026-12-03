(function () {
  "use strict";

  const BK_CONFIG = {
    TZ: "Asia/Jakarta",
    CACHE_KEY: "BK_V1_MATCH_CACHE_V1",
    PREF_KEY: "BK_V1_PREFS_V1",
    WATCH_KEY: "BK_V1_WATCHLIST_V1",
    NOTES_KEY: "BK_V2_MATCH_NOTES_V1",
    CACHE_TTL_MS: 1000 * 60 * 15,
    FETCH_TIMEOUT_MS: 8000,
    FETCH_RETRIES: 1,
    CUSTOM_PROXY_URL: "",
    PROXY_TEMPLATES: [
      "https://api.allorigins.win/raw?url={ENCODED_URL}",
      "https://corsproxy.io/?{ENCODED_URL}"
    ],
    LEAGUES: [
      // 6 Liga Besar
      { id: "eng.1", name: "Premier League", short: "EPL", group: "major", color: "#8b5cf6", priority: 10 },
      { id: "esp.1", name: "La Liga", short: "LALIGA", group: "major", color: "#f97316", priority: 9 },
      { id: "ita.1", name: "Serie A", short: "SERIE A", group: "major", color: "#06b6d4", priority: 9 },
      { id: "ger.1", name: "Bundesliga", short: "BUNDESLIGA", group: "major", color: "#ef4444", priority: 8 },
      { id: "fra.1", name: "Ligue 1", short: "LIGUE 1", group: "major", color: "#eab308", priority: 7 },
      { id: "idn.1", name: "BRI Liga 1", short: "LIGA 1", group: "major", color: "#22c55e", priority: 8 },

      // Kompetisi Besar
      { id: "uefa.champions", name: "UEFA Champions League", short: "UCL", group: "cup", color: "#3b82f6", priority: 11 },
      { id: "uefa.europa", name: "UEFA Europa League", short: "UEL", group: "cup", color: "#f59e0b", priority: 8 },
      { id: "uefa.europa.conf", name: "UEFA Conference League", short: "UECL", group: "cup", color: "#10b981", priority: 6 },
      { id: "esp.copa_del_rey", name: "Copa del Rey", short: "COPA", group: "cup", color: "#ec4899", priority: 7 },
      { id: "eng.fa", name: "FA Cup", short: "FA CUP", group: "cup", color: "#a855f7", priority: 8 },
      { id: "ger.dfb_pokal", name: "DFB-Pokal", short: "DFB", group: "cup", color: "#f43f5e", priority: 6 },
      { id: "ita.coppa_italia", name: "Coppa Italia", short: "COPPA IT", group: "cup", color: "#14b8a6", priority: 6 }
    ]
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  const BK_STATE = {
    selectedDateKey: "",
    selectedLeagues: new Set(BK_CONFIG.LEAGUES.map(l => l.id)),
    focusSingleLeague: false,
    statusFilter: "ALL",
    searchQuery: "",
    theme: "dark",
    compact: false,
    watchlist: new Set(loadJson(BK_CONFIG.WATCH_KEY, [])),
    compareIds: [],
    matches: [],
    lastUpdated: null,
    prevScores: {},
    activeModalMatchId: null,
    activeModalTab: "reasoning"
  };

  window.BK_CONFIG = BK_CONFIG;
  window.BK_STATE = BK_STATE;
  window.BK_STORAGE = { loadJson, saveJson };
})();
