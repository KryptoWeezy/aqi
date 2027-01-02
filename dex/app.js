// Aquarian Innovation (AQI) All-in-One App — DEX, Vault, Portfolio & Light RPC
(function () {
  const C = window.AQI_CONFIG;
  const $ = (id) => document.getElementById(id);
  const fmt = (n, d = 2) => {
    if (!Number.isFinite(n)) return "—";
    if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return n.toLocaleString("en-US", { maximumFractionDigits: d });
    if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: Math.min(d, 4) });
    if (n === 0) return "0";
    return n.toPrecision(4);
  };
  const fmtExact = (n) => Number.isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";
  const shortAddr = (a) => a ? a.slice(0, 6) + "…" + a.slice(-4) : "";

  function toast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = "none"; }, 3400);
  }
  window.copyText = async (txt, label = "Copied!") => {
    try { await navigator.clipboard.writeText(txt); toast(label); }
    catch { toast("Copy: " + txt); }
  };

  // State
  let activeRpc = localStorage.getItem("aqi_rpc") || C.defaultRpcs[0];
  let customRouter = localStorage.getItem("aqi_custom_router") || "";
  let customVaultV2 = localStorage.getItem("aqi_custom_vault_v2") || "";
  let walletAddr = "";
  let direction = "buy"; // "buy" = Token -> AQI, "sell" = AQI -> Token
  let selectedSym = "pDAI";

  function getRouterAddr() { return (C.routerAddress || customRouter || "").trim(); }
  function getVaultV2Addr() { return (C.vaultV2Address || customVaultV2 || "").trim(); }

  // Lightweight JSON-RPC with automatic fallback
  async function rpcCall(method, params = []) {
    const list = [activeRpc, ...C.defaultRpcs.filter((u) => u !== activeRpc)];
    let lastErr;
    for (const url of list) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })
        });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const j = await res.json();
        if (j.error) throw new Error(j.error.message || "RPC error");
        return j.result;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("RPC unavailable");
  }

  async function ethCall(to, data, from) {
    const callObj = { to, data };
    if (from) callObj.from = from;
    return rpcCall("eth_call", [callObj, "latest"]);
  }

  function padAddr(a) { return a.toLowerCase().replace(/^0x/, "").padStart(64, "0"); }
  function padUint(n) { return BigInt(n).toString(16).padStart(64, "0"); }
  function hexToBig(h) { return h && h !== "0x" ? BigInt(h) : 0n; }
  function toUnits(big, dec = 18) { return Number(big) / Math.pow(10, dec); }

  async function erc20Bal(token, holder) {
    const h = await ethCall(token, "0x70a08231" + padAddr(holder));
    return hexToBig(h);
  }

  // Tabs
  function switchTab(name) {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === "panel-" + name));
  }
  window.switchTab = switchTab;

  // RPC Controls
  function initRpcBar() {
    const inp = $("rpcInput");
    if (inp) inp.value = activeRpc;
    $("rpcSaveBtn")?.addEventListener("click", () => {
      const v = inp.value.trim();
      if (!v) return;
      activeRpc = v;
      localStorage.setItem("aqi_rpc", v);
      toast("RPC saved: " + v);
      refreshAll();
    });
    $("rpcLocalBtn")?.addEventListener("click", () => {
      activeRpc = "http://127.0.0.1:8545";
      if (inp) inp.value = activeRpc;
      localStorage.setItem("aqi_rpc", activeRpc);
      toast("Switched to Light RPC (127.0.0.1:8545)");
      refreshAll();
    });
    $("rpcResetBtn")?.addEventListener("click", () => {
      activeRpc = C.defaultRpcs[0];
      if (inp) inp.value = activeRpc;
      localStorage.setItem("aqi_rpc", activeRpc);
      toast("RPC reset to PulseChain public default");
      refreshAll();
    });
  }

  // Wallet Connect (Internet Money / ZKX / any EIP-1193 injected provider)
  async function connectWallet() {
    if (!window.ethereum) {
      toast("No wallet detected. Open in Internet Money Wallet or ZKX Wallet.");
      return;
    }
    try {
      const accs = await window.ethereum.request({ method: "eth_requestAccounts" });
      walletAddr = accs[0] || "";
      const chainId = await window.ethereum.request({ method: "eth_chainId" });
      if (chainId.toLowerCase() !== C.chainHex) {
        try {
          await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: C.chainHex }] });
        } catch {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{ chainId: C.chainHex, chainName: "PulseChain", nativeCurrency: { name: "PLS", symbol: "PLS", decimals: 18 }, rpcUrls: [activeRpc], blockExplorerUrls: [C.explorer] }]
          });
        }
      }
      const btn = $("connectBtn");
      if (btn) btn.textContent = shortAddr(walletAddr);
      toast("Connected " + shortAddr(walletAddr));
      updateQuote();
    } catch (e) {
      toast("Wallet connect cancelled");
    }
  }

  // Live Stats: Burned AQI, Locked in Vault, Circulating AQI (open pool reserves excl. vault)
  function tickToSqrtPrice(tick) { return Math.pow(1.0001, tick / 2); }
  function signedInt24(hexWord) { const v = parseInt(hexWord, 16); return v >= 0x800000 ? v - 0x1000000 : v; }

  async function loadLiveStats() {
    try {
      const blkHex = await rpcCall("eth_blockNumber");
      if ($("rpcStatus")) $("rpcStatus").textContent = "PulseChain #" + parseInt(blkHex, 16).toLocaleString();

      const burnBals = await Promise.all(C.burnAddresses.map((a) => erc20Bal(C.aqi, a)));
      const burned = burnBals.reduce((acc, b) => acc + toUnits(b, 18), 0);

      const poolBals = await Promise.all(C.allAqiPools.map((p) => erc20Bal(C.aqi, p).catch(() => 0n)));
      const totalPoolAqi = poolBals.reduce((acc, b) => acc + toUnits(b, 18), 0);

      // Compute live AQI inside Vault V1 positions
      let vaultLockedAqi = 0;
      await Promise.all(C.vaultV1Positions.map(async (vp) => {
        try {
          const [posHex, slot0Hex] = await Promise.all([
            ethCall(C.libertyNpm, "0x99fbab88" + padUint(vp.tokenId)),
            ethCall(vp.pool, "0x3850c7bd")
          ]);
          let amt0 = 0, amt1 = 0;
          if (window.AQITransparency) {
            ({ amt0, amt1 } = window.AQITransparency.positionAmounts(posHex, slot0Hex));
          } else {
            const p = posHex.slice(2);
            const s = slot0Hex.slice(2);
            const tickLower = signedInt24(p.slice(5 * 64 + 58, 6 * 64));
            const tickUpper = signedInt24(p.slice(6 * 64 + 58, 7 * 64));
            const liq = Number(BigInt("0x" + p.slice(7 * 64, 8 * 64)));
            const sqrtP = Number(BigInt("0x" + s.slice(0, 64))) / Math.pow(2, 96);
            const sqrtA = tickToSqrtPrice(tickLower);
            const sqrtB = tickToSqrtPrice(tickUpper);

            if (sqrtP <= sqrtA) amt0 = liq * (1 / sqrtA - 1 / sqrtB);
            else if (sqrtP < sqrtB) { amt0 = liq * (1 / sqrtP - 1 / sqrtB); amt1 = liq * (sqrtP - sqrtA); }
            else amt1 = liq * (sqrtB - sqrtA);
          }
          const aqiIs0 = vp.token0.toLowerCase() === C.aqi.toLowerCase();
          vaultLockedAqi += (aqiIs0 ? amt0 : amt1) / 1e18;
        } catch {}
      }));

      const circulating = Math.max(0, totalPoolAqi - vaultLockedAqi);
      if ($("statBurned")) $("statBurned").textContent = fmtExact(burned) + " AQI";
      if ($("statBurnedPct")) $("statBurnedPct").textContent = ((burned / 1e9) * 100).toFixed(2) + "% of 1B total supply";
      if ($("statCirc")) $("statCirc").textContent = fmtExact(circulating) + " AQI";
      if ($("statVault")) $("statVault").textContent = fmtExact(vaultLockedAqi) + " AQI";
    } catch (e) {
      if ($("rpcStatus")) $("rpcStatus").textContent = "RPC error — check endpoint";
    }
  }

  // DEX Swap + Live On-Chain Quotes
  function initDex() {
    const sel = $("tokenSelect");
    if (!sel) return;
    sel.innerHTML = C.tokens.filter((t) => t.v3Pool).map((t) => {
      const tags = t.v3Pool ? "V3" : "Pending LP";
      return `<option value="${t.symbol}">${t.symbol} (${tags})</option>`;
    }).join("");
    sel.value = selectedSym;

    sel.addEventListener("change", () => { selectedSym = sel.value; updateSwapLabels(); updateRouteButtons(); updateQuote(); });
    $("amountIn")?.addEventListener("input", () => updateQuote());
    $("flipBtn")?.addEventListener("click", () => {
      direction = direction === "buy" ? "sell" : "buy";
      updateSwapLabels();
      updateQuote();
    });
    $("swapBtn")?.addEventListener("click", executeSwap);

    // Render approved pairs table
    const tbody = $("pairsTbody");
    if (tbody) {
      tbody.innerHTML = C.tokens.filter((t) => t.v3Pool).map((t) => `
        <tr>
          <td><strong>AQI / ${t.symbol}</strong> ${t.isNew ? '<span class="pill gold" style="padding:2px 7px;font-size:0.7rem;">NEW</span>' : ''}</td>
          <td class="mono">${t.v3Pool ? `<a href="${C.explorer}/address/${t.v3Pool}" target="_blank">${shortAddr(t.v3Pool)}</a>` : '<span style="color:var(--muted)">Pending creation</span>'}</td>
        </tr>`).join("");
    }
    updateSwapLabels();
    updateRouteButtons();
    updateQuote();
    loadRouterPools();
  }

  let quoteSequence = 0;
  async function resolveRouterPool(routerAddr, t) {
    const data = await ethCall(routerAddr, "0xbbe4f6db" + padAddr(t.v3Pool));
    if (!data || data.length < 2 + 256) throw new Error("Live router returned no pool data.");
    const word = (i) => data.slice(2 + i * 64, 2 + (i + 1) * 64);
    const token0 = "0x" + word(0).slice(24).toLowerCase();
    const token1 = "0x" + word(1).slice(24).toLowerCase();
    const aqi = C.aqi.toLowerCase();
    const partner = (t.isNative ? C.wpls : t.address).toLowerCase();
    const matches = (token0 === aqi && token1 === partner) || (token1 === aqi && token0 === partner);
    if (BigInt("0x" + word(3)) !== 1n || !matches) throw new Error("This pair is not registered on the live AQI router.");
    return { address: t.v3Pool, token0, token1, fee: Number(BigInt("0x" + word(2))) };
  }

  async function loadRouterPools() {
    const routerAddr = getRouterAddr();
    if (!routerAddr || !($("pairsTbody") || $("routerPoolStatus"))) return;
    try {
      const [countHex, listHex] = await Promise.all([
        ethCall(routerAddr, "0xf525cb68"),
        ethCall(routerAddr, "0xff657f55")
      ]);
      const count = Number(hexToBig(countHex));
      const hex = listHex.slice(2);
      const offset = Number(BigInt("0x" + hex.slice(0, 64))) * 2;
      const length = Number(BigInt("0x" + hex.slice(offset, offset + 64)));
      const pools = Array.from({ length }, (_, i) => "0x" + hex.slice(offset + 64 + i * 64 + 24, offset + 128 + i * 64).toLowerCase());
      if (count !== pools.length) throw new Error("Router pool list mismatch.");
      window.AQI_ROUTER_POOLS = { count, pools };
      if ($("routerPoolStatus")) $("routerPoolStatus").textContent = "🟢 Live router · " + count + " registered pools";
      if ($("pairsTbody")) {
        $("pairsTbody").innerHTML = pools.map((pool) => {
          const t = C.tokens.find((x) => x.v3Pool.toLowerCase() === pool);
          return '<tr><td><strong>AQI / ' + (t ? t.symbol : shortAddr(pool)) + '</strong> ' + (t && t.isNew ? '<span class="pill gold" style="padding:2px 7px;font-size:0.7rem;">NEW</span>' : '') + '</td><td class="mono"><a href="' + C.explorer + '/address/' + pool + '" target="_blank" rel="noopener">' + shortAddr(pool) + '</a></td></tr>';
        }).join("");
      }
    } catch {
      if ($("routerPoolStatus")) $("routerPoolStatus").textContent = "Unable to load live router pools — refresh to try again.";
    }
  }

  function currentToken() {
    const available = C.tokens.filter((t) => t.v3Pool);
    return available.find((t) => t.symbol === selectedSym) || available[0];
  }

  function updateSwapLabels() {
    const t = currentToken();
    if ($("inLabel")) $("inLabel").textContent = direction === "buy" ? "You Pay (" + t.symbol + ")" : "You Pay (AQI)";
    if ($("outLabel")) $("outLabel").textContent = direction === "buy" ? "You Receive (AQI)" : "You Receive (" + t.symbol + ")";
    if ($("fixedSideOut")) $("fixedSideOut").textContent = direction === "buy" ? "AQI" : t.symbol;
    if ($("tokenSelectWrap")) $("tokenSelectWrap").style.order = direction === "buy" ? "1" : "2";
  }

  function updateRouteButtons() {
    const t = currentToken();
    if ($("v3StatusText")) $("v3StatusText").textContent = t.v3Pool ? "Vault LP · " + shortAddr(t.v3Pool) : "Pair pending owner creation";
  }

  async function updateQuote() {
    const sequence = ++quoteSequence;
    const selectedDirection = direction;
    const t = currentToken();
    const rawIn = parseFloat($("amountIn")?.value || "0");
    const poolAddr = t.v3Pool;
    const routerAddr = getRouterAddr();

    if ($("launchBanner")) $("launchBanner").style.display = routerAddr ? "none" : "block";
    if ($("swapBtn")) {
      if (!routerAddr) {
        $("swapBtn").textContent = "Router Launching Soon (Quotes Live)";
        $("swapBtn").disabled = true;
      } else if (!poolAddr) {
        $("swapBtn").textContent = "V3 Pool Pending Owner Creation";
        $("swapBtn").disabled = true;
      } else {
        $("swapBtn").textContent = walletAddr ? "Swap via V3 (V3 Vault)" : "Connect Wallet to Swap";
        $("swapBtn").disabled = false;
      }
    }

    if ($("quotePool")) $("quotePool").textContent = poolAddr ? shortAddr(poolAddr) : "Not created yet";
    if ($("quoteFee")) $("quoteFee").textContent = rawIn > 0 ? `${fmt(rawIn * 0.003, 6)} ${selectedDirection === "buy" ? t.symbol : "AQI"} (0.30%)` : "0.30% fixed";
    if ($("quoteLpFee")) $("quoteLpFee").textContent = "1.00% → Vault (.aqi holders)";

    if (!poolAddr || !rawIn || rawIn <= 0) {
      if ($("amountOut")) $("amountOut").value = "";
      return;
    }

    try {
      const inDec = selectedDirection === "buy" ? t.decimals : 18;
      const outDec = selectedDirection === "buy" ? 18 : t.decimals;
      let route = null;
      let feeBps = C.dexFeeBps;
      if (routerAddr) {
        const [liveRoute, feeHex] = await Promise.all([
          resolveRouterPool(routerAddr, t),
          ethCall(routerAddr, "0xbf333f2c")
        ]);
        route = liveRoute;
        feeBps = Number(hexToBig(feeHex));
      }
      const inAfterFee = rawIn * (1 - feeBps / 10000);
      const activePool = route ? route.address : poolAddr;
      const t0 = route ? route.token0 : "0x" + (await ethCall(activePool, "0x0dfe1681")).slice(26, 66).toLowerCase();
      const slot0Hex = await ethCall(activePool, "0x3850c7bd");
      const sqrtP = Number(BigInt("0x" + slot0Hex.slice(2, 66))) / Math.pow(2, 96);
      if (sequence !== quoteSequence) return;
      if (!sqrtP) { $("amountOut").value = "0 (uninitialized)"; return; }
      const price1Per0Raw = sqrtP * sqrtP; // raw token1 / raw token0
      const inAddr = (selectedDirection === "buy" ? (t.isNative ? C.wpls : t.address) : C.aqi).toLowerCase();
      const inIs0 = t0 === inAddr;
      const scale = Math.pow(10, inDec - outDec);
      const spotOutPerIn = inIs0 ? (price1Per0Raw * scale) : (scale / price1Per0Raw);
      const poolFee = route ? route.fee : (t.v3FeeTier || 10000);
      let estOut = inAfterFee * spotOutPerIn * (1 - poolFee / 1e6);

      // Native PLS input can be simulated directly on the live router, including price impact.
      if (routerAddr && selectedDirection === "buy" && t.isNative && window.ethers) {
        try {
          const amount = ethers.parseUnits($("amountIn").value, 18);
          const quoteAccount = "0x0000000000000000000000000000000000001234";
          const iface = new ethers.Interface(["function swapExactIn(address,address,address,uint256,uint256,address,uint256) payable returns (uint256)"]);
          const data = iface.encodeFunctionData("swapExactIn", [activePool, ethers.ZeroAddress, C.aqi, amount, 0, quoteAccount, Math.floor(Date.now() / 1000) + 1200]);
          const simulated = await rpcCall("eth_call", [
            { from: quoteAccount, to: routerAddr, value: "0x" + amount.toString(16), data },
            "latest",
            { [quoteAccount]: { balance: "0x" + amount.toString(16) } }
          ]);
          if (simulated && simulated !== "0x") estOut = toUnits(BigInt(simulated), 18);
        } catch {
          // Keep the pool-price estimate if the RPC does not support quote simulation.
        }
      }
      if (sequence !== quoteSequence) return;
      if ($("quoteFee")) $("quoteFee").textContent = fmt(rawIn * feeBps / 10000, 6) + " " + (selectedDirection === "buy" ? t.symbol : "AQI") + " (" + (feeBps / 100).toFixed(2) + "%)";
      if ($("v3StatusText") && route) $("v3StatusText").textContent = "Live AQI router · " + shortAddr(activePool);
      $("amountOut").value = fmt(estOut, 6);
    } catch {
      if (sequence !== quoteSequence) return;
      if ($("amountOut")) $("amountOut").value = "Quote error";
    }
  }

  async function executeSwap() {
    if (!walletAddr) return connectWallet();
    const routerAddr = getRouterAddr();
    if (!routerAddr) return toast("Router not deployed yet.");
    if (!window.ethers) return toast("ethers.js still loading — try again in a second.");
    const t = currentToken();
    const poolAddr = t.v3Pool;
    if (!poolAddr) return toast("Selected pool not created yet.");
    const rawIn = $("amountIn").value;
    if (!rawIn || Number(rawIn) <= 0) return toast("Enter an amount.");

    try {
      await resolveRouterPool(routerAddr, t);
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const inIsNative = direction === "buy" && t.isNative;
      const outIsNative = direction === "sell" && t.isNative;
      const tokenIn = inIsNative ? ethers.ZeroAddress : (direction === "buy" ? t.address : C.aqi);
      const tokenOut = outIsNative ? ethers.ZeroAddress : (direction === "buy" ? C.aqi : t.address);
      const inDec = direction === "buy" ? t.decimals : 18;
      const outDec = direction === "buy" ? 18 : t.decimals;
      const amountInWei = ethers.parseUnits(rawIn, inDec);
      const slipPct = parseFloat($("slippageInput")?.value || "2");
      const estOutNum = parseFloat(($("amountOut").value || "0").replace(/,/g, ""));
      const minOutWei = estOutNum > 0 ? ethers.parseUnits((estOutNum * (1 - slipPct / 100)).toFixed(Math.min(outDec, 6)), outDec) : 1n;
      const deadline = Math.floor(Date.now() / 1000) + 1200;

      if (!inIsNative) {
        const erc = new ethers.Contract(tokenIn, ["function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)"], signer);
        const allow = await erc.allowance(walletAddr, routerAddr);
        if (allow < amountInWei) {
          toast("Approving token...");
          const txA = await erc.approve(routerAddr, ethers.MaxUint256);
          await txA.wait();
        }
      }
      const router = new ethers.Contract(routerAddr, ["function swapExactIn(address,address,address,uint256,uint256,address,uint256) payable returns (uint256)"], signer);
      toast("Confirm swap in wallet...");
      const tx = await router.swapExactIn(poolAddr, tokenIn, tokenOut, amountInWei, minOutWei, walletAddr, deadline, inIsNative ? { value: amountInWei } : {});
      await tx.wait();
      toast("Swap confirmed!");
      updateQuote();
      loadLiveStats();
    } catch (e) {
      toast("Swap failed: " + (e.shortMessage || e.message || e));
    }
  }

  async function resolveV1Index(signer, idx) {
    const vp = C.vaultV1Positions[idx];
    if (!vp) throw new Error("Unknown vault position");
    const v = new ethers.Contract(C.vaultV1Address, ["function lockedPositions() view returns (tuple(address manager, uint256 tokenId, address token0, address token1)[])"], signer);
    const locked = await v.lockedPositions();
    const found = locked.findIndex((p) => p.manager.toLowerCase() === C.libertyNpm.toLowerCase() && Number(p.tokenId) === Number(vp.tokenId));
    if (found < 0) throw new Error("Position not found in Vault V1");
    return found;
  }

  // Vault: LibertySwap-style per-pair fee view (Uncollected via eth_call NPM.collect + Collected)
  async function loadVault() {
    const grid = $("vaultFeeGrid");
    if (!grid) return;
    grid.innerHTML = '<div style="color:var(--muted)">Loading live per-pair uncollected & collected fees from PulseChain...</div>';

    const lockBadge = $("pairLockBadge");
    if (lockBadge) {
      lockBadge.textContent = "V1 · Sealed, " + C.vaultV1Positions.length + " pairs";
      lockBadge.className = "pill gold";
    }

    // Build collect calldata for exact live uncollected fees (LibertySwap method!)
    // collect((uint256 tokenId, address recipient, uint128 amount0Max, uint128 amount1Max)) = 0xfc6f7865
    const MAX128 = "00000000000000000000000000000000ffffffffffffffffffffffffffffffff";
    const cards = await Promise.all(C.vaultV1Positions.map(async (vp, idx) => {
      let uncol0 = 0, uncol1 = 0, liq = 0n;
      try {
        const collectData = "0xfc6f7865" + padUint(vp.tokenId) + padAddr(C.vaultV1Address) + MAX128 + MAX128;
        const [colRes, posRes] = await Promise.all([
          ethCall(C.libertyNpm, collectData, C.vaultV1Address),
          ethCall(C.libertyNpm, "0x99fbab88" + padUint(vp.tokenId))
        ]);
        if (colRes && colRes.length >= 130) {
          uncol0 = toUnits(BigInt("0x" + colRes.slice(2, 66)), vp.dec0);
          uncol1 = toUnits(BigInt("0x" + colRes.slice(66, 130)), vp.dec1);
        }
        if (posRes && posRes.length >= 514) {
          liq = BigInt("0x" + posRes.slice(2 + 7 * 64, 2 + 8 * 64));
        }
      } catch {}
      return `
        <div class="fee-card">
          <div class="fee-card-head">
            <strong>${vp.pair}</strong>
            <span class="pill" style="padding:2px 8px;font-size:0.72rem;">V3 ${vp.feeTier} · #${vp.tokenId}</span>
          </div>
          <div class="fee-row"><span>Uncollected ${vp.sym0}</span><strong style="color:var(--cyan)">${fmt(uncol0, 4)} ${vp.sym0}</strong></div>
          <div class="fee-row"><span>Uncollected ${vp.sym1}</span><strong style="color:var(--cyan)">${fmt(uncol1, 4)} ${vp.sym1}</strong></div>
          <div class="fee-row"><span>Liquidity Units</span><strong class="mono">${liq > 0n ? "Active" : "0"}</strong></div>
          <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;">
            <button class="btn btn-sm" style="flex:1" onclick="harvestVaultPos(${idx})">Harvest Fees</button>
            <button class="btn btn-sm btn-ghost" style="flex:1" onclick="addVaultLiquidity(${idx})">Add LP</button>
            <a class="btn btn-sm btn-ghost" href="${C.explorer}/address/${vp.pool}" target="_blank">Pool ↗</a>
          </div>
        </div>`;
    }));

    grid.innerHTML = cards.join("");
  }

  window.harvestVaultPos = async (idx) => {
    if (!walletAddr) return connectWallet();
    if (!window.ethers) return toast("ethers.js loading...");
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const target = C.vaultV1Address;
      const v = new ethers.Contract(target, ["function harvestPosition(uint256)", "function harvestAll()"], signer);
      toast("Confirm harvest in wallet...");
      const tx = idx === "all" ? await v.harvestAll() : await v.harvestPosition(await resolveV1Index(signer, idx));
      await tx.wait();
      toast("Fees harvested for .aqi holders!");
      loadVault();
    } catch (e) { toast("Harvest failed: " + (e.shortMessage || e.message)); }
  };


  window.addVaultLiquidity = async (idx) => {
    if (!walletAddr) return connectWallet();
    if (!window.ethers) return toast("ethers.js loading...");
    const vp = C.vaultV1Positions[idx];
    if (!vp) return;
    document.getElementById("addLiquidityDialog")?.remove();
    const dialog = document.createElement("dialog");
    dialog.id = "addLiquidityDialog";
    dialog.style.cssText = "width:min(92vw,440px);box-sizing:border-box;border:1px solid rgba(62,224,255,.55);border-radius:18px;padding:22px;background:linear-gradient(145deg,#100b35,#06152d);color:#eef6ff;box-shadow:0 0 50px rgba(62,224,255,.25);";
    dialog.innerHTML = '<h3>🔒 Add LP to <span id="addLiquidityPair"></span></h3>'
      + '<p style="color:#cbd5e1;font-size:.9rem;">Added liquidity is permanently locked in Vault V1 and cannot be withdrawn. Unused tokens are refunded.</p>'
      + '<label><span id="addLabel0"></span><input id="addAmount0" type="number" min="0" step="any" value="0"></label>'
      + '<label><span id="addLabel1"></span><input id="addAmount1" type="number" min="0" step="any" value="0"></label>'
      + '<div id="addLiquidityStatus" role="status" style="font-size:.88rem;margin-bottom:12px;color:#fde68a;"></div>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">'
      + '<button type="button" class="btn btn-ghost" id="addLiquidityCancel">Cancel</button>'
      + '<button type="button" class="btn btn-primary" id="addLiquiditySubmit">Add Permanent LP</button></div>';
    dialog.querySelector("#addLiquidityPair").textContent = vp.pair;
    dialog.querySelector("#addLabel0").textContent = "Maximum " + vp.sym0;
    dialog.querySelector("#addLabel1").textContent = "Maximum " + vp.sym1;
    dialog.querySelectorAll("input").forEach((el) => {
      el.style.cssText = "width:100%;box-sizing:border-box;margin:6px 0 12px;padding:10px;border-radius:9px;border:1px solid #334155;background:#040712;color:#fff;";
    });
    document.body.appendChild(dialog);
    dialog.showModal();
    let busy = false;
    const status = dialog.querySelector("#addLiquidityStatus");
    const submit = dialog.querySelector("#addLiquiditySubmit");
    const cancel = dialog.querySelector("#addLiquidityCancel");
    cancel.onclick = () => { if (!busy) dialog.remove(); };
    dialog.addEventListener("cancel", (e) => { e.preventDefault(); if (!busy) dialog.remove(); });
    submit.onclick = async () => {
      if (busy) return;
      try {
        const a0 = dialog.querySelector("#addAmount0").value.trim() || "0";
        const a1 = dialog.querySelector("#addAmount1").value.trim() || "0";
        const amounts = [ethers.parseUnits(a0, vp.dec0), ethers.parseUnits(a1, vp.dec1)];
        if (amounts.some((x) => x < 0n) || amounts.every((x) => x === 0n)) throw new Error("Enter an amount greater than zero.");
        busy = true; submit.disabled = true; cancel.disabled = true;
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const net = await provider.getNetwork();
        if (Number(net.chainId) !== C.chainId) throw new Error("Switch your wallet to PulseChain.");
        const account = await signer.getAddress();
        const index = await resolveV1Index(signer, idx);
        const tokens = [vp.token0, vp.token1];
        for (let i = 0; i < 2; i++) {
          if (amounts[i] === 0n) continue;
          const erc = new ethers.Contract(tokens[i], ["function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)"], signer);
          const allowance = await erc.allowance(account, C.vaultV1Address);
          if (allowance < amounts[i]) {
            if (allowance > 0n) {
              status.textContent = "Reset " + (i === 0 ? vp.sym0 : vp.sym1) + " approval in your wallet…";
              await (await erc.approve(C.vaultV1Address, 0n)).wait();
            }
            status.textContent = "Approve " + (i === 0 ? vp.sym0 : vp.sym1) + " in your wallet…";
            await (await erc.approve(C.vaultV1Address, amounts[i])).wait();
          }
        }
        const v = new ethers.Contract(C.vaultV1Address, [
          "function addLiquidityToPosition(uint256 index,uint256 amount0Desired,uint256 amount1Desired,uint256 amount0Min,uint256 amount1Min,uint256 deadline) returns (uint128 liquidity,uint256 amount0,uint256 amount1)"
        ], signer);
        const deadline = Math.floor(Date.now() / 1000) + 1200;
        status.textContent = "Checking the liquidity amounts…";
        const sim = await v.addLiquidityToPosition.staticCall(index, amounts[0], amounts[1], 0, 0, deadline);
        const min0 = sim[1] * 98n / 100n;
        const min1 = sim[2] * 98n / 100n;
        status.textContent = "Confirm adding permanent liquidity in your wallet…";
        const tx = await v.addLiquidityToPosition(index, amounts[0], amounts[1], min0, min1, deadline);
        await tx.wait();
        dialog.remove();
        toast("Liquidity added permanently to Vault V1!");
        loadVault();
        loadLiveStats();
      } catch (e) {
        status.textContent = "Could not add liquidity: " + (e.shortMessage || e.message || e);
        busy = false; submit.disabled = false; cancel.disabled = false;
      }
    };
  };

  window.claimAqiRewards = async () => {
    if (!walletAddr) return connectWallet();
    if (!window.ethers) return toast("ethers.js loading...");
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const net = await provider.getNetwork();
      if (Number(net.chainId) !== C.chainId) return toast("Switch your wallet to PulseChain.");
      const account = await signer.getAddress();
      const ns = new ethers.Contract(C.aqins, [
        "function balanceOf(address owner) view returns (uint256)",
        "function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)",
        "function tokenIdOf(string rawName) pure returns (uint256)",
        "function ownerOf(uint256 tokenId) view returns (address)"
      ], signer);
      const v = new ethers.Contract(C.vaultV1Address, [
        "function registeredAt(uint256) view returns (uint256)",
        "function registerDomain(uint256) returns (uint256)",
        "function pendingRewards(uint256) view returns (address[] tokens, uint256[] amounts)",
        "function claim(uint256) returns (uint256[])",
        "function claimMany(uint256[]) returns (uint256[][])"
      ], signer);

      let ids = [];
      const count = Number(await ns.balanceOf(account));
      if (count > 0) {
        ids = await Promise.all(Array.from({ length: count }, (_, i) => ns.tokenOfOwnerByIndex(account, i)));
      } else {
        return toast("This wallet does not own a .aqi name.");
      }

      const claimable = [];
      const unregistered = [];
      await Promise.all(ids.map(async (id) => {
        if ((await v.registeredAt(id)) === 0n) {
          unregistered.push(id);
        } else {
          const pending = await v.pendingRewards(id);
          if (Array.from(pending.amounts).some((amount) => amount > 0n)) claimable.push(id);
        }
      }));

      if (claimable.length) {
        toast("Confirm claim in wallet. Rewards go to the current owner of each .aqi name...");
        const tx = claimable.length === 1 ? await v.claim(claimable[0]) : await v.claimMany(claimable);
        await tx.wait();
        toast("Claimed .aqi Vault rewards!");
        loadVault();
      }
      if (unregistered.length) {
        for (const id of unregistered) {
          if (confirm("One of your .aqi names is not registered with Vault V1. Register it now so it earns from future harvests?")) {
            const tx = await v.registerDomain(id);
            await tx.wait();
            toast(".aqi name registered for future Vault rewards!");
          }
        }
      } else if (!claimable.length) {
        toast("No .aqi Vault rewards are available to claim yet.");
      }
    } catch (e) { toast("Claim failed: " + (e.shortMessage || e.reason || e.message)); }
  };

  // Portfolio Tracker
  async function scanPortfolio() {
    const addr = ($("portAddr")?.value || "").trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) return toast("Enter a valid 0x PulseChain address.");
    const out = $("portResults");
    out.innerHTML = '<div style="color:var(--muted)">Scanning PulseChain balances & .aqi holdings...</div>';
    try {
      const [plsHex, aqiBig, domainsBig, ...tokBals] = await Promise.all([
        rpcCall("eth_getBalance", [addr, "latest"]),
        erc20Bal(C.aqi, addr),
        erc20Bal(C.aqins, addr).catch(() => 0n),
        ...[...C.tokens, ...(C.v2Tokens || [])].map((t) => erc20Bal(t.address, addr).catch(() => 0n))
      ]);
      const rows = [
        { sym: "AQI", name: "Aquarian Innovation", bal: toUnits(aqiBig, 18), addr: C.aqi },
        { sym: "PLS (Native)", name: "PulseChain Native", bal: toUnits(hexToBig(plsHex), 18), addr: "" },
        ...[...C.tokens, ...(C.v2Tokens || [])].map((t, i) => ({ sym: t.symbol, name: t.name, bal: toUnits(tokBals[i], t.decimals), addr: t.address }))
      ];
      out.innerHTML = `
        <div class="pill-row" style="margin-bottom:12px;">
          <span class="pill cyan">AQI Balance: ${fmtExact(rows[0].bal)} AQI</span>
          <span class="pill gold">.aqi Names Owned: ${domainsBig.toString()}</span>
        </div>
        <div class="tbl-wrap"><table>
          <thead><tr><th>Token</th><th>Balance</th><th>Contract</th></tr></thead>
          <tbody>${rows.map((r) => `
            <tr>
              <td><strong>${r.sym}</strong> <span style="color:var(--muted);font-size:0.78rem;">${r.name}</span></td>
              <td class="mono"><strong>${fmt(r.bal, 4)}</strong></td>
              <td class="mono">${r.addr ? `<a href="${C.explorer}/address/${r.addr}" target="_blank">${shortAddr(r.addr)}</a>` : "Native"}</td>
            </tr>`).join("")}
          </tbody>
        </table></div>`;
    } catch (e) {
      out.innerHTML = '<div style="color:var(--red)">Failed to scan wallet: ' + e.message + '</div>';
    }
  }

  let dashboardInitialized = false;
  function refreshAll() {
    loadLiveStats();
    if (dashboardInitialized) loadRouterPools();
    updateQuote();
    loadVault();
    if (dashboardInitialized) window.dispatchEvent(new Event("aqi:refresh"));
    dashboardInitialized = true;
  }
  window.AQI_CHAIN = { activeRpc: () => activeRpc };

  window.addEventListener("DOMContentLoaded", () => {
    initRpcBar();
    initDex();
    $("connectBtn")?.addEventListener("click", connectWallet);
    $("scanPortBtn")?.addEventListener("click", scanPortfolio);
    $("useMyWalletBtn")?.addEventListener("click", () => {
      if (!walletAddr) return connectWallet();
      if ($("portAddr")) $("portAddr").value = walletAddr;
      scanPortfolio();
    });
    if ($("ipfsCidText")) $("ipfsCidText").textContent = C.ipfsCid || "Computed on build";
    document.querySelectorAll(".tab-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
    switchTab(window.AQI_DEFAULT_TAB || "dex");
    refreshAll();
  });
})();


// Pure-JS PKZIP (store mode) packager so "Download .zip" always produces a 100% valid binary zip
(function () {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[i] = c >>> 0;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function buildZip(entries) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    for (const { name, data } of entries) {
      const nBytes = enc.encode(name);
      const crc = crc32(data);
      const lh = new Uint8Array(30 + nBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
      lv.setUint16(26, nBytes.length, true); lh.set(nBytes, 30);
      parts.push(lh, data);

      const ch = new Uint8Array(46 + nBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
      cv.setUint16(28, nBytes.length, true); cv.setUint32(42, offset, true); ch.set(nBytes, 46);
      central.push(ch);
      offset += lh.length + data.length;
    }
    const cdSize = central.reduce((s, a) => s + a.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
    return new Blob([...parts, ...central, eocd], { type: "application/zip" });
  }
  window.downloadAqiBundleZip = async (basePrefix) => {
    try {
      const files = [
        ["mystery/index.html", basePrefix + "../mystery/index.html"],
        ["README.txt", basePrefix + "light-rpc/README.txt"],
        ["app/index.html", basePrefix + "index.html"],
        ["app/style.css", basePrefix + "style.css"],
        ["app/config.js", basePrefix + "config.js"],
        ["app/app.js", basePrefix + "app.js"],
        ["app/aqi-banner.jpg", basePrefix + "../domains/aqi-banner.jpg"],
        ["light-rpc/aqi-light-rpc.mjs", basePrefix + "light-rpc/aqi-light-rpc.mjs"],
        ["light-rpc/start-rpc.sh", basePrefix + "light-rpc/start-rpc.sh"],
        ["light-rpc/start-rpc.bat", basePrefix + "light-rpc/start-rpc.bat"]
      ];
      const entries = [];
      for (const [zipPath, url] of files) {
        const res = await fetch(url);
        if (!res.ok) continue;
        entries.push({ name: zipPath, data: new Uint8Array(await res.arrayBuffer()) });
      }
      const blob = buildZip(entries);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "aqi-app-and-light-rpc.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      alert("Download failed: " + e.message);
    }
  };
})();
