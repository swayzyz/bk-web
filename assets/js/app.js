(function () {
  "use strict";

  const { WATCH_KEY, NOTES_KEY, LEAGUES } = window.BK_CONFIG;
  const state = window.BK_STATE;
  const { loadJson, saveJson } = window.BK_STORAGE;
  const { getWibDateKey, shiftDateKey } = window.BK_ENGINE;
  const { loadMatchesForDate } = window.BK_FETCHER;
  const {
    showToast,
    copyTextSafe,
    startClock,
    applyPrefs,
    savePrefs,
    updateSelectedDateLabel,
    renderDateGrid,
    renderLeagueChips,
    getFilteredMatches,
    renderDensityAndHighlight,
    renderMatches,
    renderCompareBox,
    openMatchModal,
    renderPortfolioDrawer,
    applyLoadedMatches
  } = window.BK_UI;

  function fetchDate(dateKey, forceRefresh) {
    loadMatchesForDate(dateKey, forceRefresh, applyLoadedMatches);
  }

  function bindEvents() {
    document.getElementById("btnRefresh").addEventListener("click", () => {
      fetchDate(state.selectedDateKey, true);
      showToast("Memperbarui jadwal...");
    });

    document.getElementById("btnThemeCycle").addEventListener("click", () => {
      if (state.theme === "dark") state.theme = "light";
      else if (state.theme === "light") state.theme = "contrast";
      else state.theme = "dark";
      savePrefs();
      applyPrefs();
    });

    document.getElementById("btnCompact").addEventListener("click", () => {
      state.compact = !state.compact;
      savePrefs();
      applyPrefs();
      showToast(state.compact ? "Mode Ringkas aktif" : "Mode Normal aktif");
    });

    document.getElementById("btnCompareToggle").addEventListener("click", () => {
      const box = document.getElementById("compareBox");
      if (state.compareIds.length === 0) {
        showToast("Klik tombol 'Bandingkan' pada 2 kartu laga");
      } else {
        box.classList.toggle("open");
      }
    });

    document.getElementById("btnClearCompare").addEventListener("click", () => {
      state.compareIds = [];
      renderCompareBox();
      renderMatches();
    });

    document.getElementById("btnPortfolioToggle").addEventListener("click", () => {
      const drawer = document.getElementById("portfolioDrawer");
      document.getElementById("dateDrawer").classList.remove("open");
      document.getElementById("leagueDrawer").classList.remove("open");
      renderPortfolioDrawer();
      drawer.classList.toggle("open");
    });

    document.getElementById("btnClosePortfolio").addEventListener("click", () => {
      document.getElementById("portfolioDrawer").classList.remove("open");
    });

    document.getElementById("btnExportNotes").addEventListener("click", () => {
      const store = loadJson(NOTES_KEY, {});
      const entries = Object.values(store);
      if (entries.length === 0) {
        showToast("Belum ada catatan untuk disalin");
        return;
      }
      const lines = entries.map((e, i) =>
        `${i + 1}. ${e.matchTitle} (${e.league} | ${e.score})\n   Before: ${e.before || "-"}\n   After: ${e.after || "-"}`
      );
      copyTextSafe(`=== JURNAL BALL KNOWLEDGE (BK) ===\n${lines.join("\n\n")}`, "Seluruh jurnal BK disalin");
    });

    document.getElementById("btnNextMatch").addEventListener("click", () => {
      const nowMs = Date.now();
      const filtered = getFilteredMatches();
      const upcoming = filtered.find(m => !m.isFt && !m.isLive && new Date(m.kickIso).getTime() >= nowMs)
        || filtered.find(m => !m.isFt);
      if (!upcoming) {
        showToast("Tidak ada laga mendatang pada filter ini");
        return;
      }
      const card = document.querySelector(`.match-card[data-match-id="${CSS.escape(upcoming.id)}"]`);
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        showToast(`Laga terdekat: ${upcoming.home.shortName} vs ${upcoming.away.shortName}`);
      }
    });

    document.getElementById("btnToggleDateDrawer").addEventListener("click", () => {
      document.getElementById("leagueDrawer").classList.remove("open");
      document.getElementById("portfolioDrawer").classList.remove("open");
      document.getElementById("dateDrawer").classList.toggle("open");
    });

    document.getElementById("btnToggleLeagueDrawer").addEventListener("click", () => {
      document.getElementById("dateDrawer").classList.remove("open");
      document.getElementById("portfolioDrawer").classList.remove("open");
      document.getElementById("leagueDrawer").classList.toggle("open");
    });

    document.querySelectorAll(".quick-dates .pill").forEach(pill => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".quick-dates .pill").forEach(p => p.classList.remove("active"));
        pill.classList.add("active");
        const delta = Number(pill.getAttribute("data-offset") || 0);
        const todayKey = getWibDateKey(new Date());
        state.selectedDateKey = shiftDateKey(todayKey, delta);
        updateSelectedDateLabel();
        renderDateGrid(key => fetchDate(key, false));
        fetchDate(state.selectedDateKey, false);
      });
    });

    document.getElementById("btnSelectAllLeagues").addEventListener("click", () => {
      state.focusSingleLeague = false;
      document.getElementById("btnFocusMode").textContent = "Mode Fokus 1 Liga: OFF";
      state.selectedLeagues = new Set(LEAGUES.map(l => l.id));
      renderLeagueChips();
      renderDensityAndHighlight();
      renderMatches();
    });

    document.getElementById("btnFocusMode").addEventListener("click", (e) => {
      state.focusSingleLeague = !state.focusSingleLeague;
      e.currentTarget.textContent = `Mode Fokus 1 Liga: ${state.focusSingleLeague ? "ON" : "OFF"}`;
      if (state.focusSingleLeague && state.selectedLeagues.size > 1) {
        const firstId = [...state.selectedLeagues][0];
        state.selectedLeagues = new Set([firstId]);
        renderLeagueChips();
        renderDensityAndHighlight();
        renderMatches();
      }
    });

    document.getElementById("searchInput").addEventListener("input", (e) => {
      state.searchQuery = e.target.value || "";
      renderMatches();
    });

    document.querySelectorAll(".status-pills .pill").forEach(pill => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".status-pills .pill").forEach(p => p.classList.remove("active"));
        pill.classList.add("active");
        state.statusFilter = pill.getAttribute("data-filter") || "ALL";
        renderMatches();
      });
    });

    document.getElementById("matchList").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-action");
      const id = btn.getAttribute("data-id");

      if (action === "detail") {
        openMatchModal(id, "reasoning");
      } else if (action === "watch") {
        if (state.watchlist.has(id)) {
          state.watchlist.delete(id);
          showToast("Dihapus dari Watchlist");
        } else {
          state.watchlist.add(id);
          showToast("Ditambahkan ke Watchlist");
        }
        saveJson(WATCH_KEY, [...state.watchlist]);
        renderMatches();
      } else if (action === "compare") {
        const idx = state.compareIds.indexOf(id);
        if (idx !== -1) {
          state.compareIds.splice(idx, 1);
        } else {
          if (state.compareIds.length >= 2) state.compareIds.shift();
          state.compareIds.push(id);
        }
        renderCompareBox();
        renderMatches();
      }
    });

    document.getElementById("btnCloseModal").addEventListener("click", () => {
      document.getElementById("detailModal").classList.remove("open");
    });

    document.getElementById("detailModal").addEventListener("click", (e) => {
      if (e.target.id === "detailModal") {
        document.getElementById("detailModal").classList.remove("open");
      }
    });

    document.querySelectorAll("#detailModal .tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-tab");
        if (state.activeModalMatchId && tab) openMatchModal(state.activeModalMatchId, tab);
      });
    });
  }

  // Init
  state.selectedDateKey = getWibDateKey(new Date());
  startClock();
  applyPrefs();
  renderDateGrid(key => fetchDate(key, false));
  renderLeagueChips();
  bindEvents();
  fetchDate(state.selectedDateKey, false);
})();
