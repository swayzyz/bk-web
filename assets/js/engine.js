(function () {
  "use strict";

  const { TZ } = window.BK_CONFIG;

  function getWibDateKey(dateObj) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(dateObj);
    const y = parts.find(p => p.type === "year").value;
    const m = parts.find(p => p.type === "month").value;
    const d = parts.find(p => p.type === "day").value;
    return `${y}-${m}-${d}`;
  }

  function shiftDateKey(baseKey, deltaDays) {
    const [y, m, d] = baseKey.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
    return getWibDateKey(dt);
  }

  function formatIndoDate(dateKey) {
    const [y, m, d] = dateKey.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: TZ,
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(dt);
  }

  function formatKickoffWib(isoStr) {
    if (!isoStr) return "--:-- WIB";
    const dt = new Date(isoStr);
    if (isNaN(dt.getTime())) return "--:-- WIB";
    const hm = new Intl.DateTimeFormat("id-ID", {
      timeZone: TZ,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(dt).replace(".", ":");
    return `${hm} WIB`;
  }

  function getWibHour(isoStr) {
    const dt = new Date(isoStr);
    if (isNaN(dt.getTime())) return 0;
    const hStr = new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ,
      hour: "2-digit",
      hour12: false
    }).format(dt);
    return parseInt(hStr, 10) || 0;
  }

  function extractLeagueForm(competitor) {
    const rawForm = competitor?.form;
    let letters = [];
    if (typeof rawForm === "string" && rawForm.trim().length > 0) {
      letters = rawForm.trim().toUpperCase().split("").slice(-5);
    } else {
      letters = ["D", "D", "D", "D", "D"];
    }
    return letters.map(ch => {
      if (ch === "W") return { code: "W", cls: "f-w" };
      if (ch === "L" || ch === "X") return { code: "X", cls: "f-x" };
      return { code: "D", cls: "f-d" };
    });
  }

  function buildQuickNote(home, away, league, statusInfo) {
    const hW = home.form.filter(x => x.code === "W").length;
    const aW = away.form.filter(x => x.code === "W").length;
    const hX = home.form.filter(x => x.code === "X").length;
    const aX = away.form.filter(x => x.code === "X").length;

    if (statusInfo.isFt) {
      return `Hasil akhir ${home.name} ${home.score ?? 0}-${away.score ?? 0} ${away.name} di ${league.short}.`;
    }
    if (statusInfo.isLive) {
      return `Sedang berlangsung (${statusInfo.label}): skor sementara ${home.score ?? 0}-${away.score ?? 0}.`;
    }
    if (hW >= 3 && aX >= 2) {
      return `Kandang membawa momentum ${hW}W dari 5 laga liga; tamu perlu meredam tekanan awal.`;
    }
    if (aW >= 3 && hX >= 2) {
      return `Tamu tampil tajam (${aW}W/5 laga liga) dan berpotensi menguji pertahanan tuan rumah.`;
    }
    return `Pertarungan ${league.name}: Kandang (${hW}W/${hX}X) vs Tandang (${aW}W/${aX}X) di 5 laga liga.`;
  }

  function buildDataNugget(home, away) {
    const hScore = Number(home.score ?? 0);
    const aScore = Number(away.score ?? 0);
    if (home.score !== null && away.score !== null && (hScore + aScore > 0)) {
      return `Data Laga: Total ${hScore + aScore} gol tercipta pada papan skor pertandingan ini.`;
    }
    const hW = home.form.filter(x => x.code === "W").length;
    const aW = away.form.filter(x => x.code === "W").length;
    return `Data 5 Laga Liga: ${home.shortName} mencatat ${hW} menang, ${away.shortName} mencatat ${aW} menang.`;
  }

  function computeFormSplit(m) {
    const hW = m.home.form.filter(x => x.code === "W").length;
    const hD = m.home.form.filter(x => x.code === "D").length;
    const aW = m.away.form.filter(x => x.code === "W").length;
    const aD = m.away.form.filter(x => x.code === "D").length;

    const rawH = Math.max(1, hW * 3 + hD * 1 + 1.5);
    const rawA = Math.max(1, aW * 3 + aD * 1 + 1.0);
    const rawD = Math.max(1.2, (hD + aD) * 1.4 + 2.0);
    const sum = rawH + rawA + rawD;

    const hPct = Math.round((rawH / sum) * 100);
    const dPct = Math.round((rawD / sum) * 100);
    const aPct = Math.max(5, 100 - hPct - dPct);
    return { hPct, dPct, aPct, hW, hD, aW, aD };
  }

  function computeLikelyOutcomes(m) {
    const { hPct, dPct, aPct, hW, hD, aW, aD } = computeFormSplit(m);
    const hX = m.home.form.filter(x => x.code === "X").length;
    const aX = m.away.form.filter(x => x.code === "X").length;
    const diff = (hW * 3 + hD) - (aW * 3 + aD);

    const items = [];
    if (diff >= 3) {
      items.push({
        label: `Momentum Kandang Lebih Kuat (${m.home.shortName})`,
        basis: `Form 5 laga liga: ${hW}W-${hD}D-${hX}X vs ${aW}W-${aD}D-${aX}X (Indeks: ${hPct}% / ${dPct}% / ${aPct}%)`
      });
    } else if (diff <= -3) {
      items.push({
        label: `Momentum Tandang Lebih Tajam (${m.away.shortName})`,
        basis: `Form 5 laga liga: ${aW}W-${aD}D-${aX}X vs ${hW}W-${hD}D-${hX}X (Indeks: ${hPct}% / ${dPct}% / ${aPct}%)`
      });
    } else {
      items.push({
        label: "Pertarungan Relatif Berimbang di 5 Laga Liga",
        basis: `Selisih poin form 5 laga hanya ${Math.abs(diff)} poin (Indeks: ${hPct}% / ${dPct}% / ${aPct}%)`
      });
    }

    if (hW + aW >= 5) {
      items.push({
        label: "Intensitas Serangan Tinggi (Kedua Tim Produktif Menang)",
        basis: `Gabungan kemenangan 5 laga terakhir: ${hW + aW} dari 10 laga`
      });
    } else if (hD + aD >= 4) {
      items.push({
        label: "Potensi Laga Ketat / Hasil Imbang Terbuka",
        basis: `Gabungan hasil seri 5 laga terakhir: ${hD + aD} dari 10 laga`
      });
    } else {
      items.push({
        label: "Pola Naik-Turun Konsistensi (Menang/Kalah)",
        basis: `Gabungan kekalahan 5 laga terakhir: ${hX + aX} dari 10 laga`
      });
    }

    if (
      m.leagueGroup === "cup" ||
      m.leagueId.startsWith("uefa") ||
      m.leagueId.includes("cup") ||
      m.leagueId.includes("copa") ||
      m.leagueId.includes("pokal")
    ) {
      items.push({
        label: "Dinamika Sistem Gugur / Kompetisi Besar",
        basis: `Kompetisi ${m.leagueName} menuntut disiplin transisi dibanding ritme liga reguler`
      });
    }

    return items;
  }

  window.BK_ENGINE = {
    getWibDateKey,
    shiftDateKey,
    formatIndoDate,
    formatKickoffWib,
    getWibHour,
    extractLeagueForm,
    buildQuickNote,
    buildDataNugget,
    computeFormSplit,
    computeLikelyOutcomes
  };
})();
