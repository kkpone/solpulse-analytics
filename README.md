# SolPulse — Solana Sector Rotation, Tokenized Equities & Launchpad Survival Studio

[![Powered by CoinGecko API](https://img.shields.io/badge/Data-Powered%20by%20CoinGecko%20API-15803D?style=for-the-badge)](https://www.coingecko.com/en/api)
[![Solana Mainnet](https://img.shields.io/badge/Solana-Mainnet%20RPC%20Live-14181F?style=for-the-badge)](https://solana.com)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0284C7?style=for-the-badge)](https://kkpone.github.io/solpulse-analytics/)

**Live Solana data journalism, narrative rotation analytics, DEX/launchpad liquidity survival tracking, embeddable live newsletter charts, and one-click daily recap generation.**

Built from scratch for the **[Long Tail: a CoinGecko API Hackathon on Solana](https://superteam.fun/earn/hackathon/long-tail)** (**Analytics, Data & Media** track).

> **Live Demo:** [https://kkpone.github.io/solpulse-analytics/](https://kkpone.github.io/solpulse-analytics/)  
> Market & onchain DEX telemetry powered by **[CoinGecko API](https://www.coingecko.com/en/api)** + live **Solana Mainnet RPC**.

---

## What Insight Does SolPulse Uncover?

Most Solana dashboards just dump raw price tables. **SolPulse** turns live CoinGecko Onchain DEX feeds + Solana Mainnet throughput into clear, shareable market stories:

1. **Solana Narrative & Tokenized Equity (xStocks) Rotation:** Measures 24h DEX volume share, onchain reserve share, and **capital efficiency (24h Vol / Liquidity Reserve)** across 4 core Solana narratives: Tokenized Equities (`NVDAx`, `TSLAx`, `SPYx`, `MSTRx`), DeFi & Oracles (`JUP`, `RAY`, `PYTH`, `JTO`), DePIN (`RENDER`, `HNT`), and Memecoins (`BONK`, `WIF`, `FARTCOIN`).
2. **DEX Venue & New-Pool Survival Study:** Contrasts freshly deployed Solana pools against trending pools in real time — tracking what percentage of brand-new launches survive past `$10K` and `$50K` liquidity thresholds, alongside DEX venue volume share across PumpSwap, Meteora, Raydium, and Orca.
3. **Embeddable Live Chart Studio (For Writers, Substack & Blogs):** Generates self-updating `<iframe>` widgets (`embed.html`) backed directly by CoinGecko Onchain OHLCV (`15m`, `1h`, `1d`, Light/Dark themes) so published newsletters stay live forever.
4. **Daily Recap & Media Export Desk:** Synthesizes an auto-grounded 4-post X thread, renders a downloadable `1200×675` PNG infographic card via HTML5 Canvas, and exports Markdown briefs & raw JSON snapshots — every figure backed by a visible **Live Data Provenance Trail**.

---

## Screenshots (Live Mainnet Runs)

### 1. Sector & Tokenized Equities (xStocks) Rotation
![Sector Rotation](docs/screenshots/01_sector_rotation.png)

### 2. DEX & Launchpad Liquidity Survival Study
![DEX & Launchpad Survival](docs/screenshots/02_launchpad_survival.png)

### 3. Embeddable Live Chart Studio (Live NVDAx/USDC Widget + Drop-In HTML)
![Embeddable Chart Studio](docs/screenshots/03_embed_studio.png)

### 4. Daily Recap Thread & 1200×675 Shareable Data Card Export
![Daily Recap & Export Desk](docs/screenshots/04_media_desk.png)

---

## How CoinGecko API Is Used

SolPulse supports **Pro / Hackathon Analyst keys** (`pro-api.coingecko.com/api/v3/onchain` via `x-cg-pro-api-key`), **Demo keys**, and **zero-key public mode** with automatic request pacing and TTL caching (`src/analytics.mjs`):

| Feature | CoinGecko Onchain Endpoint | What It Drives |
|---|---|---|
| Multi-Sector Rotation | `/networks/solana/tokens/multi/{mints}?include=top_pools` | Batched USD price, 24h DEX volume, total onchain reserve, FDV, and top pool address across 14 Solana assets in 1 call |
| Trending DEX Breakdown | `/networks/solana/trending_pools?page=1&include=dex` | Venue-level volume, liquidity depth, and >$50K survival rate across PumpSwap, Meteora, Raydium & Orca |
| Launchpad Survival Study | `/networks/solana/new_pools?page=1&include=dex` | Real-time cohort analysis of brand-new Solana launches vs. trending liquidity floors |
| Embeddable Live Charts | `/networks/solana/pools/{pool}/ohlcv/{timeframe}` | Live 15m / 1h / 1d OHLCV series rendered in standalone `embed.html` widgets |

Every view, standalone embed widget, exported PNG card, and Markdown brief includes explicit CoinGecko API attribution linking to [https://www.coingecko.com/en/api](https://www.coingecko.com/en/api).

---

## How Solana Is Used

1. **Live Solana Mainnet RPC Telemetry (`src/analytics.mjs`):** Queries `getRecentPerformanceSamples` directly from Solana Mainnet Beta RPC to display real-time **non-vote TPS**, **latest slot**, and **average slot time** alongside DEX velocity in the top masthead ticker and daily editorial briefs.
2. **Solana SPL & Tokenized Equities (xStocks) Onchain Markets:** Tracks live Solana SPL pools across Meteora, Raydium, Orca, and PumpSwap, spotlighting real-world Solana assets (`NVDAx`, `TSLAx`, `SPYx`, `MSTRx`) alongside native DeFi, DePIN, and memecoin liquidity.

---

## Quick Start (Zero Dependencies)

Requires **Node.js 20+** — zero `npm install` needed.

```bash
git clone https://github.com/kkpone/solpulse-analytics.git
cd solpulse-analytics
cp .env.example .env   # optional — works out-of-the-box with zero API keys
npm test               # run unit tests for sector rotation & survival analytics
npm run brief          # generate today's live Solana brief + X thread in terminal
npm start              # launch SolPulse Studio on http://127.0.0.1:3791
```

---

## License

MIT — built from scratch during the Long Tail Solana Hackathon (Dec 2026).

