/**
 * SolPulse Core Analytics Engine
 * Pure CoinGecko API + CoinGecko Onchain + Solana Mainnet RPC data analytics.
 * Zero external dependencies.
 */

export const SOLANA_SECTORS = [
  {
    id: "rwa-stocks",
    name: "Tokenized Equities (xStocks)",
    color: "#38bdf8",
    description: "24/7 onchain U.S. equities & ETFs settled on Solana SPL",
    tokens: [
      { symbol: "NVDAx", name: "NVIDIA xStock", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh" },
      { symbol: "TSLAx", name: "Tesla xStock", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB" },
      { symbol: "SPYx", name: "SP500 xStock", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W" },
      { symbol: "MSTRx", name: "Strategy xStock", mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ" }
    ]
  },
  {
    id: "defi-infra",
    name: "Solana DeFi & Oracles",
    color: "#8dc63f",
    description: "Core DEX liquidity, MEV staking, and oracle networks",
    tokens: [
      { symbol: "JUP", name: "Jupiter", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
      { symbol: "RAY", name: "Raydium", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R" },
      { symbol: "PYTH", name: "Pyth Network", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3" },
      { symbol: "JTO", name: "Jito", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL" }
    ]
  },
  {
    id: "depin-ai",
    name: "DePIN & Compute",
    color: "#c084fc",
    description: "Decentralized GPU compute and wireless infrastructure on Solana",
    tokens: [
      { symbol: "RENDER", name: "Render", mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof" },
      { symbol: "HNT", name: "Helium", mint: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux" }
    ]
  },
  {
    id: "memecoins",
    name: "Solana Memecoins",
    color: "#fb923c",
    description: "High-turnover retail & cultural liquidity tokens on Solana",
    tokens: [
      { symbol: "BONK", name: "Bonk", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
      { symbol: "WIF", name: "dogwifhat", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
      { symbol: "FARTCOIN", name: "Fartcoin", mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump" }
    ]
  }
];

export const ALL_TRACKED_TOKENS = SOLANA_SECTORS.flatMap((s) =>
  s.tokens.map((t) => ({ ...t, sectorId: s.id, sectorName: s.name, sectorColor: s.color }))
);

const CACHE = new Map();
let queue = Promise.resolve();
let lastCallAt = 0;

function getCgConfig(overrides = {}) {
  const apiKey = (overrides.coingeckoApiKey ?? process.env.COINGECKO_API_KEY ?? "").trim();
  const tierRaw = (overrides.coingeckoTier ?? process.env.COINGECKO_API_TIER ?? "auto").toLowerCase();
  let tier = tierRaw;
  if (tier === "auto") {
    if (!apiKey) tier = "public";
    else if (apiKey.startsWith("CG-") && apiKey.length <= 32) tier = "demo";
    else tier = "pro";
  }
  const onchainBase = tier === "pro" && apiKey ? "https://pro-api.coingecko.com/api/v3/onchain" : "https://api.geckoterminal.com/api/v2";
  const headers = tier === "pro" && apiKey ? { "x-cg-pro-api-key": apiKey } : {};
  return { tier, onchainBase, headers };
}

async function pace(isPublic) {
  if (!isPublic) return;
  let release;
  const prev = queue;
  queue = new Promise((r) => (release = r));
  await prev;
  const gap = Date.now() - lastCallAt;
  if (gap < 900) await new Promise((r) => setTimeout(r, 900 - gap));
  lastCallAt = Date.now();
  release();
}

async function fetchJsonCached(url, headers = {}, ttlMs = 90_000, trace = [], isPublic = true) {
  const now = Date.now();
  const hit = CACHE.get(url);
  if (hit && now - hit.ts < ttlMs) {
    trace.push({ provider: "CoinGecko Onchain", endpoint: url, cached: true, status: 200, fetchedAt: new Date(hit.ts).toISOString() });
    return hit.data;
  }
  let res, text, json;
  for (let attempt = 0; attempt < 4; attempt++) {
    await pace(isPublic);
    res = await fetch(url, { headers: { Accept: "application/json", ...headers } });
    text = await res.text();
    try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    break;
  }
  trace.push({ provider: "CoinGecko Onchain", endpoint: url, cached: false, status: res.status, fetchedAt: new Date().toISOString() });
  if (!res.ok) throw new Error(`CoinGecko Onchain HTTP ${res.status}: ${text.slice(0, 140)}`);
  CACHE.set(url, { ts: now, data: json });
  return json;
}

export async function fetchSolanaNetworkPulse(trace = [], overrides = {}) {
  const rpcUrl = (overrides.solanaRpcUrl || process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com").trim();
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getRecentPerformanceSamples", params: [4] })
  });
  const json = await res.json();
  trace.push({ provider: "Solana Mainnet RPC", endpoint: `${rpcUrl} (getRecentPerformanceSamples)`, cached: false, status: res.status, fetchedAt: new Date().toISOString() });
  const samples = Array.isArray(json?.result) ? json.result : [];
  if (!samples.length) return { slot: null, nonVoteTps: null, totalTps: null, avgSlotMs: null };
  const latest = samples[0];
  const nonVoteTps = Math.round((latest.numNonVoteTransactions || 0) / Math.max(1, latest.samplePeriodSecs || 60));
  const totalTps = Math.round((latest.numTransactions || 0) / Math.max(1, latest.samplePeriodSecs || 60));
  const avgSlotMs = latest.numSlots ? Math.round(((latest.samplePeriodSecs || 60) * 1000) / latest.numSlots) : null;
  return { slot: latest.slot, nonVoteTps, totalTps, avgSlotMs };
}

/**
 * Pure computation: aggregates sector market share, capital efficiency (24h Vol / Reserve), and token leaderboards.
 */
export function computeSectorRotation(tokenRows) {
  const bySector = new Map();
  for (const s of SOLANA_SECTORS) {
    bySector.set(s.id, {
      id: s.id,
      name: s.name,
      color: s.color,
      description: s.description,
      totalVolume24hUsd: 0,
      totalReserveUsd: 0,
      totalMarketCapUsd: 0,
      avgChange24hPct: 0,
      capitalEfficiency: 0,
      volumeSharePct: 0,
      reserveSharePct: 0,
      tokens: []
    });
  }

  for (const row of tokenRows) {
    const bucket = bySector.get(row.sectorId);
    if (!bucket) continue;
    bucket.totalVolume24hUsd += row.volume24hUsd || 0;
    bucket.totalReserveUsd += row.reserveUsd || 0;
    bucket.totalMarketCapUsd += row.marketCapUsd || 0;
    bucket.tokens.push(row);
  }

  const sectors = [...bySector.values()];
  const grandVol = sectors.reduce((s, x) => s + x.totalVolume24hUsd, 0);
  const grandRes = sectors.reduce((s, x) => s + x.totalReserveUsd, 0);

  for (const sec of sectors) {
    sec.volumeSharePct = grandVol > 0 ? round2((sec.totalVolume24hUsd / grandVol) * 100) : 0;
    sec.reserveSharePct = grandRes > 0 ? round2((sec.totalReserveUsd / grandRes) * 100) : 0;
    sec.capitalEfficiency = sec.totalReserveUsd > 0 ? round2(sec.totalVolume24hUsd / sec.totalReserveUsd) : 0;
    const withChg = sec.tokens.filter((t) => t.priceChange24hPct != null);
    sec.avgChange24hPct = withChg.length
      ? round2(withChg.reduce((s, t) => s + t.priceChange24hPct, 0) / withChg.length)
      : null;
    sec.tokens.sort((a, b) => (b.volume24hUsd || 0) - (a.volume24hUsd || 0));
  }

  sectors.sort((a, b) => b.totalVolume24hUsd - a.totalVolume24hUsd);
  return { grandVolume24hUsd: grandVol, grandReserveUsd: grandRes, sectors };
}

/**
 * Pure computation: DEX & Launchpad Liquidity Survival Analytics.
 */
export function computeSurvivalAnalytics(pools) {
  const byDex = new Map();
  let survived10k = 0;
  let survived50k = 0;
  let survived250k = 0;
  let highTurnover = 0;

  for (const p of pools) {
    const res = p.reserveUsd || 0;
    const vol = p.volume24hUsd || 0;
    const dexName = p.dex || "Other Solana DEX";
    if (res >= 10_000) survived10k++;
    if (res >= 50_000) survived50k++;
    if (res >= 250_000) survived250k++;
    if (res > 0 && vol / res >= 3) highTurnover++;

    if (!byDex.has(dexName)) {
      byDex.set(dexName, { dex: dexName, pools: 0, totalReserveUsd: 0, totalVolume24hUsd: 0, over50kCount: 0, medianAgeHours: 0, ages: [] });
    }
    const d = byDex.get(dexName);
    d.pools++;
    d.totalReserveUsd += res;
    d.totalVolume24hUsd += vol;
    if (res >= 50_000) d.over50kCount++;
    if (p.ageHours != null) d.ages.push(p.ageHours);
  }

  const dexBreakdown = [...byDex.values()]
    .map((d) => {
      d.ages.sort((a, b) => a - b);
      const mid = Math.floor(d.ages.length / 2);
      const medianAgeHours = d.ages.length ? round2(d.ages[mid]) : null;
      return {
        dex: d.dex,
        pools: d.pools,
        totalReserveUsd: d.totalReserveUsd,
        totalVolume24hUsd: d.totalVolume24hUsd,
        survival50kPct: d.pools ? round2((d.over50kCount / d.pools) * 100) : 0,
        volToLiqRatio: d.totalReserveUsd > 0 ? round2(d.totalVolume24hUsd / d.totalReserveUsd) : 0,
        medianAgeHours
      };
    })
    .sort((a, b) => b.totalVolume24hUsd - a.totalVolume24hUsd);

  const total = pools.length || 1;
  return {
    totalPoolsAnalyzed: pools.length,
    survivalRates: {
      over10kPct: round2((survived10k / total) * 100),
      over50kPct: round2((survived50k / total) * 100),
      over250kPct: round2((survived250k / total) * 100),
      activeTurnoverPct: round2((highTurnover / total) * 100)
    },
    dexBreakdown
  };
}

export async function buildPulseSnapshot(overrides = {}) {
  const trace = [];
  const cfg = getCgConfig(overrides);
  const mints = [...ALL_TRACKED_TOKENS.map((t) => t.mint), "So11111111111111111111111111111111111111112"];

  const [multiJson, trendingJson, newJson, solPulse] = await Promise.all([
    fetchJsonCached(`${cfg.onchainBase}/networks/solana/tokens/multi/${mints.join(",")}?include=top_pools`, cfg.headers, 90_000, trace, cfg.tier === "public"),
    fetchJsonCached(`${cfg.onchainBase}/networks/solana/trending_pools?page=1&include=dex`, cfg.headers, 75_000, trace, cfg.tier === "public"),
    fetchJsonCached(`${cfg.onchainBase}/networks/solana/new_pools?page=1&include=dex`, cfg.headers, 60_000, trace, cfg.tier === "public"),
    fetchSolanaNetworkPulse(trace, overrides).catch(() => ({ slot: null, nonVoteTps: null, totalTps: null, avgSlotMs: null }))
  ]);

  // Map included pools for 24h change & primary pool addresses
  const includedPoolById = new Map();
  for (const item of multiJson?.included || []) {
    if (item.type === "pool") includedPoolById.set(item.id, item);
  }

  const byMint = new Map();
  for (const t of multiJson?.data || []) {
    const a = t?.attributes || {};
    const topPoolId = t?.relationships?.top_pools?.data?.[0]?.id;
    const topPool = topPoolId ? includedPoolById.get(topPoolId) : null;
    byMint.set(a.address, {
      mint: a.address,
      symbol: a.symbol,
      name: a.name,
      imageUrl: a.image_url,
      priceUsd: num(a.price_usd),
      fdvUsd: num(a.fdv_usd),
      marketCapUsd: num(a.market_cap_usd),
      reserveUsd: num(a.total_reserve_in_usd),
      volume24hUsd: num(a.volume_usd?.h24),
      priceChange24hPct: num(topPool?.attributes?.price_change_percentage?.h24),
      topPoolAddress: topPool?.attributes?.address || null,
      topPoolName: topPool?.attributes?.name || null
    });
  }

  const solRow = byMint.get("So11111111111111111111111111111111111111112") || null;

  const tokenRows = ALL_TRACKED_TOKENS.map((meta) => {
    const live = byMint.get(meta.mint) || {};
    const vol = live.volume24hUsd ?? 0;
    const res = live.reserveUsd ?? 0;
    return {
      ...meta,
      imageUrl: live.imageUrl || null,
      priceUsd: live.priceUsd ?? null,
      fdvUsd: live.fdvUsd ?? null,
      marketCapUsd: live.marketCapUsd ?? null,
      reserveUsd: res,
      volume24hUsd: vol,
      priceChange24hPct: live.priceChange24hPct ?? null,
      volToReserve: res > 0 ? round2(vol / res) : 0,
      topPoolAddress: live.topPoolAddress || null,
      topPoolName: live.topPoolName || null
    };
  });

  const rotation = computeSectorRotation(tokenRows);

  const normalizePoolFeed = (json) => {
    const dexMap = new Map((json?.included || []).filter((x) => x.type === "dex").map((x) => [x.id, x.attributes?.name]));
    return (json?.data || []).map((p) => {
      const a = p?.attributes || {};
      const dexId = p?.relationships?.dex?.data?.id;
      const baseMint = (p?.relationships?.base_token?.data?.id || "").replace(/^solana_/, "");
      return {
        poolAddress: a.address,
        baseMint,
        name: a.name,
        dex: dexMap.get(dexId) || dexId || "Solana DEX",
        createdAt: a.pool_created_at || null,
        ageHours: a.pool_created_at ? round2((Date.now() - Date.parse(a.pool_created_at)) / 3_600_000) : null,
        priceUsd: num(a.base_token_price_usd),
        reserveUsd: num(a.reserve_in_usd),
        volume24hUsd: num(a.volume_usd?.h24),
        priceChange1hPct: num(a.price_change_percentage?.h1),
        priceChange24hPct: num(a.price_change_percentage?.h24),
        buys24h: a.transactions?.h24?.buys ?? 0,
        sells24h: a.transactions?.h24?.sells ?? 0
      };
    });
  };

  const trendingPools = normalizePoolFeed(trendingJson);
  const newPools = normalizePoolFeed(newJson);

  const trendingSurvival = computeSurvivalAnalytics(trendingPools);
  const newPoolSurvival = computeSurvivalAnalytics(newPools);

  const insights = deriveEditorialInsights({ solRow, rotation, trendingPools, newPools, trendingSurvival, newPoolSurvival, solPulse });
  const threadDraft = generateDailyThread({ solRow, rotation, trendingPools, newPoolSurvival, solPulse });

  return {
    service: "SolPulse Analytics Studio",
    generatedAt: new Date().toISOString(),
    attribution: "Market & Solana onchain DEX telemetry powered by CoinGecko API (https://www.coingecko.com/en/api) + Live Solana Mainnet RPC",
    network: {
      solPriceUsd: solRow?.priceUsd ?? null,
      solChange24hPct: solRow?.priceChange24hPct ?? null,
      solVolume24hUsd: solRow?.volume24hUsd ?? null,
      ...solPulse
    },
    rotation,
    tokens: tokenRows,
    survival: {
      trending: trendingSurvival,
      newPools: newPoolSurvival
    },
    trendingPools: trendingPools.slice(0, 12),
    newPools: newPools.slice(0, 12),
    insights,
    threadDraft,
    citations: trace
  };
}

export async function fetchChartSeries(poolAddress, timeframe = "hour", aggregate = 1, limit = 48, overrides = {}) {
  const trace = [];
  const cfg = getCgConfig(overrides);
  const url = `${cfg.onchainBase}/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}`;
  const json = await fetchJsonCached(url, cfg.headers, 90_000, trace, cfg.tier === "public");
  const list = (json?.data?.attributes?.ohlcv_list || [])
    .map(([ts, o, h, l, c, v]) => ({
      timestamp: ts * 1000,
      open: Number(o),
      high: Number(h),
      low: Number(l),
      close: Number(c),
      volumeUsd: Number(v)
    }))
    .reverse();
  const meta = json?.meta || {};
  return {
    poolAddress,
    timeframe,
    aggregate,
    base: meta.base || null,
    quote: meta.quote || null,
    candles: list,
    attribution: "OHLCV chart data powered by CoinGecko API (https://www.coingecko.com/en/api)",
    citations: trace
  };
}

function deriveEditorialInsights({ solRow, rotation, trendingPools, newPools, trendingSurvival, newPoolSurvival, solPulse }) {
  const topSector = rotation.sectors[0];
  const rwaSector = rotation.sectors.find((s) => s.id === "rwa-stocks");
  const topTrending = trendingPools[0];
  const topDex = trendingSurvival.dexBreakdown[0];
  const items = [];

  if (topSector) {
    items.push({
      tag: "SECTOR FLOW LEADER",
      headline: `${topSector.name} captures ${topSector.volumeSharePct}% of tracked Solana sector volume (${fmtUsd(topSector.totalVolume24hUsd)})`,
      detail: `Capital efficiency sits at ${topSector.capitalEfficiency}x 24h volume-to-reserve across ${topSector.tokens.length} liquid leaders.`
    });
  }
  if (rwaSector) {
    const rwaLeader = rwaSector.tokens[0];
    items.push({
      tag: "TOKENIZED EQUITIES (RWA)",
      headline: `Solana xStocks moved ${fmtUsd(rwaSector.totalVolume24hUsd)} in 24h led by ${rwaLeader?.symbol || "NVDAx"} (${fmtUsd(rwaLeader?.volume24hUsd)})`,
      detail: `Onchain equity liquidity stands at ${fmtUsd(rwaSector.totalReserveUsd)} (${rwaSector.capitalEfficiency}x daily turnover), showing real 24/7 demand beyond native crypto.`
    });
  }
  items.push({
    tag: "NEW-POOL SURVIVAL REALITY",
    headline: `Only ${newPoolSurvival.survivalRates.over50kPct}% of brand-new Solana pools hold >$50K reserve vs ${trendingSurvival.survivalRates.over50kPct}% of trending pools`,
    detail: `Across ${newPools.length} freshly launched Solana pools, ${newPoolSurvival.survivalRates.over10kPct}% clear $10K reserve. ${topDex ? `${topDex.dex} leads trending DEX flow with ${fmtUsd(topDex.totalVolume24hUsd)} 24h volume.` : ""}`
  });
  if (topTrending && solPulse?.nonVoteTps) {
    items.push({
      tag: "SOLANA THROUGHPUT & VELOCITY",
      headline: `Solana mainnet processing ~${solPulse.nonVoteTps.toLocaleString()} non-vote TPS as ${topTrending.name} tops trending pools`,
      detail: `${topTrending.name} on ${topTrending.dex} printed ${fmtUsd(topTrending.volume24hUsd)} in 24h (${fmtPct(topTrending.priceChange24hPct)}) with ${fmtUsd(topTrending.reserveUsd)} liquidity while SOL trades at ${fmtPrice(solRow?.priceUsd)}.`
    });
  }
  return items;
}

function generateDailyThread({ solRow, rotation, trendingPools, newPoolSurvival, solPulse }) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const rwa = rotation.sectors.find((s) => s.id === "rwa-stocks");
  const topSec = rotation.sectors[0];
  const top3 = trendingPools.slice(0, 3);

  return [
    `1/ Solana Long-Tail Pulse (${dateStr}) — live onchain numbers from @coingecko_api + Solana Mainnet RPC:\n\n• SOL: ${fmtPrice(solRow?.priceUsd)} (${fmtPct(solRow?.priceChange24hPct)} 24h)\n• Mainnet throughput: ~${solPulse?.nonVoteTps ? solPulse.nonVoteTps.toLocaleString() : "live"} non-vote TPS\n• Tracked sector 24h DEX volume: ${fmtUsd(rotation.grandVolume24hUsd)}`,
    `2/ Sector Rotation Breakdown (24h DEX Volume Share):\n\n${rotation.sectors.map((s) => `• ${s.name}: ${s.volumeSharePct}% (${fmtUsd(s.totalVolume24hUsd)}, ${s.capitalEfficiency}x vol/reserve)`).join("\n")}\n\nLeader today: ${topSec?.name}.`,
    `3/ Tokenized Stocks on Solana (xStocks) keep proving 24/7 onchain equity demand:\n\n${(rwa?.tokens || []).map((t) => `• ${t.symbol}: ${fmtPrice(t.priceUsd)} | 24h Vol ${fmtUsd(t.volume24hUsd)} | Reserve ${fmtUsd(t.reserveUsd)}`).join("\n")}`,
    `4/ Top 3 Trending Long-Tail Solana Pools & New-Pool Survival Check:\n\n${top3.map((p, i) => `${i + 1}. ${p.name} (${p.dex}) — ${fmtUsd(p.volume24hUsd)} vol, ${fmtUsd(p.reserveUsd)} liq (${fmtPct(p.priceChange24hPct)})`).join("\n")}\n\nReality check: only ${newPoolSurvival.survivalRates.over50kPct}% of freshly launched pools currently hold >$50K liquidity.\n\nData powered by CoinGecko API (coingecko.com/en/api).`
  ];
}

function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function round2(n) { return Math.round(n * 100) / 100; }
function fmtUsd(v) {
  if (v == null || !Number.isFinite(v)) return "N/A";
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
}
function fmtPrice(v) {
  if (v == null || !Number.isFinite(v)) return "N/A";
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v >= 0.001) return `$${v.toFixed(5)}`;
  return `$${v.toExponential(2)}`;
}
function fmtPct(v) {
  if (v == null || !Number.isFinite(v)) return "N/A";
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

