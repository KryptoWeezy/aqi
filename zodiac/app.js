(function () {
  "use strict";
  const C = window.ZODIAC_CONFIG;
  const $ = (id) => document.getElementById(id);
  const T = C.tokens;
  const MAIN = ["AQI", "MINTER", "CV", "FUSEr"];
  const QUOTES = ["pDAI", "DAI", "WPLS"];
  const S = {
    getPair: "e6a43905", getPool: "1698ee82", token0: "0dfe1681", token1: "d21220a7",
    getReserves: "0902f1ac", slot0: "3850c7bd", liquidity: "1a686502",
    balanceOf: "70a08231", decimals: "313ce567", currentCycle: "bab2f552",
    getCurrentCycle: "be26ed7f", cycle: "6190c9d5", totalMinted: "a2309ff8",
    totalSupply: "18160ddd", zodiac: "bb507709", system: "95bf75fd"
  };
  const low = (x) => String(x || "").toLowerCase();
  const valid = (x) => /^0x[0-9a-fA-F]{40}$/.test(x || "") && !/^0x0{40}$/.test(x);
  const positive = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;
  const cycles = Array.from({ length: C.cycleCount }, (_, k) => ({
    index: k,
    start: k * C.perCycle + 1,
    end: Math.min((k + 1) * C.perCycle, C.maxSupply),
    cost: C.startCost + Math.round(k * (C.endCost - C.startCost) / (C.cycleCount - 1))
  }));

  function storageGet() { try { return localStorage.getItem("aqi_rpc") || ""; } catch { return ""; } }
  function storageSet(v) { try { if (v) localStorage.setItem("aqi_rpc", v); else localStorage.removeItem("aqi_rpc"); } catch {} }
  let activeRpc = storageGet() || C.defaultRpcs[0];
  let busy = false, pending = false, lastRpc = null;

  const word = (x) => {
    if (typeof x === "string" && x.startsWith("0x")) return x.slice(2).toLowerCase().padStart(64, "0");
    return BigInt(x).toString(16).padStart(64, "0");
  };
  const call = (to, name, args = []) => ({ to, data: "0x" + (S[name] || name) + args.map(word).join("") });
  function words(hex) {
    if (!hex || !/^0x[0-9a-fA-F]*$/.test(hex)) return [];
    const h = hex.slice(2), out = [];
    for (let i = 0; i + 64 <= h.length; i += 64) out.push(BigInt("0x" + h.slice(i, i + 64)));
    return out;
  }
  const val = (hex, i = 0) => { const w = words(hex); return i < w.length ? w[i] : null; };
  const addr = (v) => {
    if (v === null || v === undefined || v === 0n || v >= (1n << 160n)) return null;
    return "0x" + v.toString(16).padStart(40, "0");
  };
  const units = (v, d = 18) => v === null || v === undefined ? 0 : Number(v) / 10 ** d;

  async function timedFetch(url, options = {}, ms = 8000) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { ...options, signal: ctl.signal, cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }
  async function jsonRpc(url, method, params) {
    const j = await timedFetch(url, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })
    });
    if (j.error) {
      const e = new Error(j.error.message || "RPC error");
      e.rpc = true;
      throw e;
    }
    if (!("result" in j)) throw new Error("Invalid RPC response");
    return j.result;
  }

  function encodeMulticall(calls) {
    const tuples = calls.map(c => {
      const data = c.data.slice(2);
      const padded = data.padEnd(Math.ceil(data.length / 64) * 64, "0");
      return word(c.to) + word(1) + word(96) + word(data.length / 2) + padded;
    });
    let offset = calls.length * 32;
    const offsets = tuples.map(t => { const o = word(offset); offset += t.length / 2; return o; });
    return "0x82ad56cb" + word(32) + word(calls.length) + offsets.join("") + tuples.join("");
  }
  function decodeMulticall(hex, count) {
    const h = hex.slice(2);
    const n = (byte) => {
      if (byte < 0 || byte * 2 + 64 > h.length) throw new Error("Invalid multicall response");
      return Number(BigInt("0x" + h.slice(byte * 2, byte * 2 + 64)));
    };
    const base = n(0);
    if (n(base) !== count) throw new Error("Invalid multicall length");
    const start = base + 32, out = [];
    for (let i = 0; i < count; i++) {
      const p = start + n(start + i * 32);
      const ok = n(p);
      const b = p + n(p + 32);
      const len = n(b);
      out.push(ok ? "0x" + h.slice((b + 32) * 2, (b + 32 + len) * 2) : "0x");
    }
    return out;
  }

  function makeSession(preferred) {
    const list = [...new Set([preferred, ...C.defaultRpcs])];
    let chosen = null;
    const failed = new Set();
    async function connect() {
      if (chosen) return chosen;
      for (const url of list) {
        if (failed.has(url)) continue;
        try {
          const chain = await jsonRpc(url, "eth_chainId", []);
          if (Number(BigInt(chain)) !== C.chainId) throw new Error("Wrong network");
          chosen = url;
          lastRpc = url;
          return url;
        } catch { failed.add(url); }
      }
      throw new Error("PulseChain RPC unavailable");
    }
    async function request(method, params) {
      while (true) {
        const url = await connect();
        try { return await jsonRpc(url, method, params); }
        catch (e) {
          if (e.rpc) throw e;
          failed.add(url);
          if (chosen === url) chosen = null;
        }
      }
    }
    async function chunk(calls) {
      if (!calls.length) return [];
      try {
        const result = await request("eth_call", [{ to: C.multicall, data: encodeMulticall(calls) }, "latest"]);
        return decodeMulticall(result, calls.length);
      } catch (e) {
        if (String(e.message).includes("RPC unavailable")) throw e;
        // Use individual calls if this RPC cannot serve Multicall3.
        await connect();
        const out = new Array(calls.length).fill("0x");
        let next = 0;
        async function worker() {
          while (next < calls.length) {
            const i = next++;
            try { out[i] = await request("eth_call", [calls[i], "latest"]); }
            catch (err) { if (!err.rpc) throw err; }
          }
        }
        await Promise.all(Array.from({ length: Math.min(8, calls.length) }, worker));
        return out;
      }
    }
    return {
      connect, request,
      async batch(calls) {
        const parts = [];
        for (let i = 0; i < calls.length; i += 100) parts.push(calls.slice(i, i + 100));
        return (await Promise.all(parts.map(chunk))).flat();
      },
      get url() { return chosen; }
    };
  }

  async function discover(session, pairs) {
    const req = [], meta = [];
    for (const [x, y] of pairs) {
      req.push(call(C.pulsexV2Factory, "getPair", [T[x].address, T[y].address]));
      meta.push({ x, y, kind: "V2", label: "PulseX V2" });
      for (const fee of C.v3Fees) {
        req.push(call(C.libertyFactory, "getPool", [T[x].address, T[y].address, fee]));
        meta.push({ x, y, kind: "V3", label: "LibertySwap V3" });
      }
    }
    const found = await session.batch(req);
    const pools = [];
    found.forEach((r, i) => { const p = addr(val(r)); if (p) pools.push({ ...meta[i], pool: p }); });
    const reads = [];
    for (const p of pools) {
      reads.push(
        call(T[p.x].address, "balanceOf", [p.pool]),
        call(T[p.y].address, "balanceOf", [p.pool]),
        call(p.pool, p.kind === "V2" ? "getReserves" : "slot0"),
        call(p.pool, p.kind === "V2" ? "token0" : "liquidity")
      );
    }
    const data = await session.batch(reads);
    const out = [];
    pools.forEach((p, i) => {
      const [bx, by, state, extra] = data.slice(i * 4, i * 4 + 4);
      const xFirst = low(T[p.x].address) < low(T[p.y].address);
      let rx = units(val(bx), T[p.x].decimals), ry = units(val(by), T[p.y].decimals);
      let rate;
      if (p.kind === "V2") {
        const r0 = units(val(state, 0), xFirst ? T[p.x].decimals : T[p.y].decimals);
        const r1 = units(val(state, 1), xFirst ? T[p.y].decimals : T[p.x].decimals);
        rx = xFirst ? r0 : r1;
        ry = xFirst ? r1 : r0;
        rate = ry / rx;
      } else {
        const sq = val(state);
        const liq = val(extra);
        if (!sq || !liq) return;
        const r01 = (Number(sq) / 2 ** 96) ** 2;
        const dx = T[p.x].decimals, dy = T[p.y].decimals;
        rate = xFirst ? r01 * 10 ** (dx - dy) : (1 / r01) * 10 ** (dx - dy);
      }
      if (positive(rx) && positive(ry) && positive(rate)) out.push({ ...p, rate, rx, ry });
    });
    return out;
  }

  function reverse(p) {
    return { ...p, x: p.y, y: p.x, rx: p.ry, ry: p.rx, rate: 1 / p.rate };
  }
  function orient(pool, symbol) {
    if (pool.x === symbol) return pool;
    if (pool.y === symbol) return reverse(pool);
    return null;
  }
  function best(candidates) {
    return candidates.filter(c => c && positive(c.price) && positive(c.depth))
      .sort((a, b) => b.depth - a.depth)[0] || null;
  }
  function candidate(pool, token, quotes, routeLimit = Infinity) {
    const p = orient(pool, token);
    if (!p || !quotes[p.y]) return null;
    const q = quotes[p.y];
    const price = p.rate * q.price;
    const depth = Math.min(p.ry * q.price + p.rx * price, routeLimit);
    return {
      price, depth, pool: p.pool, quote: p.y, source: "on-chain",
      label: p.label + " · " + token + "/" + p.y + (q.route && !["DAI"].includes(p.y) ? q.route : "")
    };
  }

  async function onchainPrices(session) {
    const pairs = [];
    for (const t of MAIN) for (const q of QUOTES) pairs.push([t, q]);
    pairs.push(["pDAI", "DAI"], ["WPLS", "DAI"], ["WPLS", "pDAI"]);
    if (C.includeCrossPools) {
      for (let i = 0; i < MAIN.length; i++)
        for (let j = i + 1; j < MAIN.length; j++) pairs.push([MAIN[i], MAIN[j]]);
    }
    const pools = await discover(session, pairs);
    const direct = pools.filter(p => QUOTES.includes(p.y));
    const quotes = { DAI: { price: 1, source: "on-chain" } };
    quotes.pDAI = best(pools.map(p => candidate(p, "pDAI", { DAI: quotes.DAI })));
    quotes.WPLS = best(pools.map(p => candidate(p, "WPLS", quotes)));
    if (!quotes.pDAI && quotes.WPLS) quotes.pDAI = best(pools.map(p => candidate(p, "pDAI", { WPLS: quotes.WPLS })));

    // If base conversion pools are unavailable, obtain only the missing base prices from DexScreener.
    if (!quotes.pDAI || !quotes.WPLS) {
      const missing = ["pDAI", "WPLS"].filter(q => !quotes[q]);
      await Promise.all(missing.map(async q => { try { quotes[q] = await dexPrice(q); } catch {} }));
      if (!quotes.WPLS && quotes.pDAI) quotes.WPLS = best(pools.map(p => candidate(p, "WPLS", { pDAI: quotes.pDAI })));
      if (!quotes.pDAI && quotes.WPLS) quotes.pDAI = best(pools.map(p => candidate(p, "pDAI", { WPLS: quotes.WPLS })));
    }

    const prices = { ...quotes };
    const initial = {};
    for (const t of MAIN) {
      initial[t] = best(direct.map(p => candidate(p, t, quotes)));
      if (initial[t]) prices[t] = initial[t];
    }
    if (C.includeCrossPools) {
      for (const t of MAIN) {
        const list = direct.map(p => candidate(p, t, quotes));
        for (const via of MAIN) {
          if (via === t || !initial[via]) continue;
          for (const p of pools) {
            const o = orient(p, t);
            if (!o || o.y !== via) continue;
            const c = candidate(p, t, { [via]: initial[via] }, initial[via].depth);
            if (c) {
              c.label = o.label + " · " + t + "/" + via + " → " + initial[via].quote;
              list.push(c);
            }
          }
        }
        const chosen = best(list);
        if (chosen) prices[t] = chosen;
      }
    }
    return prices;
  }

  function dexEntry(p, symbolAddress, depthsOnly = false) {
    if (!p || (p.chainId && p.chainId !== "pulsechain")) return null;
    const base = low(p.baseToken && p.baseToken.address);
    const quote = low(p.quoteToken && p.quoteToken.address);
    let price = Number(p.priceUsd);
    if (base !== low(symbolAddress)) {
      if (quote !== low(symbolAddress)) return null;
      const native = Number(p.priceNative);
      price = positive(price) && positive(native) ? price / native : NaN;
    }
    if (!positive(price)) return null;
    return {
      price, depth: Number(p.liquidity && p.liquidity.usd) || 0,
      pool: p.pairAddress, source: "DexScreener", label: "DexScreener"
    };
  }
  function dexBest(list, address) {
    const entries = (list || []).map(p => dexEntry(p, address)).filter(Boolean);
    entries.sort((a, b) => b.depth - a.depth);
    return entries[0] || null;
  }
  async function dexPrice(symbol, addressOverride) {
    const address = addressOverride || T[symbol].address;
    const d = await timedFetch("https://api.dexscreener.com/token-pairs/v1/pulsechain/" + address);
    const result = dexBest(Array.isArray(d) ? d : d.pairs, address);
    if (!result) throw new Error("No DexScreener price");
    return result;
  }

  const symbolOf = (a) => Object.keys(T).find(k => low(T[k].address) === low(a)) || null;

  async function readCycle(session) {
    if (!C.zodiacAddress) return { index: 0, stage: "prelaunch", minted: 0 };
    if (!valid(C.zodiacAddress)) throw new Error("Invalid ZODIAC address");
    const configured = C.zodiacAddress;
    const code = await session.request("eth_getCode", [configured, "latest"]);
    if (!code || code === "0x") throw new Error("ZODIAC contract not found");
    let system = configured, token = configured;
    const links = await session.batch([call(configured, "zodiac"), call(configured, "system")]);
    const linkedToken = addr(val(links[0])), linkedSystem = addr(val(links[1]));
    if (linkedToken) token = linkedToken;
    else if (linkedSystem) system = linkedSystem;

    const names = C.cycleView === "auto" ? ["currentCycle", "getCurrentCycle", "cycle"] :
      (C.cycleView && C.cycleView !== "none" ? [C.cycleView] : []);
    const contracts = [...new Set([system, token])];
    const req = [], meta = [];
    for (const ct of contracts) for (const name of [...names, "totalMinted", "totalSupply", "decimals"]) {
      req.push(call(ct, name)); meta.push({ ct, name });
    }
    const res = await session.batch(req);
    const get = (ct, name) => {
      const i = meta.findIndex(m => m.ct === ct && m.name === name);
      if (i < 0 || !res[i] || res[i] === "0x" || res[i].length !== 66) return null;
      return val(res[i]);
    };
    let decimals = get(token, "decimals");
    if (decimals === null) decimals = 18n;
    const dec = Number(decimals);
    let minted = null;
    const totalMinted = get(system, "totalMinted") ?? get(token, "totalMinted");
    if (totalMinted !== null) {
      // ZodiacSystem.totalMinted counts whole tokens.
      minted = C.totalMintedInWei ? units(totalMinted, dec) : Number(totalMinted);
    }
    if (minted === null) {
      const supply = get(token, "totalSupply") ?? get(system, "totalSupply");
      if (supply !== null) minted = units(supply, dec);
    }

    let index = null;
    for (const name of names) {
      for (const ct of contracts) {
        const v = get(ct, name);
        if (v === null) continue;
        const raw = Number(v);
        let base = C.cycleViewIndexBase;
        if (base === "auto") {
          if (raw === 0) base = 0;
          else if (raw === C.cycleCount || raw === C.cycleCount + 1) base = 1;
          else if (minted !== null) {
            const expected = Math.floor(minted / C.perCycle);
            if (raw === expected) base = 0;
            else if (raw === expected + 1) base = 1;
            else base = 1;
          } else base = 1;
        }
        const k = raw - base;
        if (k >= 0 && k <= C.cycleCount) { index = k; break; }
        if (raw === C.cycleCount + 1) { index = C.cycleCount; break; }
      }
      if (index !== null) break;
    }
    if (index === null && minted !== null) index = Math.floor(minted / C.perCycle);
    if (index === null || !Number.isFinite(index)) throw new Error("Unable to read ZODIAC cycle");
    const soldOut = index >= C.cycleCount || (minted !== null && minted >= C.maxSupply);
    return {
      index: Math.max(0, Math.min(C.cycleCount - 1, index)),
      stage: soldOut ? "soldout" : "live",
      minted, token, system, decimals: dec
    };
  }

  async function readMarket(session, prices, state) {
    const pair = C.marketPairAddress;
    if (!pair) return { status: "none" };
    if (!valid(pair)) return { status: "unavailable" };
    try {
      const r = await session.batch([
        call(pair, "token0"), call(pair, "token1"), call(pair, "getReserves"),
        call(pair, "slot0"), call(pair, "liquidity")
      ]);
      const tokens = [addr(val(r[0])), addr(val(r[1]))];
      if (!tokens[0] || !tokens[1]) throw new Error("Market pair unavailable");
      let zi = tokens.findIndex(t => low(t) === low(state && state.token));
      if (zi < 0) {
        const k0 = symbolOf(tokens[0]), k1 = symbolOf(tokens[1]);
        if (k0 && !k1) zi = 1;
        else if (k1 && !k0) zi = 0;
      }
      if (zi < 0) throw new Error("Unknown market pair");
      const qi = 1 - zi;
      const q = symbolOf(tokens[qi]);
      if (!q || !prices[q]) throw new Error("Unknown market quote");
      const dr = await session.batch([call(tokens[zi], "decimals")]);
      const zdv = val(dr[0]);
      const zd = zdv === null ? 18 : Number(zdv);
      const decs = [];
      decs[zi] = zd; decs[qi] = T[q].decimals;
      let ratio01;
      if (r[2] && r[2] !== "0x") {
        const a = units(val(r[2], 0), decs[0]), b = units(val(r[2], 1), decs[1]);
        if (!positive(a) || !positive(b)) throw new Error("Empty market pool");
        ratio01 = b / a;
      } else {
        const sq = val(r[3]), liq = val(r[4]);
        if (!sq || !liq) throw new Error("Empty market pool");
        ratio01 = (Number(sq) / 2 ** 96) ** 2 * 10 ** (decs[0] - decs[1]);
      }
      const rate = zi === 0 ? ratio01 : 1 / ratio01;
      const price = rate * prices[q].price;
      if (!positive(price)) throw new Error("Invalid market price");
      return { status: "live", price, source: "on-chain" };
    } catch {
      try {
        const d = await timedFetch("https://api.dexscreener.com/latest/dex/pairs/pulsechain/" + pair);
        const list = d.pairs || (d.pair ? [d.pair] : []);
        const p = list.find(x => low(x.pairAddress) === low(pair));
        if (!p) throw new Error("No market data");
        let za = state && state.token;
        if (!za || (low(za) !== low(p.baseToken.address) && low(za) !== low(p.quoteToken.address))) {
          if (!symbolOf(p.baseToken.address) && symbolOf(p.quoteToken.address)) za = p.baseToken.address;
          else if (!symbolOf(p.quoteToken.address) && symbolOf(p.baseToken.address)) za = p.quoteToken.address;
        }
        const e = za && dexEntry(p, za);
        if (!e) throw new Error("No market data");
        return { status: "live", price: e.price, source: "DexScreener" };
      } catch { return { status: "unavailable" }; }
    }
  }

  function usd(n) {
    if (!Number.isFinite(n)) return "—";
    if (n === 0) return "$0";
    const sign = n < 0 ? "-" : "";
    const a = Math.abs(n);
    if (a >= 1) return sign + "$" + a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const decimals = Math.min(18, Math.max(4, 3 - Math.floor(Math.log10(a))));
    return sign + "$" + a.toFixed(decimals);
  }
  const num = n => Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "—";
  const mult = n => positive(n) || n === 0 ? (n > 1 && n < 1.005 ? n.toFixed(3) : n.toFixed(2)) + "x" : "—";
  const set = (id, text) => { $(id).textContent = text; };

  function marketMessage(id, title, detail, type) {
    const el = $(id);
    el.replaceChildren();
    const h = document.createElement("strong");
    h.textContent = title;
    const p = document.createElement("span");
    p.textContent = detail;
    el.append(h, p);
    el.className = "decision " + (type || "");
  }

  function render(state, prices, market) {
    const ready = MAIN.every(t => prices[t] && positive(prices[t].price));
    const a = prices.AQI && prices.AQI.price;
    const rewards = Object.entries(C.payout);
    const payout = rewards.every(([t]) => prices[t] && positive(prices[t].price))
      ? rewards.reduce((sum, [t, q]) => sum + q * prices[t].price, 0) : NaN;
    const cycleKnown = !!state;
    const st = state || { index: 0, stage: "unknown" };
    const c = cycles[st.index];
    const cost = positive(a) ? c.cost * a : NaN;
    const ratio = payout / cost;

    set("cycleValue", cycleKnown ? (st.stage === "soldout" ? "All cycles complete" : "Cycle " + (st.index + 1) + " / " + C.cycleCount) : "Unavailable");
    set("cycleSub", !cycleKnown ? "Could not read the ZODIAC contract" :
      st.stage === "prelaunch" ? "Opening cycle · ZODIAC is not live yet" :
      st.stage === "soldout" ? "All " + num(C.maxSupply) + " ZODIAC have been mined" :
      num(st.minted) + " of " + num(C.maxSupply) + " ZODIAC mined");
    set("costAqi", cycleKnown ? num(c.cost) + " AQI" : "—");
    set("costUsd", cycleKnown ? usd(cost) + " per ZODIAC" : "—");
    set("payoutValue", usd(payout));
    set("payoutSub", cycleKnown && Number.isFinite(ratio) ? mult(ratio) + " the cost of mining" : "Combined value of all three rewards");
    set("multipleValue", cycleKnown && Number.isFinite(ratio) ? mult(ratio) : "—");
    const net = payout - cost;
    set("multipleSub", cycleKnown && Number.isFinite(net) ? (net >= 0 ? "+" : "") + usd(net) + " net per ZODIAC before gas" : "—");

    set("aqiPrice", positive(a) ? usd(a) : "—");
    const sig = $("signal");
    if (!cycleKnown || !ready) {
      sig.className = "signal neutral";
      set("signalTitle", !cycleKnown ? "Cycle data unavailable" : "Live prices unavailable");
      set("signalSub", "The indicator will try again automatically.");
    } else if (st.stage === "soldout") {
      sig.className = "signal neutral";
      set("signalTitle", "MINED OUT: all 2,222 ZODIAC");
      set("signalSub", "All 22 mining cycles are complete.");
    } else if (payout > cost) {
      sig.className = "signal good";
      set("signalTitle", "MINE NOW: " + mult(ratio) + " profit");
      set("signalSub", "Burn " + usd(cost) + " in AQI for " + usd(payout) + " in rewards at current prices." +
        (st.stage === "prelaunch" ? " Preview for cycle 1; mining opens when ZODIAC launches." : ""));
    } else {
      sig.className = "signal bad";
      set("signalTitle", "WAIT: mining not profitable");
      set("signalSub", "The current reward value is not higher than the AQI cost." +
        (st.stage === "prelaunch" ? " Preview for cycle 1; ZODIAC is not live yet." : ""));
    }

    for (const [t, q] of rewards) {
      const p = prices[t] && prices[t].price;
      set("reward-" + t, positive(p) ? usd(q * p) : "—");
      set("unit-" + t, positive(p) ? usd(p) + " per " + t : "Price unavailable");
      const bar = $("bar-" + t);
      bar.style.width = positive(p) && positive(payout) ? (q * p / payout * 100).toFixed(1) + "%" : "0%";
    }
    set("breakAqi", cycleKnown && positive(payout) ? usd(payout / c.cost) : "—");
    set("breakBasket", cycleKnown ? usd(cost) : "—");
    set("breakAqiNow", positive(a) ? "Current AQI price: " + usd(a) : "Current AQI price unavailable");
    set("breakBasketNow", positive(payout) ? "Current reward basket: " + usd(payout) : "Current reward basket unavailable");

    const body = $("cycleRows");
    body.replaceChildren();
    let cumulative = 0;
    for (const row of cycles) {
      cumulative += row.cost * (row.end - row.start + 1);
      const tr = document.createElement("tr");
      const completed = cycleKnown && (st.stage === "soldout" || row.index < st.index);
      const current = cycleKnown && !completed && row.index === st.index;
      if (current) { tr.className = "current"; tr.setAttribute("aria-current", "step"); }
      if (completed) tr.className = "completed";
      const rc = positive(a) ? row.cost * a : NaN;
      const rm = payout / rc;
      const values = [
        String(row.index + 1),
        num(row.start) + "–" + num(row.end),
        num(row.cost),
        usd(rc),
        Number.isFinite(rm) && positive(rc) ? mult(rm) : "—",
        num(cumulative)
      ];
      values.forEach((v, i) => {
        const td = document.createElement("td");
        td.textContent = v;
        if (i === 4 && Number.isFinite(rm)) td.className = payout > rc ? "positive" : "negative";
        tr.appendChild(td);
      });
      const td = document.createElement("td");
      const badge = document.createElement("span");
      const profitText = Number.isFinite(rm) && positive(rc) ? (payout > rc ? "Profitable" : "Not profitable") : "No price";
      badge.className = "status " + (current ? "active" : completed ? "done" : "");
      badge.textContent = !cycleKnown ? "Unknown" : completed ? "Completed" : current ? "Current · " + profitText : "Upcoming · " + profitText;
      td.appendChild(badge);
      tr.appendChild(td);
      body.appendChild(tr);
    }
    set("totalBurn", num(cumulative) + " AQI");
    const index = st.index;
    set("progressFill", "");
    $("progressFill").style.width = cycleKnown ? (st.stage === "soldout" ? 100 : (st.minted || 0) / C.maxSupply * 100) + "%" : "0%";
    set("progressText", !cycleKnown ? "" : st.stage === "prelaunch" ? "22 cycles · 101 ZODIAC each · First come, first served" :
      num(st.minted || index * C.perCycle) + " / " + num(C.maxSupply) + " mined");

    set("marketPrice", market.status === "live" ? usd(market.price) : "—");
    set("marketMint", cycleKnown ? usd(cost) : "—");
    set("marketBurn", usd(payout));
    if (market.status !== "live") {
      const title = market.status === "none" ? "No ZODIAC market pool yet" : "Market price unavailable";
      const detail = market.status === "none" ? "The comparison will appear here when a ZODIAC market pool is added." : "The indicator will try again automatically.";
      marketMessage("buyDecision", title, detail, "");
      marketMessage("exitDecision", market.status === "none" ? "Burn value shown for comparison" : "Burn vs. sell unavailable",
        positive(payout) ? "Burning 1 ZODIAC pays " + usd(payout) + " in rewards after the 30-day wait." : detail, "");
    } else {
      const mp = market.price;
      if (st.stage === "soldout" && cycleKnown) {
        marketMessage("buyDecision", "Buy on market", "Mining is complete. ZODIAC is " + usd(mp) + " on the market.", "good");
      } else if (!cycleKnown || !positive(cost)) {
        marketMessage("buyDecision", "Comparison unavailable", "Waiting for the current mining cost.", "");
      } else if (Math.abs(mp - cost) <= Math.max(mp, cost) * 1e-9) {
        marketMessage("buyDecision", "Same price to mine or buy", "Both cost " + usd(cost) + ".", "");
      } else if (cost < mp) {
        marketMessage("buyDecision", "Cheaper to mine", "Mining saves " + usd(mp - cost) + " per ZODIAC compared with the market.", "good");
      } else {
        marketMessage("buyDecision", "Cheaper to buy ZODIAC", "Buying ZODIAC saves " + usd(cost - mp) + " compared with mining.", "good");
      }
      if (!positive(payout)) marketMessage("exitDecision", "Burn vs. sell unavailable", "Waiting for reward prices.", "");
      else if (Math.abs(mp - payout) <= Math.max(mp, payout) * 1e-9)
        marketMessage("exitDecision", "Burn and market values are equal", "Both are worth " + usd(mp) + ".", "");
      else if (payout > mp)
        marketMessage("exitDecision", "Burn for rewards", "Rewards are worth " + usd(payout - mp) + " more than selling ZODIAC. Available 30 days after minting.", "good");
      else
        marketMessage("exitDecision", "Sell on market", "Selling ZODIAC for " + usd(mp) + " returns " + usd(mp - payout) + " more than burning it for rewards.", "gold");
    }

    const sources = $("sources");
    sources.replaceChildren();
    for (const t of MAIN) {
      const div = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = t + ": ";
      div.append(strong, document.createTextNode(prices[t] ? usd(prices[t].price) + " · " + prices[t].label :
        "Price unavailable"));
      sources.appendChild(div);
    }
    const usedFallback = MAIN.some(t => prices[t] && (prices[t].source === "DexScreener"));
    set("sourceBadge", !MAIN.some(t => prices[t]) ? "Prices unavailable" : usedFallback ? "Includes DexScreener fallback" : "Live on-chain prices");
  }

  async function refresh() {
    if (busy) { pending = true; return; }
    busy = true;
    $("refreshBtn").disabled = true;
    lastRpc = null;
    try {
      const session = makeSession(activeRpc);
      const [priceResult, cycleResult] = await Promise.allSettled([onchainPrices(session), readCycle(session)]);
      const prices = priceResult.status === "fulfilled" ? priceResult.value : {};
      let state = cycleResult.status === "fulfilled" ? cycleResult.value : null;
      await Promise.all(MAIN.filter(t => !prices[t] || !positive(prices[t].price)).map(async t => {
        try { prices[t] = await dexPrice(t); } catch {}
      }));
      const market = await readMarket(session, prices, state);
      render(state, prices, market);
      const now = new Date().toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", second: "2-digit" });
      set("updated", "Updated " + now + " ET · Auto-refreshes every 60 seconds");
      const rpcStatus = $("rpcStatus");
      rpcStatus.textContent = session.url ? (session.url === activeRpc ? "PulseChain connected" : "Connected via fallback RPC") : "RPC unavailable · DexScreener fallback";
      rpcStatus.style.color = session.url ? "var(--green)" : "var(--gold)";
    } catch (e) {
      console.error(e);
      render(null, {}, { status: "unavailable" });
      set("updated", "Update failed · Retrying automatically every 60 seconds");
    } finally {
      busy = false;
      $("refreshBtn").disabled = false;
      if (pending) { pending = false; refresh(); }
    }
  }

  function changeRpc(v) {
    activeRpc = v;
    $("rpcInput").value = v;
    storageSet(v);
    refresh();
  }
  $("rpcInput").value = activeRpc;
  function saveRpc() {
    const v = $("rpcInput").value.trim();
    try {
      const u = new URL(v);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    } catch {
      $("rpcStatus").textContent = "Enter a valid HTTP or HTTPS RPC URL";
      $("rpcStatus").style.color = "var(--red)";
      return;
    }
    changeRpc(v);
  }
  $("rpcSaveBtn").addEventListener("click", saveRpc);
  $("rpcInput").addEventListener("keydown", e => { if (e.key === "Enter") saveRpc(); });
  $("rpcLocalBtn").addEventListener("click", () => changeRpc("http://127.0.0.1:8545"));
  $("rpcResetBtn").addEventListener("click", () => {
    storageSet("");
    activeRpc = C.defaultRpcs[0];
    $("rpcInput").value = activeRpc;
    refresh();
  });
  $("refreshBtn").addEventListener("click", refresh);
  window.addEventListener("storage", e => {
    if (e.key === "aqi_rpc") {
      activeRpc = e.newValue || C.defaultRpcs[0];
      $("rpcInput").value = activeRpc;
      refresh();
    }
  });

  render({ index: 0, stage: C.zodiacAddress ? "unknown" : "prelaunch", minted: 0 }, {}, { status: C.marketPairAddress ? "unavailable" : "none" });
  if (C.zodiacAddress) {
    set("cycleValue", "Loading…");
    set("cycleSub", "Reading the ZODIAC contract");
  }
  $("signal").className = "signal neutral";
  set("signalTitle", "Reading live prices…");
  set("signalSub", "Comparing the AQI mining cost with the reward basket.");
  refresh();
  setInterval(refresh, C.refreshMs);
})();
