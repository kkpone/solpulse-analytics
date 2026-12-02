/**
 * SolPulse Web Client
 * Works both against the local Node server (/api/pulse) and statically on GitHub Pages
 * using direct CORS-enabled CoinGecko Onchain API + Solana Mainnet RPC calls.
 */

const SHORT_SECTOR = {
  "rwa-stocks": "xStocks",
  "defi-infra": "DeFi",
  "depin-ai": "DePIN",
  "memecoins": "Memecoins"
};
const SECTORS = [
  {
    id: "rwa-stocks", name: "Tokenized Equities (xStocks)", color: "#0284c7",
    tokens: [
      { symbol: "NVDAx", name: "NVIDIA xStock", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh" },
      { symbol: "TSLAx", name: "Tesla xStock", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB" },
      { symbol: "SPYx", name: "SP500 xStock", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W" },
      { symbol: "MSTRx", name: "Strategy xStock", mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ" }
    ]
  },
  {
    id: "defi-infra", name: "Solana DeFi & Oracles", color: "#15803d",
    tokens: [
      { symbol: "JUP", name: "Jupiter", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
      { symbol: "RAY", name: "Raydium", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R" },
      { symbol: "PYTH", name: "Pyth Network", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3" },
      { symbol: "JTO", name: "Jito", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL" }
    ]
  },
  {
    id: "depin-ai", name: "DePIN & Compute", color: "#7e22ce",
    tokens: [
      { symbol: "RENDER", name: "Render", mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof" },
      { symbol: "HNT", name: "Helium", mint: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux" }
    ]
  },
  {
    id: "memecoins", name: "Solana Memecoins", color: "#ea580c",
    tokens: [
      { symbol: "BONK", name: "Bonk", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
      { symbol: "WIF", name: "dogwifhat", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
      { symbol: "FARTCOIN", name: "Fartcoin", mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump" }
    ]
  }
];

const TRACKED = SECTORS.flatMap((s) => s.tokens.map((t) => ({ ...t, sectorId: s.id, sectorName: s.name, sectorColor: s.color })));

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

let snapshot = null;
let selectedSector = "all";

async function loadPulse() {
  try {
    const r = await fetch("./api/pulse", { cache: "no-store" });
    if (r.ok) {
      const j = await r.json();
      if (j?.rotation) return j;
    }
  } catch {}
  return buildBrowserDirectPulse();
}

async function buildBrowserDirectPulse() {
  const trace = [];
  const cg = async (url) => {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    trace.push({ provider: "CoinGecko Onchain", endpoint: url, status: res.status, fetchedAt: new Date().toISOString() });
    if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
    return res.json();
  };
  const solRpc = async () => {
    const url = "https://api.mainnet-beta.solana.com";
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getRecentPerformanceSamples", params: [4] })
    });
    trace.push({ provider: "Solana Mainnet RPC", endpoint: `${url} (getRecentPerformanceSamples)`, status: res.status, fetchedAt: new Date().toISOString() });
    const j = await res.json();
    const s = j?.result?.[0];
    return s ? { slot: s.slot, nonVoteTps: Math.round((s.numNonVoteTransactions || 0) / Math.max(1, s.samplePeriodSecs || 60)) } : { slot: null, nonVoteTps: null };
  };

  const mints = [...TRACKED.map((t) => t.mint), "So11111111111111111111111111111111111111112"];
  const multi = await cg(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/${mints.join(",")}?include=top_pools`);
  const trending = await cg("https://api.geckoterminal.com/api/v2/networks/solana/trending_pools?page=1&include=dex");
  const newly = await cg("https://api.geckoterminal.com/api/v2/networks/solana/new_pools?page=1&include=dex");
  const solPulse = await solRpc().catch(() => ({ slot: null, nonVoteTps: null }));

  const incPool = new Map((multi?.included || []).filter((x) => x.type === "pool").map((x) => [x.id, x]));
  const byMint = new Map();
  for (const t of multi?.data || []) {
    const a = t?.attributes || {};
    const topP = incPool.get(t?.relationships?.top_pools?.data?.[0]?.id);
    byMint.set(a.address, {
      priceUsd: num(a.price_usd), reserveUsd: num(a.total_reserve_in_usd), volume24hUsd: num(a.volume_usd?.h24),
      marketCapUsd: num(a.market_cap_usd), fdvUsd: num(a.fdv_usd),
      priceChange24hPct: num(topP?.attributes?.price_change_percentage?.h24),
      topPoolAddress: topP?.attributes?.address || null, topPoolName: topP?.attributes?.name || null
    });
  }
  const solRow = byMint.get("So11111111111111111111111111111111111111112") || {};
  const tokens = TRACKED.map((m) => {
    const l = byMint.get(m.mint) || {};
    const vol = l.volume24hUsd || 0, res = l.reserveUsd || 0;
    return { ...m, ...l, volume24hUsd: vol, reserveUsd: res, volToReserve: res > 0 ? round2(vol / res) : 0 };
  });

  const bySec = new Map(SECTORS.map((s) => [s.id, { ...s, totalVolume24hUsd: 0, totalReserveUsd: 0, tokens: [] }]));
  for (const t of tokens) {
    const b = bySec.get(t.sectorId);
    b.totalVolume24hUsd += t.volume24hUsd;
    b.totalReserveUsd += t.reserveUsd;
    b.tokens.push(t);
  }
  const sectors = [...bySec.values()];
  const grandVol = sectors.reduce((s, x) => s + x.totalVolume24hUsd, 0);
  const grandRes = sectors.reduce((s, x) => s + x.totalReserveUsd, 0);
  for (const s of sectors) {
    s.volumeSharePct = grandVol ? round2((s.totalVolume24hUsd / grandVol) * 100) : 0;
    s.reserveSharePct = grandRes ? round2((s.totalReserveUsd / grandRes) * 100) : 0;
    s.capitalEfficiency = s.totalReserveUsd ? round2(s.totalVolume24hUsd / s.totalReserveUsd) : 0;
    s.tokens.sort((a, b) => b.volume24hUsd - a.volume24hUsd);
  }
  sectors.sort((a, b) => b.totalVolume24hUsd - a.totalVolume24hUsd);

  const normFeed = (j) => {
    const dexMap = new Map((j?.included || []).filter((x) => x.type === "dex").map((x) => [x.id, x.attributes?.name]));
    return (j?.data || []).map((p) => {
      const a = p?.attributes || {};
      const dexId = p?.relationships?.dex?.data?.id;
      return {
        poolAddress: a.address, name: a.name, dex: dexMap.get(dexId) || dexId || "Solana DEX",
        ageHours: a.pool_created_at ? round2((Date.now() - Date.parse(a.pool_created_at)) / 36e5) : null,
        priceUsd: num(a.base_token_price_usd), reserveUsd: num(a.reserve_in_usd), volume24hUsd: num(a.volume_usd?.h24),
        priceChange24hPct: num(a.price_change_percentage?.h24)
      };
    });
  };
  const calcSurv = (list) => {
    const m = new Map();
    let s10 = 0, s50 = 0, s250 = 0;
    for (const p of list) {
      const r = p.reserveUsd || 0, v = p.volume24hUsd || 0;
      if (r >= 10000) s10++; if (r >= 50000) s50++; if (r >= 250000) s250++;
      if (!m.has(p.dex)) m.set(p.dex, { dex: p.dex, pools: 0, totalReserveUsd: 0, totalVolume24hUsd: 0, over50k: 0 });
      const d = m.get(p.dex); d.pools++; d.totalReserveUsd += r; d.totalVolume24hUsd += v; if (r >= 50000) d.over50k++;
    }
    const tot = list.length || 1;
    return {
      totalPoolsAnalyzed: list.length,
      survivalRates: { over10kPct: round2((s10 / tot) * 100), over50kPct: round2((s50 / tot) * 100), over250kPct: round2((s250 / tot) * 100) },
      dexBreakdown: [...m.values()].map((d) => ({ ...d, survival50kPct: round2((d.over50k / d.pools) * 100), volToLiqRatio: d.totalReserveUsd ? round2(d.totalVolume24hUsd / d.totalReserveUsd) : 0 })).sort((a, b) => b.totalVolume24hUsd - a.totalVolume24hUsd)
    };
  };

  const trendingPools = normFeed(trending);
  const newPools = normFeed(newly);
  const trendingSurv = calcSurv(trendingPools);
  const newSurv = calcSurv(newPools);
  const rwa = sectors.find((s) => s.id === "rwa-stocks");
  const topSec = sectors[0];
  const topP = trendingPools[0];

  const insights = [
    { tag: "SECTOR FLOW LEADER", headline: `${topSec.name} captures ${topSec.volumeSharePct}% of tracked Solana sector volume (${fmtUsd(topSec.totalVolume24hUsd)})`, detail: `Capital efficiency sits at ${topSec.capitalEfficiency}x 24h volume-to-reserve.` },
    { tag: "TOKENIZED EQUITIES (RWA)", headline: `Solana xStocks moved ${fmtUsd(rwa.totalVolume24hUsd)} in 24h led by ${rwa.tokens[0]?.symbol}`, detail: `Onchain equity reserve sits at ${fmtUsd(rwa.totalReserveUsd)} (${rwa.capitalEfficiency}x daily turnover).` },
    { tag: "NEW-POOL SURVIVAL REALITY", headline: `Only ${newSurv.survivalRates.over50kPct}% of brand-new Solana pools hold >$50K vs ${trendingSurv.survivalRates.over50kPct}% of trending`, detail: `Across ${newPools.length} fresh launches, ${newSurv.survivalRates.over10kPct}% clear $10K liquidity.` },
    { tag: "SOLANA THROUGHPUT", headline: `Solana mainnet at ~${(solPulse.nonVoteTps || 0).toLocaleString()} non-vote TPS · ${topP?.name || "DEX"} leads flow`, detail: `${topP?.name || ""} printed ${fmtUsd(topP?.volume24hUsd)} on ${topP?.dex || "Solana DEX"} while SOL trades at ${fmtPrice(solRow.priceUsd)}.` }
  ];

  const dateStr = new Date().toISOString().slice(0, 10);
  const threadDraft = [
    `1/ Solana Long-Tail Pulse (${dateStr}) — live onchain numbers from @coingecko_api + Solana Mainnet RPC:\n\n• SOL: ${fmtPrice(solRow.priceUsd)} (${fmtPct(solRow.priceChange24hPct)} 24h)\n• Mainnet throughput: ~${(solPulse.nonVoteTps || 0).toLocaleString()} non-vote TPS\n• Tracked sector 24h DEX volume: ${fmtUsd(grandVol)}`,
    `2/ Sector Rotation Breakdown (24h DEX Volume Share):\n\n${sectors.map((s) => `• ${s.name}: ${s.volumeSharePct}% (${fmtUsd(s.totalVolume24hUsd)}, ${s.capitalEfficiency}x vol/reserve)`).join("\n")}`,
    `3/ Tokenized Stocks on Solana (xStocks) 24h Onchain Activity:\n\n${rwa.tokens.map((t) => `• ${t.symbol}: ${fmtPrice(t.priceUsd)} | 24h Vol ${fmtUsd(t.volume24hUsd)} | Reserve ${fmtUsd(t.reserveUsd)}`).join("\n")}`,
    `4/ Top 3 Trending Solana Pools & New-Pool Survival Reality:\n\n${trendingPools.slice(0, 3).map((p, i) => `${i + 1}. ${p.name} (${p.dex}) — ${fmtUsd(p.volume24hUsd)} vol, ${fmtUsd(p.reserveUsd)} liq`).join("\n")}\n\nOnly ${newSurv.survivalRates.over50kPct}% of freshly launched pools currently hold >$50K liquidity.\n\nData powered by CoinGecko API (coingecko.com/en/api).`
  ];

  return {
    generatedAt: new Date().toISOString(),
    network: { solPriceUsd: solRow.priceUsd, solChange24hPct: solRow.priceChange24hPct, ...solPulse },
    rotation: { grandVolume24hUsd: grandVol, grandReserveUsd: grandRes, sectors },
    tokens,
    survival: { trending: trendingSurv, newPools: newSurv },
    trendingPools: trendingPools.slice(0, 12),
    newPools: newPools.slice(0, 12),
    insights,
    threadDraft,
    citations: trace
  };
}

function renderAll(d) {
  // Ticker
  $("#tSol").innerHTML = `${fmtPrice(d.network.solPriceUsd)} <span class="${(d.network.solChange24hPct || 0) >= 0 ? "pos" : "neg"}">${fmtPct(d.network.solChange24hPct)}</span>`;
  $("#tTps").textContent = d.network.nonVoteTps ? `${d.network.nonVoteTps.toLocaleString()} TPS` : "Live";
  $("#tSlot").textContent = d.network.slot ? d.network.slot.toLocaleString() : "Mainnet";
  $("#tVol").textContent = fmtUsd(d.rotation.grandVolume24hUsd);
  $("#tSurv").textContent = `${d.survival.newPools.survivalRates.over50kPct}% (vs ${d.survival.trending.survivalRates.over50kPct}% trending)`;

  // Dynamic editorial lead
  const topSec = d.rotation.sectors[0];
  if (topSec) {
    $("#leadHeadline").textContent = `${topSec.name} commands ${topSec.volumeSharePct}% of tracked Solana DEX volume (${fmtUsd(topSec.totalVolume24hUsd)}) as new-pool survival sits at ${d.survival.newPools.survivalRates.over50kPct}%.`;
  }

  // Insights
  $("#insightsGrid").innerHTML = d.insights.map((ins) => `
    <article class="insight-card">
      <div class="insight-tag">${esc(ins.tag)}</div>
      <div class="insight-head">${esc(ins.headline)}</div>
      <div class="insight-body">${esc(ins.detail)}</div>
    </article>
  `).join("");

  // Sector bars
  $("#sectorBars").innerHTML = d.rotation.sectors.map((s) => `
    <div class="bar-row">
      <div class="bar-meta">
        <span>${esc(s.name)}</span>
        <span class="mono">${s.volumeSharePct}% · ${fmtUsd(s.totalVolume24hUsd)}</span>
      </div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, s.volumeSharePct)}%;background:${s.color}"></div></div>
      <div class="muted" style="font-size:11.5px">Onchain Reserve: ${fmtUsd(s.totalReserveUsd)} (${s.reserveSharePct}% share) · Turnover: <strong>${s.capitalEfficiency}x</strong></div>
    </div>
  `).join("");

  // Capital efficiency SVG bar chart
  const maxEff = Math.max(0.5, ...d.rotation.sectors.map((s) => s.capitalEfficiency));
  $("#efficiencyChart").innerHTML = `
    <svg viewBox="0 0 520 220" style="width:100%;height:auto;display:block">
      ${d.rotation.sectors.map((s, i) => {
        const y = 18 + i * 50;
        const bw = Math.max(12, (s.capitalEfficiency / maxEff) * 290);
        return `
          <text x="0" y="${y + 14}" font-size="12" font-weight="700" fill="#14181f" font-family="Plus Jakarta Sans, sans-serif">${esc(SHORT_SECTOR[s.id] || s.name)}</text>
          <rect x="135" y="${y}" width="${bw}" height="22" rx="6" fill="${s.color}" />
          <text x="${145 + bw}" y="${y + 15}" font-size="12" font-weight="700" fill="#14181f" font-family="JetBrains Mono, monospace">${s.capitalEfficiency}x</text>
        `;
      }).join("")}
    </svg>
  `;

  renderTokensTable();

  // Survival KPIs & Tables
  const np = d.survival.newPools.survivalRates;
  const tr = d.survival.trending.survivalRates;
  $("#survivalKpis").innerHTML = `
    <div class="kpi-card"><div class="kpi-label">Fresh Pools Analyzed</div><div class="kpi-val">${d.survival.newPools.totalPoolsAnalyzed}</div><div class="kpi-sub">Latest Solana DEX deployments</div></div>
    <div class="kpi-card"><div class="kpi-label">New Pools &gt; $10K Liq</div><div class="kpi-val">${np.over10kPct}%</div><div class="kpi-sub">vs ${tr.over10kPct}% in trending cohort</div></div>
    <div class="kpi-card"><div class="kpi-label">New Pools &gt; $50K Liq</div><div class="kpi-val">${np.over50kPct}%</div><div class="kpi-sub">vs ${tr.over50kPct}% in trending cohort</div></div>
    <div class="kpi-card"><div class="kpi-label">Top DEX Venue (24h)</div><div class="kpi-val" style="font-size:20px">${esc(d.survival.trending.dexBreakdown[0]?.dex || "—")}</div><div class="kpi-sub">${fmtUsd(d.survival.trending.dexBreakdown[0]?.totalVolume24hUsd)} trending vol</div></div>
  `;

  $("#dexTableBody").innerHTML = d.survival.trending.dexBreakdown.map((x) => `
    <tr>
      <td><strong>${esc(x.dex)}</strong></td>
      <td class="mono">${x.pools}</td>
      <td class="mono"><strong>${fmtUsd(x.totalVolume24hUsd)}</strong></td>
      <td class="mono">${fmtUsd(x.totalReserveUsd)}</td>
      <td class="mono">${x.survival50kPct}%</td>
      <td class="mono">${x.volToLiqRatio}x</td>
    </tr>
  `).join("");

  $("#newPoolsTableBody").innerHTML = d.newPools.slice(0, 8).map((p) => {
    const alive = (p.reserveUsd || 0) >= 50000 ? "SURVIVED" : (p.reserveUsd || 0) >= 10000 ? "EARLY" : "THIN";
    const cls = alive === "SURVIVED" ? "pos" : alive === "THIN" ? "neg" : "muted";
    return `
      <tr>
        <td><strong>${esc(p.name)}</strong><div class="muted mono" style="font-size:11px">${esc(p.dex)}</div></td>
        <td class="mono">${p.ageHours != null ? p.ageHours + "h" : "—"}</td>
        <td class="mono">${fmtUsd(p.reserveUsd)}</td>
        <td class="mono">${fmtUsd(p.volume24hUsd)}</td>
        <td class="mono ${cls}">${alive}</td>
      </tr>
    `;
  }).join("");

  // Embed studio dropdown
  const poolOptions = d.tokens.filter((t) => t.topPoolAddress);
  $("#embedTokenSelect").innerHTML = poolOptions.map((t) => `<option value="${esc(t.topPoolAddress)}" data-sym="${esc(t.topPoolName || t.symbol)}">${esc(t.symbol)} — ${esc(t.sectorName)}</option>`).join("");
  updateEmbedPreview();

  // Thread draft
  $("#threadCards").innerHTML = d.threadDraft.map((txt) => `<div class="thread-post">${esc(txt)}</div>`).join("");

  // Draw shareable infographic canvas
  drawShareCard(d);

  // Provenance
  $("#provenanceList").innerHTML = (d.citations || []).map((c) => `<li><strong>[${esc(c.provider)}]</strong> ${esc(c.endpoint)} · HTTP ${c.status} · ${esc(c.fetchedAt)}</li>`).join("");
}

function renderTokensTable() {
  if (!snapshot) return;
  const rows = snapshot.tokens
    .filter((t) => selectedSector === "all" || t.sectorId === selectedSector)
    .sort((a, b) => (b.volume24hUsd || 0) - (a.volume24hUsd || 0));

  $("#tokensTableBody").innerHTML = rows.map((t) => `
    <tr>
      <td><strong>${esc(t.symbol)}</strong><div class="muted" style="font-size:11.5px">${esc(t.name)}</div></td>
      <td><span class="sec-pill"><span class="sec-dot" style="background:${t.sectorColor}"></span>${esc(SHORT_SECTOR[t.sectorId] || t.sectorName)}</span></td>
      <td class="mono">${fmtPrice(t.priceUsd)}</td>
      <td class="mono ${(t.priceChange24hPct || 0) >= 0 ? "pos" : "neg"}">${fmtPct(t.priceChange24hPct)}</td>
      <td class="mono"><strong>${fmtUsd(t.volume24hUsd)}</strong></td>
      <td class="mono">${fmtUsd(t.reserveUsd)}</td>
      <td class="mono">${t.volToReserve}x</td>
      <td>${t.topPoolAddress ? `<button class="pill-btn open-chart-btn" data-pool="${esc(t.topPoolAddress)}">Live Chart</button>` : "—"}</td>
    </tr>
  `).join("");

  $$(".open-chart-btn").forEach((b) => {
    b.addEventListener("click", () => {
      $("#embedTokenSelect").value = b.dataset.pool;
      switchView("embed");
      updateEmbedPreview();
    });
  });
}

function updateEmbedPreview() {
  const sel = $("#embedTokenSelect");
  const opt = sel.options[sel.selectedIndex];
  if (!opt) return;
  const pool = opt.value;
  const sym = opt.dataset.sym || opt.textContent;
  const [tf, agg] = $("#embedTimeframe").value.split(":");
  const theme = $("#embedTheme").value;
  const relUrl = `./embed.html?pool=${encodeURIComponent(pool)}&symbol=${encodeURIComponent(sym)}&timeframe=${tf}&aggregate=${agg}&theme=${theme}`;
  const absUrl = new URL(relUrl, location.href).href;
  $("#embedPreviewFrame").src = relUrl;
  $("#openWidgetLink").href = relUrl;
  $("#embedSnippet").value = `<iframe src="${absUrl}" width="100%" height="295" style="border:1px solid #e3ded2;border-radius:12px" loading="lazy" title="SolPulse Live Solana Chart"></iframe>`;
}

function drawShareCard(d) {
  const canvas = $("#shareCardCanvas");
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#FAF8F4";
  ctx.fillRect(0, 0, 1200, 675);

  ctx.fillStyle = "#14181F";
  ctx.fillRect(0, 0, 1200, 92);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 30px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("SolPulse · Solana Long-Tail Market Pulse", 44, 56);
  ctx.fillStyle = "#8DC63F";
  ctx.font = "600 18px 'JetBrains Mono', monospace";
  ctx.fillText(`LIVE ${new Date(d.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC`, 830, 55);

  // KPI strip
  const kpis = [
    ["SOL / USD", fmtPrice(d.network.solPriceUsd), fmtPct(d.network.solChange24hPct)],
    ["MAINNET TPS", d.network.nonVoteTps ? d.network.nonVoteTps.toLocaleString() : "LIVE", "Non-vote TPS"],
    ["SECTOR 24H VOL", fmtUsd(d.rotation.grandVolume24hUsd), "Tracked Leaders"],
    ["NEW-POOL >$50K", `${d.survival.newPools.survivalRates.over50kPct}%`, `vs ${d.survival.trending.survivalRates.over50kPct}% trending`]
  ];
  kpis.forEach(([lbl, val, sub], i) => {
    const x = 44 + i * 282;
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#E3DED2";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, 120, 264, 114, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#687385"; ctx.font = "700 13px 'JetBrains Mono', monospace"; ctx.fillText(lbl, x + 18, 148);
    ctx.fillStyle = "#14181F"; ctx.font = "800 28px 'JetBrains Mono', monospace"; ctx.fillText(val, x + 18, 190);
    ctx.fillStyle = "#15803D"; ctx.font = "600 14px 'Plus Jakarta Sans', sans-serif"; ctx.fillText(sub, x + 18, 218);
  });

  // Sector bars
  ctx.fillStyle = "#14181F";
  ctx.font = "800 22px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("24h Solana DEX Volume Share by Narrative", 44, 286);

  d.rotation.sectors.forEach((s, i) => {
    const y = 314 + i * 68;
    ctx.fillStyle = "#14181F";
    ctx.font = "700 17px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(`${s.name}`, 44, y + 18);
    ctx.font = "700 16px 'JetBrains Mono', monospace";
    ctx.fillText(`${s.volumeSharePct}%  (${fmtUsd(s.totalVolume24hUsd)} · ${s.capitalEfficiency}x vol/liq)`, 760, y + 18);
    ctx.fillStyle = "#E9E4D8";
    ctx.beginPath(); ctx.roundRect(44, y + 28, 1112, 18, 9); ctx.fill();
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.roundRect(44, y + 28, Math.max(24, (s.volumeSharePct / 100) * 1112), 18, 9); ctx.fill();
  });

  ctx.fillStyle = "#687385";
  ctx.font = "600 15px 'JetBrains Mono', monospace";
  ctx.fillText("Powered by CoinGecko API (coingecko.com/en/api) + Live Solana Mainnet RPC · SolPulse", 44, 642);
}

function switchView(name) {
  $$(".ntab").forEach((t) => t.classList.toggle("active", t.dataset.view === name));
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${name}`));
}

function downloadFile(filename, content, mime) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = filename;
  a.click();
}

function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
function num(v) { if (v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
function round2(n) { return Math.round(n * 100) / 100; }
function fmtUsd(v) { if (v == null || !Number.isFinite(v)) return "N/A"; if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`; if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`; if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`; return `$${v.toFixed(2)}`; }
function fmtPrice(v) { if (v == null || !Number.isFinite(v)) return "N/A"; if (v >= 1) return `$${v.toFixed(2)}`; if (v >= 0.001) return `$${v.toFixed(5)}`; return `$${v.toExponential(2)}`; }
function fmtPct(v) { if (v == null || !Number.isFinite(v)) return "N/A"; return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`; }

// Wire events
$$(".ntab").forEach((t) => t.addEventListener("click", () => switchView(t.dataset.view)));
$$("#sectorFilters .pill-btn").forEach((b) => b.addEventListener("click", () => {
  selectedSector = b.dataset.sector;
  $$("#sectorFilters .pill-btn").forEach((x) => x.classList.toggle("active", x === b));
  renderTokensTable();
}));
$("#loadEmbedBtn").addEventListener("click", updateEmbedPreview);
$("#embedTokenSelect").addEventListener("change", updateEmbedPreview);
$("#embedTimeframe").addEventListener("change", updateEmbedPreview);
$("#embedTheme").addEventListener("change", updateEmbedPreview);
$("#copyEmbedBtn").addEventListener("click", () => navigator.clipboard?.writeText($("#embedSnippet").value));
$("#copyThreadBtn").addEventListener("click", () => snapshot && navigator.clipboard?.writeText(snapshot.threadDraft.join("\n\n---\n\n")));
$("#downloadPngBtn").addEventListener("click", () => {
  const a = document.createElement("a");
  a.download = `solpulse-card-${new Date().toISOString().slice(0, 10)}.png`;
  a.href = $("#shareCardCanvas").toDataURL("image/png");
  a.click();
});
$("#downloadMdBtn").addEventListener("click", () => {
  if (!snapshot) return;
  const md = `# SolPulse Daily Solana Brief (${snapshot.generatedAt})\n\n${snapshot.insights.map((i) => `## [${i.tag}] ${i.headline}\n${i.detail}`).join("\n\n")}\n\n## Thread Draft\n\n${snapshot.threadDraft.join("\n\n---\n\n")}\n\n*Data powered by CoinGecko API (https://www.coingecko.com/en/api) + Live Solana Mainnet RPC.*\n`;
  downloadFile(`solpulse-brief-${new Date().toISOString().slice(0, 10)}.md`, md, "text/markdown");
});
$("#downloadJsonBtn").addEventListener("click", () => snapshot && downloadFile("solpulse-snapshot.json", JSON.stringify(snapshot, null, 2), "application/json"));

async function boot() {
  $("#refreshBtn").textContent = "Loading…";
  try {
    snapshot = await loadPulse();
    renderAll(snapshot);
  } catch (e) {
    $("#insightsGrid").innerHTML = `<div class="insight-card neg">Error loading live data: ${esc(e.message)}</div>`;
  } finally {
    $("#refreshBtn").textContent = "Refresh Live Data";
  }
}

$("#refreshBtn").addEventListener("click", boot);
boot();

