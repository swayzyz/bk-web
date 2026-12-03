(function () {
  "use strict";

  const { TZ, PREF_KEY, NOTES_KEY, LEAGUES } = window.BK_CONFIG;
  const state = window.BK_STATE;
  const { loadJson, saveJson } = window.BK_STORAGE;
  const {
    getWibDateKey,
    shiftDateKey,
    formatIndoDate,
    computeFormSplit,
    computeLikelyOutcomes
  } = window.BK_ENGINE;

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2100);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, "&#39;");
  }

  function copyTextSafe(text, toastMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(toastMsg)).catch(() => showToast("Gagal menyalin otomatis"));
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); showToast(toastMsg); } catch (_) {}
      document.body.removeChild(ta);
    }
  }

  function startClock() {
    const clockEl = document.getElementById("wibClock");
    const dateEl = document.getElementById("wibDate");
    function tick() {
      const now = new Date();
      const timePart = new Intl.DateTimeFormat("id-ID", {
        timeZone: TZ,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }).format(now).replace(/\./g, ":");
      const fullDate = new Intl.DateTimeFormat("id-ID", {
        timeZone: TZ,
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      }).format(now);
      clockEl.textContent = `${timePart} WIB`;
      dateEl.textContent = fullDate;
    }
    tick();
    setInterval(tick, 1000);
  }

  function applyPrefs() {
    const prefs = loadJson(PREF_KEY, { theme: "dark", compact: false });
    state.theme = prefs.theme || "dark";
    state.compact = !!prefs.compact;
    document.documentElement.setAttribute("data-theme", state.theme);
    document.documentElement.setAttribute("data-compact", state.compact ? "1" : "0");

    const themeBtn = document.getElementById("btnThemeCycle");
    if (state.theme === "dark") themeBtn.textContent = "🌙 Tema: Gelap";
    else if (state.theme === "light") themeBtn.textContent = "☀️ Tema: Terang";
    else themeBtn.textContent = "🔆 Tema: Kontras";

    const compBtn = document.getElementById("btnCompact");
    compBtn.classList.toggle("active", state.compact);
    compBtn.textContent = state.compact ? "⚡ Ringkas: ON" : "⚡ Ringkas";
  }

  function savePrefs() {
    saveJson(PREF_KEY, { theme: state.theme, compact: state.compact });
  }

  function updateSelectedDateLabel() {
    const todayKey = getWibDateKey(new Date());
    const el = document.getElementById("selectedDateLabel");
    if (state.selectedDateKey === todayKey) el.textContent = "Hari Ini";
    else if (state.selectedDateKey === shiftDateKey(todayKey, -1)) el.textContent = "Kemarin";
    else if (state.selectedDateKey === shiftDateKey(todayKey, 1)) el.textContent = "Besok";
    else el.textContent = formatIndoDate(state.selectedDateKey);
  }

  function renderDateGrid(onSelectDate) {
    const todayKey = getWibDateKey(new Date());
    const grid = document.getElementById("dateGrid");
    grid.innerHTML = "";
    for (let offset = -1; offset <= 14; offset++) {
      const key = shiftDateKey(todayKey, offset);
      const label = offset === -1 ? "Kemarin" : offset === 0 ? "Hari Ini" : offset === 1 ? "Besok" : `+${offset} Hari`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "date-chip" + (key === state.selectedDateKey ? " selected" : "");
      btn.innerHTML = `<strong>${label}</strong><small>${formatIndoDate(key)}</small>`;
      btn.addEventListener("click", () => {
        state.selectedDateKey = key;
        updateSelectedDateLabel();
        renderDateGrid(onSelectDate);
        document.getElementById("dateDrawer").classList.remove("open");
        if (onSelectDate) onSelectDate(key);
      });
      grid.appendChild(btn);
    }
    updateSelectedDateLabel();
  }

  function updateLeagueSummary() {
    document.getElementById("selectedLeagueCount").textContent = String(state.selectedLeagues.size);
    const sumEl = document.getElementById("activeLeagueSummary");
    if (state.selectedLeagues.size === LEAGUES.length) {
      sumEl.textContent = "Semua 6 Liga Besar & 7 Kompetisi Aktif";
    } else if (state.selectedLeagues.size === 1) {
      const onlyId = [...state.selectedLeagues][0];
      const found = LEAGUES.find(l => l.id === onlyId);
      sumEl.textContent = `Fokus: ${found ? found.name : onlyId}`;
    } else {
      sumEl.textContent = `${state.selectedLeagues.size} Liga/Kompetisi Dipilih`;
    }
  }

  function renderLeagueChips() {
    const majorWrap = document.getElementById("majorLeaguesChips");
    const cupWrap = document.getElementById("cupLeaguesChips");
    majorWrap.innerHTML = "";
    cupWrap.innerHTML = "";

    LEAGUES.forEach(lg => {
      const active = state.selectedLeagues.has(lg.id);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "lg-chip" + (active ? " active" : "");
      chip.style.borderColor = active ? lg.color : "";
      chip.innerHTML = `<span class="lg-dot" style="background:${lg.color}"></span><span>${lg.name}</span>`;
      chip.addEventListener("click", () => {
        if (state.focusSingleLeague) {
          state.selectedLeagues = new Set([lg.id]);
        } else {
          if (state.selectedLeagues.has(lg.id)) {
            if (state.selectedLeagues.size > 1) state.selectedLeagues.delete(lg.id);
            else showToast("Minimal pilih 1 liga/kompetisi");
          } else {
            state.selectedLeagues.add(lg.id);
          }
        }
        renderLeagueChips();
        updateLeagueSummary();
        renderDensityAndHighlight();
        renderMatches();
      });

      if (lg.group === "major") majorWrap.appendChild(chip);
      else cupWrap.appendChild(chip);
    });

    updateLeagueSummary();
  }

  function getFilteredMatches() {
    const q = state.searchQuery.trim().toLowerCase();
    const notesStore = loadJson(NOTES_KEY, {});
    return state.matches.filter(m => {
      if (!state.selectedLeagues.has(m.leagueId)) return false;

      if (state.statusFilter === "LIVE" && !m.isLive) return false;
      if (state.statusFilter === "FT" && !m.isFt) return false;
      if (state.statusFilter === "WATCHLIST" && !state.watchlist.has(m.id)) return false;
      if (state.statusFilter === "NOTED") {
        const rec = notesStore[m.id];
        if (!rec || (!rec.before && !rec.after)) return false;
      }
      if (state.statusFilter === "NONZERO") {
        const hs = Number(m.home.score ?? 0);
        const as = Number(m.away.score ?? 0);
        if (!m.isLive && !m.isFt) return false;
        if (m.isFt && hs === 0 && as === 0) return false;
      }

      if (q) {
        const hay = [
          m.home.name,
          m.away.name,
          m.home.shortName,
          m.away.shortName,
          m.leagueName,
          m.leagueShort,
          m.isLive ? "LIVE" : "",
          m.isFt ? "FT" : "",
          m.statusLabel
        ].join(" ").toLowerCase();
        const tokens = q.split(/\s+/).filter(Boolean);
        if (!tokens.every(t => hay.includes(t))) return false;
      }

      return true;
    });
  }

  function renderDensityAndHighlight() {
    const scope = state.matches.filter(m => state.selectedLeagues.has(m.leagueId));
    const strip = document.getElementById("densityStrip");
    const banner = document.getElementById("highlightBanner");

    if (scope.length === 0) {
      strip.firstElementChild.textContent = "Jadwal kosong / jeda kompetisi untuk tanggal ini.";
      banner.style.display = "none";
      return;
    }

    let malamCount = 0;
    let diniCount = 0;
    scope.forEach(m => {
      if (m.wibHour >= 12 && m.wibHour <= 23) malamCount++;
      else diniCount++;
    });

    strip.firstElementChild.textContent =
      `Slot WIB: ${malamCount} laga Sore/Malam • ${diniCount} laga Dini Hari/Pagi`;

    const top = [...scope].sort((a, b) => b.leaguePriority - a.leaguePriority)[0];
    if (top) {
      banner.style.display = "flex";
      banner.innerHTML = `
        <span>★ <strong>Sorotan Hari Ini:</strong> ${escapeHtml(top.home.shortName)} vs ${escapeHtml(top.away.shortName)} (${escapeHtml(top.leagueShort)} • ${top.isLive ? "LIVE" : escapeHtml(top.kickWib)})</span>
        <span style="color:var(--accent); font-weight:700;">${escapeHtml(top.leagueName)}</span>
      `;
    } else {
      banner.style.display = "none";
    }
  }

  function renderFormBadges(formArr) {
    return formArr.map(item => `<span class="f-badge ${item.cls}">${item.code}</span>`).join("");
  }

  function renderMatches() {
    const listEl = document.getElementById("matchList");
    const filtered = getFilteredMatches();
    const notesStore = loadJson(NOTES_KEY, {});
    document.getElementById("matchCountBadge").textContent = `${filtered.length} laga`;

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Tidak ada pertandingan yang cocok dengan filter saat ini. Coba ganti tanggal, liga, atau kata kunci pencarian.</div>`;
      return;
    }

    const now = Date.now();
    listEl.innerHTML = filtered.map(m => {
      const pulseInfo = state.prevScores[m.id];
      const isPulsing = pulseInfo && pulseInfo.at > 0 && (now - pulseInfo.at < 1000 * 60 * 5);
      const isWatched = state.watchlist.has(m.id);
      const compIdx = state.compareIds.indexOf(m.id);
      const isCompared = compIdx !== -1;
      const rec = notesStore[m.id];
      const hasNote = rec && (rec.before || rec.after);

      const statusBadge = m.isLive
        ? `<span class="status-live">● ${escapeHtml(m.statusLabel || "LIVE")}</span>`
        : m.isFt
          ? `<span class="status-ft">${escapeHtml(m.statusLabel || "FT")}</span>`
          : `<span class="mc-time">${escapeHtml(m.kickWib)}</span>`;

      const lineupBadge = m.lineupConfirmed
        ? `<span class="lineup-tag">Lineup Confirmed</span>`
        : "";

      const noteBadge = hasNote
        ? `<span class="note-saved-tag">📝 Tercatat</span>`
        : "";

      const hScore = m.home.score !== null && m.home.score !== undefined ? m.home.score : "-";
      const aScore = m.away.score !== null && m.away.score !== undefined ? m.away.score : "-";

      const hLogoHtml = m.home.logo
        ? `<img class="team-logo" src="${escapeAttr(m.home.logo)}" alt="" loading="lazy" onerror="this.style.display='none'" />`
        : "";
      const aLogoHtml = m.away.logo
        ? `<img class="team-logo" src="${escapeAttr(m.away.logo)}" alt="" loading="lazy" onerror="this.style.display='none'" />`
        : "";

      return `
        <article class="match-card${isPulsing ? " goal-pulse" : ""}" data-match-id="${escapeAttr(m.id)}" style="border-left-color:${m.leagueColor};">
          <div class="mc-top">
            <span class="mc-league">
              <span class="lg-dot" style="background:${m.leagueColor}"></span>
              <span>${escapeHtml(m.leagueName)}</span>
            </span>
            <div class="mc-status-group">
              ${noteBadge}
              ${lineupBadge}
              ${statusBadge}
            </div>
          </div>

          <div class="teams-table">
            <div class="team-line">
              <div class="team-left">
                <span class="role-tag">HOME</span>
                ${hLogoHtml}
                <span class="team-name">${escapeHtml(m.home.name)}</span>
              </div>
              <div class="team-right">
                <div class="form-group" title="5 laga di liga">
                  <span class="form-caption">5 laga di liga</span>
                  ${renderFormBadges(m.home.form)}
                </div>
                <span class="score-box">${escapeHtml(String(hScore))}</span>
              </div>
            </div>

            <div class="team-line">
              <div class="team-left">
                <span class="role-tag">AWAY</span>
                ${aLogoHtml}
                <span class="team-name">${escapeHtml(m.away.name)}</span>
              </div>
              <div class="team-right">
                <div class="form-group" title="5 laga di liga">
                  <span class="form-caption">5 laga di liga</span>
                  ${renderFormBadges(m.away.form)}
                </div>
                <span class="score-box">${escapeHtml(String(aScore))}</span>
              </div>
            </div>
          </div>

          <div class="mc-extra">
            <div class="quick-note"><strong>Ringkasan Kilat BK:</strong> ${escapeHtml(m.quickNote)}</div>
            <div class="nugget-line">💡 ${escapeHtml(m.nugget)}</div>
          </div>

          <div class="mc-actions">
            <button type="button" class="mini-btn" data-action="detail" data-id="${escapeAttr(m.id)}">
              🔍 Detail &amp; Analisis
            </button>
            <button type="button" class="mini-btn${isWatched ? " active" : ""}" data-action="watch" data-id="${escapeAttr(m.id)}">
              ${isWatched ? "★ Dipantau" : "☆ Pantau Laga Ini"}
            </button>
            <button type="button" class="mini-btn${isCompared ? " active" : ""}" data-action="compare" data-id="${escapeAttr(m.id)}">
              ${isCompared ? `⚖️ Dipilih (#${compIdx + 1})` : "⚖️ Bandingkan"}
            </button>
          </div>
        </article>
      `;
    }).join("");
  }

  function renderCompareBox() {
    const box = document.getElementById("compareBox");
    const grid = document.getElementById("compareGrid");
    const btn = document.getElementById("btnCompareToggle");
    btn.textContent = `⚖️ Bandingkan (${state.compareIds.length}/2)`;

    if (state.compareIds.length === 0) {
      box.classList.remove("open");
      return;
    }

    box.classList.add("open");
    grid.innerHTML = state.compareIds.map(id => {
      const m = state.matches.find(x => x.id === id);
      if (!m) return `<div class="compare-col">Laga tidak dimuat di tanggal ini.</div>`;
      const probs = computeFormSplit(m);
      return `
        <div class="compare-col">
          <div style="font-weight:800; color:${m.leagueColor}; margin-bottom:4px;">${escapeHtml(m.leagueShort)} • ${escapeHtml(m.isLive ? "LIVE" : m.kickWib)}</div>
          <div style="font-weight:700; margin-bottom:4px;">${escapeHtml(m.home.shortName)} vs ${escapeHtml(m.away.shortName)}</div>
          <div style="font-size:10.5px; color:var(--text-muted);">H: ${renderFormBadges(m.home.form)}</div>
          <div style="font-size:10.5px; color:var(--text-muted); margin-top:3px;">A: ${renderFormBadges(m.away.form)}</div>
          <div style="margin-top:5px; font-size:10.5px; color:var(--accent); font-weight:700;">Indeks Form: H ${probs.hPct}% • D ${probs.dPct}% • A ${probs.aPct}%</div>
        </div>
      `;
    }).join("");
  }

  function openMatchModal(matchId, tabName) {
    const m = state.matches.find(x => x.id === matchId);
    if (!m) return;
    state.activeModalMatchId = matchId;
    state.activeModalTab = tabName || "reasoning";

    document.getElementById("modalTitle").textContent = `${m.home.name} vs ${m.away.name}`;
    document.getElementById("modalSub").textContent = `${m.leagueName} • ${m.isLive ? "LIVE (" + m.statusLabel + ")" : m.isFt ? "FT" : m.kickWib}`;

    document.querySelectorAll("#detailModal .tab-btn").forEach(b => {
      b.classList.toggle("active", b.getAttribute("data-tab") === state.activeModalTab);
    });

    renderModalTabBody(m);
    document.getElementById("detailModal").classList.add("open");
  }

  function renderModalTabBody(m) {
    const body = document.getElementById("modalTabContent");
    const hW = m.home.form.filter(x => x.code === "W").length;
    const hD = m.home.form.filter(x => x.code === "D").length;
    const hX = m.home.form.filter(x => x.code === "X").length;
    const aW = m.away.form.filter(x => x.code === "W").length;
    const aD = m.away.form.filter(x => x.code === "D").length;
    const aX = m.away.form.filter(x => x.code === "X").length;

    if (state.activeModalTab === "reasoning") {
      body.innerHTML = `
        <div class="detail-box">
          <h4>Penalaran Form 5 Laga di Liga</h4>
          <div class="prob-row"><span><strong>${escapeHtml(m.home.shortName)} (Home)</strong></span><span>${renderFormBadges(m.home.form)} (${hW}W/${hD}D/${hX}X)</span></div>
          <div class="prob-row"><span><strong>${escapeHtml(m.away.shortName)} (Away)</strong></span><span>${renderFormBadges(m.away.form)} (${aW}W/${aD}D/${aX}X)</span></div>
          ${m.home.record || m.away.record ? `<div class="prob-row"><span>Rekor Musim</span><span>${escapeHtml(m.home.record || "-")} vs ${escapeHtml(m.away.record || "-")}</span></div>` : ""}
          <p style="margin:8px 0 0 0; color:var(--text-muted);">${escapeHtml(m.quickNote)}</p>
        </div>
        <div class="detail-box">
          <h4>Fakta Papan Skor, Venue &amp; Jadwal</h4>
          <div>${escapeHtml(m.nugget)}</div>
          <div style="margin-top:4px; color:var(--text-muted);">Kick-off WIB: ${escapeHtml(m.kickWib)} • Status: ${escapeHtml(m.statusLabel)}</div>
          ${m.venue ? `<div style="margin-top:4px; color:var(--text-muted);">Stadion: ${escapeHtml(m.venue)}</div>` : ""}
        </div>
      `;
      return;
    }

    if (state.activeModalTab === "outcomes") {
      const likely = computeLikelyOutcomes(m);
      const split = computeFormSplit(m);
      body.innerHTML = `
        <div class="detail-box">
          <h4>Indeks Kekuatan Form 5 Laga Liga (Home / Seri / Away)</h4>
          <div style="display:flex; justify-content:space-between; font-size:11px; font-weight:700;">
            <span style="color:var(--win);">${escapeHtml(m.home.shortName)} ${split.hPct}%</span>
            <span style="color:var(--text-muted);">Imbang ${split.dPct}%</span>
            <span style="color:var(--accent);">${escapeHtml(m.away.shortName)} ${split.aPct}%</span>
          </div>
          <div class="meter-bar">
            <div class="meter-h" style="width:${split.hPct}%"></div>
            <div class="meter-d" style="width:${split.dPct}%"></div>
            <div class="meter-a" style="width:${split.aPct}%"></div>
          </div>
          <div style="font-size:10.5px; color:var(--text-muted);">Dihitung murni dari bobot hasil 5 laga terakhir di liga + faktor kandang.</div>
        </div>

        <div class="detail-box">
          <h4>Hal yang Mungkin Terjadi (Berbasis Data Nyata — Tanpa Tebakan)</h4>
          ${likely.map(item => `
            <div class="prob-row">
              <div>
                <strong>${escapeHtml(item.label)}</strong>
                <div style="font-size:10.5px; color:var(--text-muted);">Dasar data: ${escapeHtml(item.basis)}</div>
              </div>
            </div>
          `).join("")}
        </div>
      `;
      return;
    }

    const notesStore = loadJson(NOTES_KEY, {});
    const rec = notesStore[m.id] || { before: "", after: "", verdict: "PENDING" };
    const actualFt = m.isFt ? `${m.home.score ?? 0} - ${m.away.score ?? 0}` : m.isLive ? `LIVE ${m.home.score ?? 0} - ${m.away.score ?? 0}` : "Belum Mulai";

    body.innerHTML = `
      <div class="detail-box">
        <h4>Catatan Sebelum Laga (Before Match)</h4>
        <textarea class="note-area" id="beforeNoteInput" placeholder="Tulis pembacaan taktik, pola serangan, atau skenario kunci sebelum kick-off...">${escapeHtml(rec.before || "")}</textarea>
      </div>
      <div class="detail-box">
        <h4>Evaluasi Setelah Laga (After Match — Status: ${escapeHtml(actualFt)})</h4>
        <label style="font-size:11px; color:var(--text-muted);">Status Evaluasi Analisis:</label>
        <select class="select-input" id="verdictSelect">
          <option value="PENDING" ${rec.verdict === "PENDING" ? "selected" : ""}>⏳ Menunggu Hasil / Belum Dievaluasi</option>
          <option value="SESUAI" ${rec.verdict === "SESUAI" ? "selected" : ""}>✅ Sesuai Pembacaan Awal</option>
          <option value="SEBAGIAN" ${rec.verdict === "SEBAGIAN" ? "selected" : ""}>⚖️ Sesuai Sebagian (Ada Kejutan Taktik)</option>
          <option value="MELESET" ${rec.verdict === "MELESET" ? "selected" : ""}>🔄 Berbeda dari Skenario Awal</option>
        </select>
        <textarea class="note-area" id="afterNoteInput" placeholder="Catat kejadian nyata di lapangan & pembelajaran setelah FT...">${escapeHtml(rec.after || "")}</textarea>
        <div style="margin-top:8px; display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <button type="button" class="mini-btn" id="btnCopySingleEval">📋 Salin Ringkasan Laga</button>
          <button type="button" class="btn btn-primary" id="btnSaveMatchNote">Simpan Evaluasi</button>
        </div>
      </div>
    `;

    document.getElementById("btnSaveMatchNote")?.addEventListener("click", () => {
      const bVal = document.getElementById("beforeNoteInput")?.value.trim() || "";
      const aVal = document.getElementById("afterNoteInput")?.value.trim() || "";
      const vVal = document.getElementById("verdictSelect")?.value || "PENDING";
      const cur = loadJson(NOTES_KEY, {});
      cur[m.id] = {
        matchTitle: `${m.home.name} vs ${m.away.name}`,
        league: m.leagueName,
        dateKey: state.selectedDateKey,
        score: actualFt,
        before: bVal,
        after: aVal,
        verdict: vVal,
        updatedAt: Date.now()
      };
      saveJson(NOTES_KEY, cur);
      renderMatches();
      renderPortfolioDrawer();
      showToast("Evaluasi Before vs After tersimpan");
    });

    document.getElementById("btnCopySingleEval")?.addEventListener("click", () => {
      const bVal = document.getElementById("beforeNoteInput")?.value.trim() || "-";
      const aVal = document.getElementById("afterNoteInput")?.value.trim() || "-";
      const txt = `[BK Analisis] ${m.home.name} vs ${m.away.name} (${m.leagueName})\nStatus: ${actualFt}\nBefore: ${bVal}\nAfter: ${aVal}`;
      copyTextSafe(txt, "Ringkasan laga disalin");
    });
  }

  function renderPortfolioDrawer() {
    const container = document.getElementById("portfolioBody");
    const store = loadJson(NOTES_KEY, {});
    const entries = Object.entries(store)
      .map(([id, val]) => ({ id, ...val }))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    const total = entries.length;
    const sesuai = entries.filter(e => e.verdict === "SESUAI").length;
    const sebagian = entries.filter(e => e.verdict === "SEBAGIAN").length;

    if (total === 0) {
      container.innerHTML = `<div style="font-size:12px; color:var(--text-muted);">Belum ada catatan laga tersimpan. Buka <strong>🔍 Detail &amp; Analisis</strong> pada laga mana pun lalu isi tab <strong>Konteks &amp; Evaluasi</strong>.</div>`;
      return;
    }

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-val">${total}</div><div class="kpi-lbl">Laga Dicatat</div></div>
        <div class="kpi-card"><div class="kpi-val" style="color:var(--win);">${sesuai}</div><div class="kpi-lbl">Sesuai Analisis</div></div>
        <div class="kpi-card"><div class="kpi-val" style="color:var(--warn);">${sebagian}</div><div class="kpi-lbl">Sesuai Sebagian</div></div>
      </div>
      <div style="display:flex; flex-direction:column; gap:7px; max-height:230px; overflow-y:auto;">
        ${entries.slice(0, 15).map(e => `
          <div class="detail-box" style="margin:0; padding:8px 10px;">
            <div style="display:flex; justify-content:space-between; gap:6px; font-weight:700; font-size:11.5px;">
              <span>${escapeHtml(e.matchTitle || e.id)}</span>
              <span style="color:var(--accent);">${escapeHtml(e.score || "")}</span>
            </div>
            <div style="font-size:10.5px; color:var(--text-muted); margin-top:2px;">Before: ${escapeHtml(e.before || "-")}</div>
            ${e.after ? `<div style="font-size:10.5px; color:var(--win); margin-top:2px;">After: ${escapeHtml(e.after)}</div>` : ""}
          </div>
        `).join("")}
      </div>
    `;
  }

  function applyLoadedMatches(list, ts, meta) {
    const info = typeof meta === "string" ? { mode: meta } : (meta || { mode: "fallback" });
    const mode = info.mode;
    const now = Date.now();
    const updatedPrev = { ...state.prevScores };
    list.forEach(m => {
      const scoreSig = `${m.home.score ?? "-"}-${m.away.score ?? "-"}`;
      if (updatedPrev[m.id] && updatedPrev[m.id].sig !== scoreSig && (m.isLive || m.isFt)) {
        updatedPrev[m.id] = { sig: scoreSig, at: now };
      } else if (!updatedPrev[m.id]) {
        updatedPrev[m.id] = { sig: scoreSig, at: 0 };
      }
    });
    state.prevScores = updatedPrev;
    state.matches = list;
    state.lastUpdated = ts;

    const timeStr = ts
      ? new Intl.DateTimeFormat("id-ID", {
          timeZone: TZ,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }).format(new Date(ts)).replace(/\./g, ":")
      : "--:--:--";

    let tagStr = " (ESPN API Langsung)";
    if (mode === "fallback") {
      tagStr = ` (Pratinjau Lokal — ${info.reason || "jadwal ESPN kosong/terbatas"})`;
    } else if (mode === "cache") {
      tagStr = info.reason
        ? ` (Cache Lokal — update gagal: ${info.reason})`
        : ` (Cache ${info.route || "ESPN"})`;
    } else if (info.route) {
      tagStr = ` (${info.route})`;
    }
    document.getElementById("lastUpdatedText").textContent = `Last Updated: ${timeStr} WIB${tagStr}`;

    const badgeEl = document.getElementById("feedBadge");
    if (badgeEl) {
      if (mode === "live" || mode === "cache") {
        badgeEl.textContent = mode === "live" ? `Sumber: ${info.route || "ESPN API"}` : "Sumber: Cache Lokal";
        badgeEl.className = "source-pill source-live";
      } else {
        badgeEl.textContent = `Sumber: Pratinjau Lokal (${info.reason || "0_EVENTS"})`;
        badgeEl.className = "source-pill source-preview";
      }
    }

    renderDensityAndHighlight();
    renderMatches();
    renderCompareBox();
  }

  window.BK_UI = {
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
  };
})();
