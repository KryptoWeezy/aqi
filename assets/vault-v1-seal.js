(function () {
  const V = "0x4f54261DA7EDbB1A3DA06746aF9602bF129d5f95";
  const managers = [
    { name: "LibertySwap V3", address: "0x19b1347900840e7a299F339868881750918FAD91" },
    { name: "9mm V3", address: "0xCC05bf158202b4F461Ede8843d76dcd7Bbad07f2" }
  ];
  const tokenData = [
    ["WPLS","0xA1077a294dDE1B09bB078844df40758a5D0f9a27"],
    ["PLSX","0x95B303987A60C71504D99Aa1b13B4DA07b0790ab"],
    ["INC","0x2fa878Ab3F87CC1C9737Fc071108F904c0B0C95d"],
    ["pHEX","0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39"],
    ["pDAI","0x6B175474E89094C44Da98b954EedeAC495271d0F"],
    ["PRVX","0xF6f8Db0aBa00007681F8fAF16A0FDa1c9B030b11"],
    ["PCOCK","0xc10A4Ed9b4042222d69ff0B374eddd47ed90fC1F"],
    ["pMINT","0xFf640cBd35A618Df1348D861B5e47f7eaB05b422"],
    ["CV","0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa"],
    ["FUSER","0x2E4F88000eEbc128A2747064fE8b082e992d91fb"],
    ["DC","0x4eeb84fa06ee587B77359F322C449fE5198F8ADB"],
    ["MC","0x2ba46688cA3D83cBfe7a5e1572Fc55EE724651f2"],
    ["pCOIN","0x2c9f07A58F8B4b42339a4398e2Ac9c29074BA802"],
    ["MINTER","0x50E40a777ba7dd8B57f12BB8531dD999BDeb5bA1"]
  ];
  const tokens = tokenData.map(function (t) { return { name: t[0], address: t[1] }; });
  const rpcs = ["https://rpc.pulsechain.com", "https://rpc-pulsechain.g4mm4.io", "https://pulsechain-rpc.publicnode.com"];
  const SEALED = "Sealed — new positions blocked on-chain. The owner key could technically re-enable this; the project commits never to.";
  let active = rpcs[0], state = null, account = "", busy = false, readSeq = 0;

  async function rpc(method, params) {
    let last;
    for (const url of [active].concat(rpcs.filter(function (u) { return u !== active; }))) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(function () { controller.abort(); }, 12000);
        let j;
        try {
          const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params }), signal: controller.signal });
          if (!r.ok) throw new Error("HTTP " + r.status);
          j = await r.json();
        } finally { clearTimeout(timer); }
        if (j.error) throw new Error(j.error.message || "RPC error");
        active = url;
        return j.result;
      } catch (e) { last = e; }
    }
    throw last || new Error("PulseChain RPC unavailable");
  }
  function pad(a) { return a.slice(2).toLowerCase().padStart(64, "0"); }
  async function call(data) {
    const r = await rpc("eth_call", [{ to: V, data: data }, "latest"]);
    if (!r || !/^0x[0-9a-fA-F]{64}$/.test(r)) throw new Error("Unexpected vault response");
    return r;
  }
  async function flag(selector, a) {
    const v = BigInt(await call(selector + pad(a)));
    if (v !== 0n && v !== 1n) throw new Error("Unexpected vault status");
    return v === 1n;
  }

  // Include any manager or token that the owner key may have added later.
  const TM = "0x814618e3576a77bb1d5163c78276bfd26e1ca3d21b90dfcc0e657182697b0435";
  const TT = "0x060be1bc61fc7d9e69441f9f4816c2bc33849c7801f6d65693dcbc2c19bca6a4";
  let lastLogBlock = 0;
  async function discover() {
    try {
      const latest = Number(BigInt(await rpc("eth_blockNumber")));
      const from = lastLogBlock ? lastLogBlock + 1 : 28410683;
      if (from > latest) return true;
      const logs = await rpc("eth_getLogs", [{ address: V, fromBlock: "0x" + from.toString(16), toBlock: "0x" + latest.toString(16), topics: [[TM, TT]] }]);
      for (const l of logs) {
        const a = "0x" + l.topics[1].slice(26).toLowerCase();
        const list = l.topics[0].toLowerCase() === TM ? managers : tokens;
        if (!list.some(function (x) { return x.address.toLowerCase() === a; })) list.push({ name: l.topics[0].toLowerCase() === TM ? "Other position manager" : "Other pair token", address: a });
      }
      lastLogBlock = latest;
      return true;
    } catch (e) { return false; }
  }

  let discovering = Promise.resolve();
  async function refresh() {
    const seq = ++readSeq;
    try {
      let discovered = false;
      const d = discovering.then(discover, discover);
      discovering = d;
      discovered = await d;
      const [owner, mv, tv] = await Promise.all([
        call("0x8da5cb5b"),
        Promise.all(managers.map(function (m) { return flag("0xbfa94cfa", m.address); })),
        Promise.all(tokens.map(function (t) { return flag("0xee1227b2", t.address); }))
      ]);
      if (seq !== readSeq) return state;
      const next = { owner: "0x" + owner.slice(26), managers: {}, tokens: {}, discovered: discovered || lastLogBlock > 0 };
      managers.slice(0, mv.length).forEach(function (m, i) { next.managers[m.address] = mv[i]; });
      tokens.slice(0, tv.length).forEach(function (t, i) { next.tokens[t.address] = tv[i]; });
      next.sealed = next.discovered && managers.length === mv.length && mv.length > 0 && mv.every(function (x) { return x === false; });
      if (next.discovered) next.sealed = next.sealed && discovered;
      state = next;
    } catch (e) {
      if (seq === readSeq) state = null;
    }
    render();
    return state;
  }

  function el(tag, text, css) {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (css) n.style.cssText = css;
    return n;
  }
  function badge(value) {
    const text = value === true ? "Open" : value === false ? "Sealed ✅" : "Unknown";
    const color = value === false ? "#a7f3d0" : value === true ? "#fde68a" : "#cbd5e1";
    return el("span", text, "display:inline-block;padding:3px 10px;border-radius:999px;font-weight:800;font-size:.82rem;white-space:nowrap;border:1px solid " + color + ";color:" + color + ";");
  }
  function row(item, kind) {
    const r = el("div", undefined, "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;margin:8px 0;border:1px solid rgba(167,139,250,.4);border-radius:12px;background:rgba(5,8,30,.65);");
    const info = el("div", undefined, "min-width:0;overflow-wrap:anywhere;flex:1 1 220px;");
    info.appendChild(el("strong", item.name, "display:block;color:#fff;"));
    const a = el("a", item.address, "color:#68e8f8;font-family:monospace;font-size:.78rem;overflow-wrap:anywhere;");
    a.href = "https://scan.pulsechain.com/address/" + item.address;
    a.target = "_blank"; a.rel = "noopener";
    info.appendChild(a);
    r.appendChild(info);
    const value = state ? (kind === "manager" ? state.managers[item.address] : state.tokens[item.address]) : undefined;
    r.appendChild(badge(value));
    return r;
  }
  function summary(node) {
    node.textContent = "";
    if (!state) {
      node.appendChild(el("strong", "Status unavailable — checking PulseChain…", "color:#cbd5e1;"));
    } else if (state.sealed) {
      node.appendChild(el("strong", "SEALED ✅ ", "color:#a7f3d0;"));
      node.appendChild(document.createTextNode(SEALED));
    } else if (!state.discovered) {
      node.appendChild(el("strong", "Status unavailable — could not check all position managers. Refresh to try again.", "color:#fde68a;"));
    } else {
      const open = managers.filter(function (m) { return state.managers[m.address] !== false; }).length;
      node.appendChild(el("strong", "Open", "color:#fde68a;"));
      node.appendChild(document.createTextNode(" — " + open + " of " + managers.length + " position managers still allow new LP positions."));
    }
  }

  const $ = function (id) { return document.getElementById(id); };
  const seal = $("seal-vault-v1");
  function actions() {
    const list = [];
    managers.forEach(function (m) { list.push({ kind: "manager", item: m, fn: "setAllowedPositionManager", selector: "0x6c4a6c12" }); });
    tokens.forEach(function (t) { list.push({ kind: "token", item: t, fn: "setAllowedPairToken", selector: "0x567d1a3d" }); });
    return list;
  }
  function isOpen(a) {
    if (!state) return true;
    return (a.kind === "manager" ? state.managers[a.item.address] : state.tokens[a.item.address]) !== false;
  }
  function ownerConnected() {
    return !!(state && account && account.toLowerCase() === state.owner.toLowerCase());
  }
  function confirmed() {
    return !!($("sealConfirm1") && $("sealConfirm1").checked && $("sealConfirm2") && $("sealConfirm2").checked);
  }
  function message(t) { if ($("sealMessage")) $("sealMessage").textContent = t; }

  function render() {
    document.querySelectorAll("[data-v1-summary]").forEach(summary);
    document.querySelectorAll("[data-v1-managers]").forEach(function (n) {
      n.textContent = "";
      managers.forEach(function (m) { n.appendChild(row(m, "manager")); });
    });
    document.querySelectorAll("[data-v1-tokens]").forEach(function (n) {
      const left = state ? tokens.filter(function (t) { return state.tokens[t.address] !== false; }).length : null;
      n.textContent = left === null ? "Pair token status unavailable." : left === 0 ? "Pair tokens: all " + tokens.length + " disabled ✅" : "Pair tokens: " + left + " of " + tokens.length + " still enabled. No new position can enter V1 unless its position manager is also enabled.";
    });
    if (!seal) return;
    const allowed = ownerConnected() && confirmed() && !busy && !!state && state.discovered;
    $("sealWallet").textContent = !account ? "Connect the Vault V1 owner wallet on PulseChain (369)." : !state ? "Connected. Waiting for vault status." : ownerConnected() ? "✅ Owner wallet connected." : "Wrong wallet. Connect the Vault V1 owner wallet to continue.";
    const container = $("sealTransactions");
    container.textContent = "";
    actions().forEach(function (a, i) {
      const r = row(a.item, a.kind);
      const code = el("code", a.fn + "(" + a.item.address + ", false)", "flex-basis:100%;font-size:.75rem;color:#d8ccff;overflow-wrap:anywhere;order:3;");
      r.appendChild(code);
      const b = el("button", isOpen(a) || !state ? "Send transaction " + (i + 1) : "✅ Done", "margin:0;");
      b.type = "button"; b.className = "btn btn-sm";
      b.disabled = !allowed || !isOpen(a);
      b.addEventListener("click", function () { run([a]); });
      r.appendChild(b);
      container.appendChild(r);
    });
    const remaining = actions().filter(isOpen).length;
    const all = $("sealAll");
    all.disabled = !allowed || remaining === 0;
    all.textContent = busy ? "Waiting for wallet or confirmation…" : state && remaining === 0 ? "✅ All sealing transactions complete" : "Seal Vault V1 — send " + remaining + " transaction" + (remaining === 1 ? "" : "s");
    $("sealConnect").disabled = busy;
    $("sealConfirm1").disabled = busy;
    $("sealConfirm2").disabled = busy;
  }

  async function connect(request) {
    const eth = window.ethereum;
    if (!eth) throw new Error("No wallet found. Open this page in Internet Money or ZKX Wallet.");
    const accounts = await eth.request({ method: request ? "eth_requestAccounts" : "eth_accounts" });
    account = accounts && accounts[0] ? accounts[0] : "";
    if (request) {
      const chain = await eth.request({ method: "eth_chainId" });
      if (Number(chain) !== 369) {
        await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x171" }] });
        const again = await eth.request({ method: "eth_accounts" });
        account = again && again[0] ? again[0] : "";
      }
    }
  }
  async function requireOwner() {
    await connect(false);
    const chain = await window.ethereum.request({ method: "eth_chainId" });
    if (Number(chain) !== 369) throw new Error("Switch your wallet to PulseChain (369).");
    const owner = "0x" + (await call("0x8da5cb5b")).slice(26);
    if (!account || account.toLowerCase() !== owner.toLowerCase()) throw new Error("Only the Vault V1 owner wallet can seal this vault.");
    if (!confirmed()) throw new Error("Check both confirmation boxes first.");
    return account;
  }
  async function waitReceipt(hash) {
    for (let i = 0; i < 120; i++) {
      try {
        const r = await rpc("eth_getTransactionReceipt", [hash]);
        if (r) {
          if (r.status !== "0x1") throw new Error("Transaction reverted.");
          return r;
        }
      } catch (e) {
        if (e.message === "Transaction reverted.") throw e;
      }
      await new Promise(function (r) { setTimeout(r, 2000); });
    }
    throw new Error("Confirmation is taking longer than expected. Check your wallet before trying again.");
  }
  async function run(list) {
    if (busy) return;
    busy = true; render();
    try {
      for (const a of list) {
        const fresh = await refresh();
        if (!fresh || !fresh.discovered) throw new Error("Could not read the live vault status. No further transaction was sent.");
        const from = await requireOwner();
        const getter = a.kind === "manager" ? "0xbfa94cfa" : "0xee1227b2";
        if (!(await flag(getter, a.item.address))) continue;
        message("Confirm disabling " + a.item.name + " in your wallet…");
        const hash = await window.ethereum.request({ method: "eth_sendTransaction", params: [{ from: from, to: V, value: "0x0", data: a.selector + pad(a.item.address) + "0".repeat(64) }] });
        message("Waiting for " + a.item.name + " transaction confirmation…");
        await waitReceipt(hash);
        // Re-read until the confirming state is visible across RPC providers.
        let latest = await refresh();
        for (let i = 0; i < 5 && (!latest || isOpen(a)); i++) {
          await new Promise(function (r) { setTimeout(r, 2000); });
          latest = await refresh();
        }
        if (!latest || isOpen(a)) throw new Error("Could not confirm that " + a.item.name + " is disabled on-chain.");
        message("✅ " + a.item.name + " disabled on-chain.");
      }
      const end = await refresh();
      if (end && end.sealed && !actions().some(isOpen)) message("✅ All sealing transactions are confirmed on-chain.");
    } catch (e) {
      message(e && e.code === 4001 ? "Transaction cancelled in the wallet. You can resume with the remaining transactions." : "Stopped: " + (e && (e.message || e.reason) || String(e)));
      await refresh();
    } finally {
      busy = false; render();
    }
  }

  function init() {
    const admin = $("v1-admin-template");
    if (admin) {
      document.querySelectorAll("[data-v1-admin]").forEach(function (n) { n.appendChild(admin.content.cloneNode(true)); });
    }
    if (seal) {
      $("sealConnect").addEventListener("click", async function () {
        try { await connect(true); message(""); } catch (e) { message("Connection failed: " + (e.message || e)); }
        await refresh();
      });
      ["sealConfirm1", "sealConfirm2"].forEach(function (id) { $(id).addEventListener("change", render); });
      $("sealAll").addEventListener("click", function () { run(actions()); });
      $("sealRefresh").addEventListener("click", refresh);
      if (window.ethereum && window.ethereum.on) {
        window.ethereum.on("accountsChanged", function (list) {
          account = list && list[0] ? list[0] : "";
          if (!busy) { $("sealConfirm1").checked = false; $("sealConfirm2").checked = false; }
          else { $("sealConfirm1").checked = false; $("sealConfirm2").checked = false; }
          render();
        });
        window.ethereum.on("chainChanged", function () { render(); refresh(); });
      }
      connect(false).then(render).catch(function () {});
    }
    render();
    refresh();
    setInterval(function () { if (!busy && !document.hidden) refresh(); }, 15000);
    window.addEventListener("focus", function () { if (!busy) refresh(); });
    document.addEventListener("visibilitychange", function () { if (!busy && !document.hidden) refresh(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
