(function () {
  "use strict";
  const C = window.AQI_CONFIG;
  if (!C) return;
  const root = document.getElementById("live-fees");
  const low = (s) => String(s).toLowerCase();
  const pad = (n) => BigInt(n).toString(16).padStart(64, "0");
  const addr = (a) => low(a).replace(/^0x/, "").padStart(64, "0");
  const word = (h, i) => {
    const w = String(h || "").slice(2 + i * 64, 2 + (i + 1) * 64);
    if (w.length !== 64) throw new Error("Incomplete RPC response");
    return BigInt("0x" + w);
  };
  const int24 = (h, i) => {
    const v = Number(word(h, i) & 0xffffffn);
    return v >= 0x800000 ? v - 0x1000000 : v;
  };
  const units = (v, d) => Number(v) / Math.pow(10, d);
  const fmt = (n) => {
    if (!Number.isFinite(n)) return "—";
    if (n === 0) return "0";
    if (Math.abs(n) < 0.0001) return n.toPrecision(3);
    return n.toLocaleString("en-US", { maximumFractionDigits: Math.abs(n) >= 100 ? 2 : 4 });
  };
  const money = (n) => "≈ " + fmt(n) + " pDAI";

  function positionAmounts(posHex, slotHex) {
    const lo = int24(posHex, 5), hi = int24(posHex, 6);
    const liq = Number(word(posHex, 7));
    const sqrtP = Number(word(slotHex, 0)) / Math.pow(2, 96);
    const a = Math.pow(1.0001, lo / 2), b = Math.pow(1.0001, hi / 2);
    let amt0 = 0, amt1 = 0;
    if (sqrtP <= a) amt0 = liq * (1 / a - 1 / b);
    else if (sqrtP < b) { amt0 = liq * (1 / sqrtP - 1 / b); amt1 = liq * (sqrtP - a); }
    else amt1 = liq * (b - a);
    const tick = int24(slotHex, 1);
    return { amt0, amt1, sqrtP, liq, inRange: liq > 0 && tick >= lo && tick < hi };
  }
  window.AQITransparency = { positionAmounts };
})();
(function () {
  "use strict";
  const C = window.AQI_CONFIG;
  const root = document.getElementById("live-fees");
  if (!C || !root) return;
  const low = (s) => String(s).toLowerCase();
  const pad = (n) => BigInt(n).toString(16).padStart(64, "0");
  const addr = (a) => low(a).replace(/^0x/, "").padStart(64, "0");
  const word = (h, i) => {
    const w = String(h || "").slice(2 + i * 64, 2 + (i + 1) * 64);
    if (w.length !== 64) throw new Error("Incomplete RPC response");
    return BigInt("0x" + w);
  };
  const units = (v, d) => Number(v) / Math.pow(10, d);
  const fmt = (n) => {
    if (!Number.isFinite(n)) return "—";
    if (n === 0) return "0";
    if (Math.abs(n) < 0.0001) return n.toPrecision(3);
    return n.toLocaleString("en-US", { maximumFractionDigits: Math.abs(n) >= 100 ? 2 : 4 });
  };
  const money = (n) => "≈ " + fmt(n) + " pDAI";
  const positionAmounts = window.AQITransparency.positionAmounts;

  let seq = 0, pending = [], timer = null, busy = false, again = false;
  function endpoints() {
    let active = null;
    try { active = localStorage.getItem("aqi_rpc"); } catch {}
    if (window.AQI_CHAIN) active = window.AQI_CHAIN.activeRpc() || active;
    return [...new Set([active, ...C.defaultRpcs].filter(Boolean))];
  }
  async function post(url, body) {
    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), 15000);
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally { clearTimeout(timeout); }
  }
  async function single(req) {
    let last;
    for (const url of endpoints()) {
      try {
        const j = await post(url, req);
        if (j.error || j.result === undefined) throw new Error(j.error?.message || "RPC error");
        return j.result;
      } catch (e) { last = e; }
    }
    throw last || new Error("RPC unavailable");
  }
  async function send(chunk) {
    let remaining = chunk.slice();
    for (const url of endpoints()) {
      if (!remaining.length) break;
      try {
        const j = await post(url, remaining.map((x) => x.req));
        if (!Array.isArray(j)) throw new Error("Batch unavailable");
        const byId = new Map(j.map((x) => [x.id, x]));
        remaining = remaining.filter((x) => {
          const r = byId.get(x.req.id);
          if (r && !r.error && r.result !== undefined) { x.resolve(r.result); return false; }
          return true;
        });
      } catch {}
    }
    await Promise.all(remaining.map(async (x) => {
      try { x.resolve(await single(x.req)); } catch (e) { x.reject(e); }
    }));
  }
  function rpc(method, params = []) {
    return new Promise((resolve, reject) => {
      pending.push({ req: { jsonrpc: "2.0", id: ++seq, method, params }, resolve, reject });
      if (!timer) timer = setTimeout(() => {
        timer = null;
        const all = pending; pending = [];
        for (let i = 0; i < all.length; i += 40) send(all.slice(i, i + 40));
      }, 8);
    });
  }
  function call(to, data, from) {
    const tx = { to, data };
    if (from) tx.from = from;
    return rpc("eth_call", [tx, "latest"]);
  }
  const balance = (token, holder) => call(token, "0x70a08231" + addr(holder)).then((h) => word(h, 0));
  const vaultRead = (sel, token) => call(C.vaultV1Address, sel + (token ? addr(token) : "")).then((h) => word(h, 0));
  const $ = (id) => document.getElementById(id);
  function text(name, value) {
    document.querySelectorAll('[data-fd="' + name + '"]').forEach((el) => { el.textContent = value; });
  }

  async function supply(positions) {
    const [burns, pools] = await Promise.all([
      Promise.all(C.burnAddresses.map((a) => balance(C.aqi, a))),
      Promise.all(C.allAqiPools.map((p) => balance(C.aqi, p).catch(() => 0n)))
    ]);
    const burned = burns.reduce((s, b) => s + units(b, 18), 0);
    const totalPoolAqi = pools.reduce((s, b) => s + units(b, 18), 0);
    let locked = 0;
    for (const p of positions) locked += low(p.vp.token0) === low(C.aqi) ? p.liq0 : p.liq1;
    return { burned, circulating: Math.max(0, totalPoolAqi - locked) };
  }

  async function load() {
    if (busy) { again = true; return; }
    busy = true;
    const button = $("fdRefresh");
    if (button) button.disabled = true;
    try {
      const MAX128 = "00000000000000000000000000000000ffffffffffffffffffffffffffffffff";
      const allowed = new Set([6076, 6077, 6136, 6137, 6139, 6140, 6142, 6143]);
      const list = C.vaultV1Positions.filter((vp) => allowed.has(vp.tokenId));
      const blockP = rpc("eth_blockNumber");
      const rewardsP = call(C.vaultV1Address, "0xc2b18aa0");
      const countP = vaultRead("0x210ff9bb");
      [blockP, rewardsP, countP].forEach((p) => p.catch(() => {}));

      const positions = await Promise.all(list.map(async (vp) => {
        const collect = "0xfc6f7865" + pad(vp.tokenId) + addr(C.vaultV1Address) + MAX128 + MAX128;
        const [fees, pos, slot] = await Promise.all([
          call(C.libertyNpm, collect, C.vaultV1Address),
          call(C.libertyNpm, "0x99fbab88" + pad(vp.tokenId)),
          call(vp.pool, "0x3850c7bd")
        ]);
        const q = positionAmounts(pos, slot);
        return {
          vp, ...q,
          liq0: q.amt0 / Math.pow(10, vp.dec0),
          liq1: q.amt1 / Math.pow(10, vp.dec1),
          fee0: units(word(fees, 0), vp.dec0),
          fee1: units(word(fees, 1), vp.dec1)
        };
      }));

      const tokens = new Map();
      const uncollected = new Map();
      for (const p of positions) {
        [[p.vp.token0, p.vp.sym0, p.vp.dec0, p.fee0], [p.vp.token1, p.vp.sym1, p.vp.dec1, p.fee1]].forEach(([a, sym, dec, fee]) => {
          const k = low(a);
          tokens.set(k, { address: a, sym, dec });
          uncollected.set(k, (uncollected.get(k) || 0) + fee);
        });
      }

      const [block, rewardsRaw, registered, s] = await Promise.all([blockP, rewardsP, countP, supply(positions)]);
      const offset = Number(word(rewardsRaw, 0)) / 32;
      const n = Number(word(rewardsRaw, offset));
      for (let i = 0; i < n; i++) {
        const a = "0x" + word(rewardsRaw, offset + 1 + i).toString(16).padStart(64, "0").slice(24);
        if (!tokens.has(low(a))) {
          const t = C.tokens.find((x) => low(x.address) === low(a));
          if (t) tokens.set(low(a), { address: a, sym: t.symbol, dec: t.decimals });
        }
      }
      const rows = await Promise.all([...tokens.values()].map(async (t) => {
        const [collected, claimed] = await Promise.all([
          vaultRead("0x9c4ea869", t.address),
          vaultRead("0x3dd6d533", t.address)
        ]);
        return { ...t, uncollected: uncollected.get(low(t.address)) || 0, collected: units(collected, t.dec), claimed: units(claimed, t.dec) };
      }));
      rows.sort((a, b) => (low(a.address) === low(C.aqi) ? -1 : low(b.address) === low(C.aqi) ? 1 : 0));

      // On-chain spot prices through each pair, anchored to the AQI / pDAI V3 pool.
      const aqi = low(C.aqi);
      const pdai = low(C.tokens.find((t) => t.symbol === "pDAI").address);
      function partnerPerAqi(p) {
        const ratio = p.sqrtP * p.sqrtP * Math.pow(10, p.vp.dec0 - p.vp.dec1);
        if (low(p.vp.token0) === aqi) return { partner: low(p.vp.token1), value: ratio };
        return { partner: low(p.vp.token0), value: ratio ? 1 / ratio : 0 };
      }
      const anchor = positions.find((p) => low(p.vp.token0) === pdai || low(p.vp.token1) === pdai);
      const aqiPrice = anchor ? partnerPerAqi(anchor).value : 0;
      const prices = new Map([[aqi, aqiPrice], [pdai, 1]]);
      for (const p of positions) {
        const x = partnerPerAqi(p);
        if (!prices.has(x.partner)) prices.set(x.partner, x.value ? aqiPrice / x.value : NaN);
      }
      const value = (a, amount) => amount === 0 ? 0 : amount * (prices.get(low(a)) ?? NaN);
      const sum = (fn, arr) => arr.reduce((s2, x) => s2 + fn(x), 0);
      const uncolValue = sum((r) => value(r.address, r.uncollected), rows);
      const colValue = sum((r) => value(r.address, r.collected), rows);
      const claimValue = sum((r) => value(r.address, r.claimed), rows);
      const liquidity = positions.map((p) => ({ ...p, value: value(p.vp.token0, p.liq0) + value(p.vp.token1, p.liq1) }));
      const liqValue = sum((p) => p.value, liquidity);
      const lockedAqi = sum((p) => low(p.vp.token0) === aqi ? p.liq0 : p.liq1, positions);

      text("liquidity", money(liqValue));
      text("liquiditySub", fmt(lockedAqi) + " AQI + paired tokens · " + positions.length + " positions");
      text("generated", money(uncolValue + colValue));
      text("uncollected", money(uncolValue));
      text("collected", money(colValue));
      text("claimed", rows.some((r) => r.claimed > 0) ? money(claimValue) : "0 claimed so far");
      text("burned", fmt(s.burned) + " AQI");
      text("circulating", fmt(s.circulating) + " AQI");

      const cell = (label, content) => '<td data-label="' + label + '"><span>' + content + "</span></td>";
      if ($("fdPositions")) {
        $("fdPositions").innerHTML = liquidity.map((p) =>
          '<tr><th scope="row">' + p.vp.pair + "<small>#" + p.vp.tokenId + " · " +
          (p.inRange ? '<span class="fd-live">In range</span>' : '<span class="fd-out">Out of range</span>') +
          "</small></th>" +
          cell("Locked liquidity", fmt(p.liq0) + " " + p.vp.sym0 + "<br>" + fmt(p.liq1) + " " + p.vp.sym1) +
          cell("Estimated value", "<strong>" + money(p.value) + "</strong>") +
          cell("Uncollected fees", fmt(p.fee0) + " " + p.vp.sym0 + "<br>" + fmt(p.fee1) + " " + p.vp.sym1) +
          "</tr>").join("");
      }
      if ($("fdTokens")) {
        $("fdTokens").innerHTML = rows.map((r) =>
          '<tr><th scope="row">' + r.sym + "</th>" +
          cell("Uncollected", fmt(r.uncollected) + " " + r.sym) +
          cell("Collected", fmt(r.collected) + " " + r.sym) +
          cell("Total fees", "<strong>" + fmt(r.uncollected + r.collected) + " " + r.sym + "</strong>") +
          cell("Claimed", fmt(r.claimed) + " " + r.sym) +
          "</tr>").join("");
      }
      const time = new Date().toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
      text("status", "● Live from PulseChain #" + parseInt(block, 16).toLocaleString("en-US") + " · " + Number(registered) + " .aqi names registered with Vault V1 · " + time + " ET");
      root.dataset.state = "ready";

      if (root.dataset.mode === "full" && aqiPrice > 0) {
        fetch("https://api.dexscreener.com/latest/dex/tokens/" + C.aqi)
          .then((r) => r.json())
          .then((d) => {
            const ps = (d.pairs || []).filter((p) => p.chainId === "pulsechain" && Number(p.priceUsd) > 0);
            ps.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
            if (ps[0] && root.dataset.state === "ready") {
              const usd = liqValue / aqiPrice * Number(ps[0].priceUsd);
              text("liquiditySub", fmt(lockedAqi) + " AQI + paired tokens · ≈ $" + fmt(usd) + " USD (DexScreener)");
            }
          }).catch(() => {});
      }
    } catch (e) {
      console.error(e);
      root.dataset.state = "error";
      text("status", "Live data could not be fully loaded. Use Refresh to try again.");
      document.querySelectorAll("[data-fd]").forEach((el) => {
        if (el.dataset.fd !== "status") el.textContent = "Unavailable";
      });
      ["fdPositions", "fdTokens"].forEach((id) => {
        if ($(id)) $(id).innerHTML = '<tr><td colspan="5">Live data unavailable. Refresh to retry.</td></tr>';
      });
    } finally {
      busy = false;
      if (button) button.disabled = false;
      if (again) { again = false; load(); }
    }
  }

  function init() {
    $("fdRefresh")?.addEventListener("click", load);
    load();
    setInterval(() => { if (!document.hidden) load(); }, 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  window.addEventListener("aqi:refresh", load);
})();
