(function () {
  "use strict";

  const {
    CACHE_KEY,
    CACHE_TTL_MS,
    FETCH_TIMEOUT_MS,
    FETCH_RETRIES,
    CUSTOM_PROXY_URL,
    PROXY_TEMPLATES,
    LEAGUES
  } = window.BK_CONFIG;
  const { loadJson, saveJson } = window.BK_STORAGE;
  const {
    getWibDateKey,
    shiftDateKey,
    formatKickoffWib,
    getWibHour,
    extractLeagueForm,
    buildQuickNote,
    buildDataNugget
  } = window.BK_ENGINE;

  function parseMatchStatus(ev, comp) {
    const st = comp?.status?.type || ev?.status?.type || {};
    const name = (st.name || "").toUpperCase();
    const stateCode = (st.state || "").toLowerCase();
    const shortDetail = st.shortDetail || st.detail || "";

    if (name.includes("POSTP") || name.includes("CANC") || name.includes("SUSP")) {
      return { bucket: "OTHER", label: shortDetail || "Tertunda", isLive: false, isFt: false };
    }
    if (
      stateCode === "in" ||
      name.includes("IN_PROGRESS") ||
      name.includes("HALFTIME") ||
      shortDetail.includes("HT") ||
      shortDetail.includes("'")
    ) {
      return { bucket: "LIVE", label: shortDetail || "LIVE", isLive: true, isFt: false };
    }
    if (
      stateCode === "post" ||
      name.includes("FINAL") ||
      name.includes("FULL_TIME") ||
      shortDetail.includes("FT") ||
      shortDetail.includes("AET") ||
      shortDetail.includes("PEN")
    ) {
      return { bucket: "FT", label: shortDetail || "FT", isLive: false, isFt: true };
    }
    return { bucket: "PRE", label: formatKickoffWib(ev.date || comp?.date), isLive: false, isFt: false };
  }

  function buildFallbackMatches(dateKey) {
    const sampleLeagues = [LEAGUES[0], LEAGUES[1], LEAGUES[2], LEAGUES[6], LEAGUES[5], LEAGUES[3]];
    const pairs = [
      { h: "Arsenal", hs: "ARS", a: "Liverpool", as: "LIV", hf: ["W","W","D","W","X"], af: ["W","W","W","D","W"], time: "22:00 WIB", hour: 22, live: false, ft: false, label: "22:00 WIB", hScore: null, aScore: null, venue: "Emirates Stadium" },
      { h: "Real Madrid", hs: "RMA", a: "Barcelona", as: "BAR", hf: ["W","D","W","W","W"], af: ["W","W","X","W","D"], time: "03:00 WIB", hour: 3, live: false, ft: false, label: "03:00 WIB", hScore: null, aScore: null, venue: "Santiago Bernabéu" },
      { h: "Inter Milan", hs: "INT", a: "AC Milan", as: "MIL", hf: ["W","W","W","D","W"], af: ["D","W","X","W","W"], time: "02:45 WIB", hour: 2, live: false, ft: false, label: "02:45 WIB", hScore: null, aScore: null, venue: "San Siro" },
      { h: "Manchester City", hs: "MCI", a: "Bayern Munich", as: "BAY", hf: ["W","X","W","W","D"], af: ["W","W","W","W","X"], time: "03:00 WIB", hour: 3, live: true, ft: false, label: "64'", hScore: 2, aScore: 1, venue: "Etihad Stadium" },
      { h: "Persib Bandung", hs: "PSB", a: "Persija Jakarta", as: "PSJ", hf: ["W","D","W","W","D"], af: ["X","W","D","W","X"], time: "19:00 WIB", hour: 19, live: false, ft: true, label: "FT", hScore: 2, aScore: 1, venue: "Gelora Bandung Lautan Api" },
      { h: "Borussia Dortmund", hs: "BVB", a: "RB Leipzig", as: "RBL", hf: ["X","W","W","D","X"], af: ["W","D","W","X","W"], time: "02:30 WIB", hour: 2, live: false, ft: false, label: "02:30 WIB", hScore: null, aScore: null, venue: "Signal Iduna Park" }
    ];

    return pairs.map((p, idx) => {
      const lg = sampleLeagues[idx % sampleLeagues.length];
      const hForm = p.hf.map(c => ({ code: c, cls: c === "W" ? "f-w" : c === "X" ? "f-x" : "f-d" }));
      const aForm = p.af.map(c => ({ code: c, cls: c === "W" ? "f-w" : c === "X" ? "f-x" : "f-d" }));
      const homeData = { id: `fb_h_${idx}`, name: p.h, shortName: p.hs, logo: "", score: p.hScore, form: hForm, record: "" };
      const awayData = { id: `fb_a_${idx}`, name: p.a, shortName: p.as, logo: "", score: p.aScore, form: aForm, record: "" };
      const statusInfo = { isLive: p.live, isFt: p.ft, label: p.label, bucket: p.live ? "LIVE" : p.ft ? "FT" : "PRE" };
      return {
        id: `fb_${dateKey}_${lg.id}_${idx}`,
        leagueId: lg.id,
        leagueName: lg.name,
        leagueShort: lg.short,
        leagueGroup: lg.group,
        leagueColor: lg.color,
        leaguePriority: lg.priority,
        kickIso: `${dateKey}T15:00:00Z`,
        kickWib: p.time,
        wibHour: p.hour,
        venue: p.venue,
        statusBucket: statusInfo.bucket,
        statusLabel: statusInfo.label,
        isLive: statusInfo.isLive,
        isFt: statusInfo.isFt,
        lineupConfirmed: p.live,
        isFallback: true,
        home: homeData,
        away: awayData,
        quickNote: buildQuickNote(homeData, awayData, lg, statusInfo),
        nugget: buildDataNugget(homeData, awayData)
      };
    });
  }

  function buildCandidateUrls(directUrl) {
    const encoded = encodeURIComponent(directUrl);
    const list = [directUrl];
    if (CUSTOM_PROXY_URL && CUSTOM_PROXY_URL.trim().length > 0) {
      const base = CUSTOM_PROXY_URL.trim();
      list.push(base.includes("{ENCODED_URL}") ? base.replace("{ENCODED_URL}", encoded) : `${base}${encoded}`);
    }
    if (Array.isArray(PROXY_TEMPLATES)) {
      PROXY_TEMPLATES.forEach(tpl => {
        list.push(tpl.replace("{ENCODED_URL}", encoded));
      });
    }
    return list;
  }

  async function fetchSingleUrlWithRetry(url, retries) {
    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        return await res.json();
      } catch (err) {
        clearTimeout(timer);
        lastErr = err && err.name === "AbortError" ? new Error("TIMEOUT") : (err || new Error("NETWORK_ERR"));
      }
    }
    throw lastErr;
  }

  async function fetchJsonMultiRoute(directUrl, retries) {
    const urls = buildCandidateUrls(directUrl);
    let lastReason = "NETWORK/CORS";
    for (let i = 0; i < urls.length; i++) {
      try {
        const json = await fetchSingleUrlWithRetry(urls[i], retries);
        const routeTag = i === 0 ? "ESPN API Langsung" : i === 1 && CUSTOM_PROXY_URL ? "Worker Pribadi" : `Proxy Cadangan #${i}`;
        return { data: json, route: routeTag, reason: null };
      } catch (err) {
        lastReason = err && err.message ? err.message : "NETWORK/CORS";
      }
    }
    return { data: null, route: null, reason: lastReason };
  }

  function mapEventsToMatches(events, league) {
    return events.map(ev => {
      const comp = Array.isArray(ev.competitions) && ev.competitions[0] ? ev.competitions[0] : {};
      const competitors = Array.isArray(comp.competitors) ? comp.competitors : [];
      const homeComp = competitors.find(c => c.homeAway === "home") || competitors[0] || {};
      const awayComp = competitors.find(c => c.homeAway === "away") || competitors[1] || {};

      const homeTeamObj = homeComp.team || {};
      const awayTeamObj = awayComp.team || {};

      const homeName = homeTeamObj.displayName || homeTeamObj.shortDisplayName || "Tim Kandang";
      const awayName = awayTeamObj.displayName || awayTeamObj.shortDisplayName || "Tim Tandang";
      const homeShort = homeTeamObj.abbreviation || homeTeamObj.shortDisplayName || homeName.slice(0, 3).toUpperCase();
      const awayShort = awayTeamObj.abbreviation || awayTeamObj.shortDisplayName || awayName.slice(0, 3).toUpperCase();

      const homeLogo = homeTeamObj.logo || (Array.isArray(homeTeamObj.logos) && homeTeamObj.logos[0]?.href) || "";
      const awayLogo = awayTeamObj.logo || (Array.isArray(awayTeamObj.logos) && awayTeamObj.logos[0]?.href) || "";

      const statusInfo = parseMatchStatus(ev, comp);
      const showScore = statusInfo.isLive || statusInfo.isFt || (homeComp.score !== undefined && homeComp.score !== "" && statusInfo.bucket !== "PRE");

      const homeRecord = Array.isArray(homeComp.records) && homeComp.records[0]?.summary ? homeComp.records[0].summary : "";
      const awayRecord = Array.isArray(awayComp.records) && awayComp.records[0]?.summary ? awayComp.records[0].summary : "";

      const homeData = {
        id: homeTeamObj.id || homeName,
        name: homeName,
        shortName: homeShort,
        logo: homeLogo,
        score: showScore ? homeComp.score : null,
        form: extractLeagueForm(homeComp),
        record: homeRecord
      };

      const awayData = {
        id: awayTeamObj.id || awayName,
        name: awayName,
        shortName: awayShort,
        logo: awayLogo,
        score: showScore ? awayComp.score : null,
        form: extractLeagueForm(awayComp),
        record: awayRecord
      };

      const kickIso = ev.date || comp.date || "";
      const lineupConfirmed = Array.isArray(comp.rosters) && comp.rosters.length > 0;
      const venueName = comp?.venue?.fullName || "";

      return {
        id: String(ev.id || `${league.id}_${homeName}_${awayName}_${kickIso}`),
        leagueId: league.id,
        leagueName: league.name,
        leagueShort: league.short,
        leagueGroup: league.group,
        leagueColor: league.color,
        leaguePriority: league.priority,
        kickIso,
        kickWib: formatKickoffWib(kickIso),
        wibHour: getWibHour(kickIso),
        venue: venueName,
        statusBucket: statusInfo.bucket,
        statusLabel: statusInfo.label,
        isLive: statusInfo.isLive,
        isFt: statusInfo.isFt,
        lineupConfirmed,
        home: homeData,
        away: awayData,
        quickNote: buildQuickNote(homeData, awayData, league, statusInfo),
        nugget: buildDataNugget(homeData, awayData)
      };
    });
  }

  async function fetchLeagueScoreboard(league, dateKey) {
    const prevDate = shiftDateKey(dateKey, -1).replace(/-/g, "");
    const nextDate = shiftDateKey(dateKey, 1).replace(/-/g, "");
    const directUrl = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.id}/scoreboard?dates=${prevDate}-${nextDate}`;

    const res = await fetchJsonMultiRoute(directUrl, FETCH_RETRIES);
    if (!res.data) {
      return { matches: [], route: null, reason: res.reason || "NETWORK/CORS" };
    }
    const events = Array.isArray(res.data?.events) ? res.data.events : [];
    if (events.length === 0) {
      return { matches: [], route: res.route, reason: "0_EVENTS" };
    }
    return { matches: mapEventsToMatches(events, league), route: res.route, reason: null };
  }

  function cleanExpiredCache() {
    const store = loadJson(CACHE_KEY, {});
    const now = Date.now();
    let changed = false;
    Object.keys(store).forEach(k => {
      if (!store[k] || !store[k].ts || (now - store[k].ts > CACHE_TTL_MS * 4)) {
        delete store[k];
        changed = true;
      }
    });
    if (changed) saveJson(CACHE_KEY, store);
  }

  async function loadMatchesForDate(dateKey, forceRefresh, onLoaded) {
    cleanExpiredCache();
    const store = loadJson(CACHE_KEY, {});
    const cached = store[dateKey];
    const now = Date.now();

    if (!forceRefresh && cached && Array.isArray(cached.matches) && (now - cached.ts < CACHE_TTL_MS)) {
      onLoaded(cached.matches, cached.ts, { mode: "cache", route: cached.route || "Cache Lokal" });
      return;
    }

    const statusEl = document.getElementById("lastUpdatedText");
    if (statusEl) statusEl.textContent = "Last Updated: Menyinkronkan data...";

    const results = await Promise.all(LEAGUES.map(lg => fetchLeagueScoreboard(lg, dateKey)));
    const flat = results.flatMap(r => r.matches);
    const activeRoutes = [...new Set(results.map(r => r.route).filter(Boolean))];
    const errorReasons = [...new Set(results.map(r => r.reason).filter(Boolean))];
    const primaryReason = errorReasons.length > 0 ? errorReasons[0] : "0_EVENTS";

    const seen = new Set();
    const deduped = [];
    for (const m of flat) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        deduped.push(m);
      }
    }

    deduped.sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      const ta = new Date(a.kickIso).getTime() || 0;
      const tb = new Date(b.kickIso).getTime() || 0;
      return ta - tb;
    });

    const exactWib = deduped.filter(m => {
      if (!m.kickIso) return true;
      return getWibDateKey(new Date(m.kickIso)) === dateKey;
    });
    const finalList = exactWib.length > 0 ? exactWib : deduped;

    const routeLabel = activeRoutes.length > 0 ? activeRoutes.join(", ") : "ESPN API";

    if (finalList.length > 0) {
      store[dateKey] = { ts: now, matches: finalList, route: routeLabel };
      saveJson(CACHE_KEY, store);
      onLoaded(finalList, now, { mode: "live", route: routeLabel });
    } else if (cached && Array.isArray(cached.matches) && cached.matches.length > 0) {
      onLoaded(cached.matches, cached.ts, { mode: "cache", route: cached.route || "Cache Lokal", reason: primaryReason });
    } else {
      const fb = buildFallbackMatches(dateKey);
      onLoaded(fb, now, { mode: "fallback", reason: primaryReason });
    }
  }

  window.BK_FETCHER = {
    loadMatchesForDate
  };
})();
