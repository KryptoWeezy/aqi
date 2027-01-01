#!/usr/bin/env node
// AQI Light RPC Gateway for PulseChain (Chain ID 369)
// Zero dependencies. Lightweight (<30 MB RAM) — runs effortlessly beside StreamYard, X & YouTube.
// Usage: node aqi-light-rpc.mjs

import http from "node:http";

const PORT = Number(process.env.PORT || 8545);
const HOST = process.env.HOST || "127.0.0.1";
const UPSTREAMS = (process.env.UPSTREAMS || "https://rpc.pulsechain.com,https://rpc-pulsechain.g4mm4.io,https://pulsechain-rpc.publicnode.com")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const CACHE_TTL = {
  eth_chainId: 3600_000,
  net_version: 3600_000,
  eth_blockNumber: 2_000,
  eth_gasPrice: 5_000,
  eth_call: 4_000,
  eth_getBalance: 4_000,
  eth_getCode: 600_000,
};

const cache = new Map();
let upstreamIdx = 0;

function getCache(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.exp) {
    cache.delete(key);
    return null;
  }
  return hit.val;
}

function setCache(key, val, ttl) {
  if (cache.size > 2000) {
    const first = cache.keys().next().value;
    cache.delete(first);
  }
  cache.set(key, { val, exp: Date.now() + ttl });
}

async function relay(bodyText) {
  let lastErr;
  for (let i = 0; i < UPSTREAMS.length; i++) {
    const url = UPSTREAMS[(upstreamIdx + i) % UPSTREAMS.length];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10_000);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: bodyText,
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const txt = await res.text();
      upstreamIdx = (upstreamIdx + i) % UPSTREAMS.length;
      return txt;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
    }
  }
  throw lastErr || new Error("All PulseChain upstreams failed");
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }
  if (req.method === "GET") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ ok: true, name: "AQI Light RPC Gateway", chainId: 369, upstreams: UPSTREAMS }));
  }
  if (req.method !== "POST") {
    res.writeHead(405);
    return res.end();
  }

  let body = "";
  for await (const chunk of req) body += chunk;

  try {
    const parsed = JSON.parse(body);
    if (!Array.isArray(parsed) && parsed && typeof parsed.method === "string") {
      const ttl = CACHE_TTL[parsed.method];
      if (ttl) {
        const key = parsed.method + ":" + JSON.stringify(parsed.params || []);
        const hit = getCache(key);
        if (hit) {
          const out = JSON.stringify({ jsonrpc: "2.0", id: parsed.id ?? null, result: hit });
          res.writeHead(200, { "content-type": "application/json", "x-aqi-cache": "HIT" });
          return res.end(out);
        }
        const raw = await relay(body);
        try {
          const j = JSON.parse(raw);
          if (j && j.result !== undefined && !j.error) setCache(key, j.result, ttl);
        } catch {}
        res.writeHead(200, { "content-type": "application/json", "x-aqi-cache": "MISS" });
        return res.end(raw);
      }
    }
    const raw = await relay(body);
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(raw);
  } catch (err) {
    res.writeHead(502, { "content-type": "application/json" });
    return res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32603, message: String(err.message || err) } }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[AQI Light RPC] PulseChain (369) gateway listening on http://${HOST}:${PORT}`);
  console.log(`[AQI Light RPC] Upstreams: ${UPSTREAMS.join(", ")}`);
  console.log("[AQI Light RPC] Paste http://127.0.0.1:8545 into the AQI App RPC box.");
});
