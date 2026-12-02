import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPulseSnapshot, fetchChartSeries } from "./analytics.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../public");
const PORT = Number(process.env.PORT || 3791);
const HOST = process.env.HOST || "127.0.0.1";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS"
  });
  res.end(JSON.stringify(data, null, 2));
}

export function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const pathname = url.pathname;
      if (req.method === "OPTIONS") { res.writeHead(204, { "Access-Control-Allow-Origin": "*" }); return res.end(); }

      if (pathname === "/api/health") {
        return sendJson(res, 200, { ok: true, service: "SolPulse Analytics Studio", attribution: "Powered by CoinGecko API" });
      }
      if (pathname === "/api/pulse") {
        const snap = await buildPulseSnapshot();
        return sendJson(res, 200, snap);
      }
      if (pathname === "/api/chart") {
        const pool = url.searchParams.get("pool");
        if (!pool) return sendJson(res, 400, { error: "Missing ?pool=<SOLANA_POOL_ADDRESS>" });
        const timeframe = url.searchParams.get("timeframe") || "hour";
        const aggregate = Number(url.searchParams.get("aggregate") || 1);
        const limit = Math.min(72, Number(url.searchParams.get("limit") || 48));
        const series = await fetchChartSeries(pool, timeframe, aggregate, limit);
        return sendJson(res, 200, series);
      }

      const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const filePath = path.resolve(PUBLIC_DIR, rel);
      if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        return sendJson(res, 404, { error: "Not found" });
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      sendJson(res, 500, { error: err?.message || String(err) });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServer().listen(PORT, HOST, () => {
    console.log(`[SolPulse] Live Analytics Studio on http://${HOST}:${PORT}`);
    console.log(`[SolPulse] Powered by CoinGecko API + Live Solana Mainnet RPC`);
  });
}

