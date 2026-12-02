import test from "node:test";
import assert from "node:assert/strict";
import { computeSectorRotation, computeSurvivalAnalytics } from "../src/analytics.mjs";

test("computeSectorRotation computes volume share and capital efficiency accurately", () => {
  const res = computeSectorRotation([
    { sectorId: "rwa-stocks", symbol: "NVDAx", volume24hUsd: 12_000_000, reserveUsd: 4_000_000, marketCapUsd: 100_000_000, priceChange24hPct: 2.5 },
    { sectorId: "defi-infra", symbol: "JUP", volume24hUsd: 4_000_000, reserveUsd: 4_000_000, marketCapUsd: 800_000_000, priceChange24hPct: -1.5 }
  ]);
  assert.equal(res.grandVolume24hUsd, 16_000_000);
  assert.equal(res.sectors[0].id, "rwa-stocks");
  assert.equal(res.sectors[0].volumeSharePct, 75);
  assert.equal(res.sectors[0].capitalEfficiency, 3);
});

test("computeSurvivalAnalytics ranks DEXes and calculates liquidity survival rates", () => {
  const out = computeSurvivalAnalytics([
    { dex: "Raydium", reserveUsd: 300_000, volume24hUsd: 1_200_000, ageHours: 120 },
    { dex: "Raydium", reserveUsd: 80_000, volume24hUsd: 200_000, ageHours: 48 },
    { dex: "PumpSwap", reserveUsd: 4_000, volume24hUsd: 15_000, ageHours: 0.4 },
    { dex: "Meteora", reserveUsd: 18_000, volume24hUsd: 60_000, ageHours: 12 }
  ]);
  assert.equal(out.totalPoolsAnalyzed, 4);
  assert.equal(out.survivalRates.over50kPct, 50);
  assert.equal(out.survivalRates.over10kPct, 75);
  assert.equal(out.dexBreakdown[0].dex, "Raydium");
  assert.equal(out.dexBreakdown[0].survival50kPct, 100);
});

