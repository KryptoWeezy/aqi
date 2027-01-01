/* Aquarian Innovation Hub — Tabs, Live On-Chain Stats & Trustless Marketplace */
(function () {
  "use strict";
  const C = window.AQI_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const AQI = C.aqi || "0x4F9c985a762875f0A12C11eBA850b2945aEFD964";
  const AQINS = C.aqins || "0x7Be9E392E91a30B1d034125DdbF08F64724c3C41";
  const EXPLORER = C.explorer || "https://scan.pulsechain.com";
  const TOTAL_SUPPLY = 1_000_000_000;

  const PAYMENT_LABELS = {
    "0x0000000000000000000000000000000000000000": "PLS",
    "0x4f9c985a762875f0a12c11eba850b2945aefd964": "AQI",
    "0x6b175474e89094c44da98b954eedeac495271d0f": "pDAI",
    "0xefd766ccb38eaf1dfd701853bfce31359239f305": "DAI"
  };

  const MKT_ROUTER = "0x165C3410fC91EF562C50559f7d2289fEbed552d9";
  const MKT_ROUTER_ABI = ["function getAmountsOut(uint256 amountIn, address[] path) external view returns (uint256[] memory)"];
  const MKT_ABI = [
    "function list(address nft, uint256 tokenId, address paymentToken, uint256 price) external returns (uint256)",
    "function isNFTAllowed(address nft, uint256 tokenId) external view returns (bool)",
    "function expire(uint256 listingId) external",
    "function flushBurn(address token, uint256 minAqiOut, uint256 deadline, uint256 amount) external returns (uint256)",
    "function nextFlushAmount(address token) external view returns (uint256)",
    "function burnPath(address token) external view returns (address[])",
    "function flushFloor(address token) external view returns (uint256)",
    "function pendingBurn(address token) external view returns (uint256)",
    "function cancel(uint256 listingId) external",
    "function buy(uint256 listingId, uint256 expectedPrice, address expectedPaymentToken, uint256 expectedNonce) external payable",
    "function isListingExecutable(uint256 listingId) external view returns (bool)",
    "function listings(uint256) external view returns (address seller, address nft, uint256 tokenId, address paymentToken, uint256 price, bool active)",
    "event Listed(uint256 indexed listingId, address indexed seller, address indexed nft, uint256 tokenId, address paymentToken, uint256 price)",
    "event Cancelled(uint256 indexed listingId, address indexed seller, address indexed nft, uint256 tokenId)",
    "event Sold(uint256 indexed listingId, address indexed seller, address indexed buyer, address nft, uint256 tokenId, address paymentToken, uint256 price, uint256 fee)"
  ];
  const ERC20_ABI = [
    "function balanceOf(address) view returns (uint256)",
    "function approve(address,uint256) returns (bool)",
    "function allowance(address,address) view returns (uint256)"
  ];
  const ERC721_ABI = [
    "function approve(address,uint256)",
    "function getApproved(uint256) view returns (address)",
    "function isApprovedForAll(address,address) view returns (bool)",
    "function ownerOf(uint256) view returns (address)"
  ];
  const AQINS_ABI = [
    "function totalRegistered() view returns (uint256)",
    "function totalAQIBurned() view returns (uint256)"
  ];

  let provider = null;
  let signer = null;
  let account = null;

  function toast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function shortAddr(a) {
    return a && a.length > 10 ? a.slice(0, 6) + "…" + a.slice(-4) : (a || "—");
  }

  function fmtNum(n, dec = 0) {
    if (!Number.isFinite(n)) return "—";
    return n.toLocaleString("en-US", { maximumFractionDigits: dec });
  }

  function fmtUsd(n) {
    if (!Number.isFinite(n) || n <= 0) return "—";
    if (n < 0.001) return "$" + n.toPrecision(4);
    if (n < 1) return "$" + n.toFixed(4);
    return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  function setText(id, val) { const el = $(id); if (el) el.textContent = val; }

  // ---- Tabs ----
  function activateTab(name, updateHash) {
    const valid = ["home", "dex", "vault", "names", "marketplace", "stats", "newsletter", "zodiac", "whitepapers"];
    const tab = valid.includes(name) ? name : "home";
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll(".panel").forEach((p) => {
      p.classList.toggle("active", p.id === "panel-" + tab);
    });
    if (updateHash && location.hash !== "#" + tab) {
      history.replaceState(null, "", "#" + tab);
    }
    if (tab === "marketplace") loadMarketplace().catch(() => {});
  }

  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.addEventListener("click", () => activateTab(b.dataset.tab, true));
  });
  document.querySelectorAll("[data-tab-link]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      activateTab(el.dataset.tabLink, true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
  window.addEventListener("hashchange", () => activateTab(location.hash.replace("#", ""), false));

  // ---- Copy buttons ----
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy]");
    if (!btn) return;
    try {
      await navigator.clipboard.writeText(btn.dataset.copy);
      toast("Copied to clipboard");
    } catch {
      toast("Copy failed");
    }
  });

  // ---- Static tables from config ----
  function renderStaticTables() {
    const tokens = C.tokens || [];
    const pairsBody = $("pairsBody");
    if (pairsBody) {
      pairsBody.innerHTML = tokens.map((t) => {
        const v2 = t.v2Pool ? `<a class="mono" href="${EXPLORER}/address/${t.v2Pool}" target="_blank" rel="noopener">${shortAddr(t.v2Pool)}</a>` : '<span class="muted">—</span>';
        const v3 = t.v3Pool ? `<a class="mono" href="${EXPLORER}/address/${t.v3Pool}" target="_blank" rel="noopener">${shortAddr(t.v3Pool)}</a>` : '<span class="muted">—</span>';
        const badge = t.isNew ? ' <span class="pill" style="padding:2px 7px;font-size:0.7rem;">New</span>' : '';
        return `<tr>
          <td><strong>AQI / ${t.symbol}</strong>${badge}</td>
          <td><a class="mono" href="${EXPLORER}/token/${t.address}" target="_blank" rel="noopener">${shortAddr(t.address)}</a></td>
          <td>${v2}</td>
          <td>${v3}</td>
        </tr>`;
      }).join("");
    }

    const pos = C.vaultV1Positions || [];
    setText("vaultPosCount", String(pos.length));
    const vBody = $("vaultPosRows");
    if (vBody) {
      vBody.innerHTML = pos.map((p) => `<tr>
        <td>#${p.tokenId}</td>
        <td><strong>${p.pair}</strong></td>
        <td>${p.feeTier}</td>
        <td><a class="mono" href="${EXPLORER}/address/${p.pool}" target="_blank" rel="noopener">${shortAddr(p.pool)}</a></td>
      </tr>`).join("");
    }
  }

  // ---- RPC Provider ----
  async function getReadProvider() {
    if (provider) return provider;
    const rpcs = C.defaultRpcs || ["https://rpc.pulsechain.com", "https://pulsechain-rpc.publicnode.com"];
    for (const url of rpcs) {
      try {
        const p = new ethers.JsonRpcProvider(url, 369, { staticNetwork: true });
        await Promise.race([p.getBlockNumber(), new Promise((_, r) => setTimeout(() => r(new Error("timeout")), 4500))]);
        provider = p;
        return p;
      } catch {}
    }
    return null;
  }

  // ---- Wallet Connect ----
  async function connectWallet() {
    if (!window.ethereum) {
      toast("Install Internet Money or ZKX Wallet to connect");
      return;
    }
    try {
      const bp = new ethers.BrowserProvider(window.ethereum);
      await bp.send("eth_requestAccounts", []);
      const net = await bp.getNetwork();
      if (Number(net.chainId) !== 369) {
        try {
          await bp.send("wallet_switchEthereumChain", [{ chainId: "0x171" }]);
        } catch {}
      }
      signer = await bp.getSigner();
      account = await signer.getAddress();
      setText("connectBtn", shortAddr(account));
      toast("Wallet connected: " + shortAddr(account));
      updateMarketplaceButtons();
    } catch (e) {
      toast("Connect cancelled");
    }
  }
  $("connectBtn")?.addEventListener("click", connectWallet);

  // ---- Live Stats Loader ----
  async function loadLiveStats() {
    // 1. DexScreener (price & liquidity) + PulseScan (holders)
    try {
      const [dsRes, scanRes] = await Promise.allSettled([
        fetch("https://api.dexscreener.com/latest/dex/tokens/" + AQI).then((r) => r.json()),
        fetch("https://api.scan.pulsechain.com/api/v2/tokens/" + AQI).then((r) => r.json())
      ]);
      if (dsRes.status === "fulfilled" && dsRes.value && Array.isArray(dsRes.value.pairs)) {
        const ps = dsRes.value.pairs.filter((p) => p.chainId === "pulsechain");
        ps.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
        const top = ps[0];
        const totalLiq = ps.reduce((acc, p) => acc + (Number(p.liquidity?.usd) || 0), 0);
        if (top && top.priceUsd) {
          const p = Number(top.priceUsd);
          setText("homePrice", fmtUsd(p));
          setText("statPrice", fmtUsd(p));
          setText("heroPricePill", "AQI: " + fmtUsd(p));
          setText("statLiq", "Liquidity: " + fmtUsd(totalLiq) + " across " + ps.length + " pools");
        }
      }
      if (scanRes.status === "fulfilled" && scanRes.value && scanRes.value.holders) {
        const h = Number(scanRes.value.holders);
        setText("homeHolders", fmtNum(h));
        setText("statHolders", fmtNum(h));
      }
    } catch {}

    // 2. Direct On-Chain RPC (Burned, Circulating in open pools, Vault-locked, AQINS)
    try {
      const p = await getReadProvider();
      if (!p) return;
      const aqi = new ethers.Contract(AQI, ERC20_ABI, p);
      const burnAddrs = C.burnAddresses || [
        "0x000000000000000000000000000000000000dEaD",
        "0x0000000000000000000000000000000000000000",
        "0x0000000000000000000000000000000000000369"
      ];
      const v3VaultPools = (C.vaultV1Positions || []).map((x) => x.pool.toLowerCase());
      const allPools = [...new Set((C.allAqiPools || []).map((x) => x.toLowerCase()))];

      let burnedOk = true;
      let poolsOk = true;
      const [burnBals, poolBals, aqinsReg, aqinsBurn] = await Promise.all([
        Promise.all(burnAddrs.map((a) => aqi.balanceOf(a).catch(() => { burnedOk = false; return 0n; }))),
        Promise.all(allPools.map((a) => aqi.balanceOf(a).catch(() => { poolsOk = false; return 0n; }))),
        new ethers.Contract(AQINS, AQINS_ABI, p).totalRegistered().catch(() => null),
        new ethers.Contract(AQINS, AQINS_ABI, p).totalAQIBurned().catch(() => null)
      ]);

      const burnedWei = burnBals.reduce((a, b) => a + b, 0n);
      const burned = Number(ethers.formatUnits(burnedWei, 18));
      if (burnedOk) {
        showBurned(burned);
        const bp = ((burned / TOTAL_SUPPLY) * 100).toFixed(2) + "% of initial supply";
        setText("homeBurnedPct", bp);
        setText("statBurnedPct", bp);
      }

      let vaultReadsOk = true;
      const totalPoolAqi = poolBals.reduce((acc, b) => acc + Number(ethers.formatUnits(b || 0n, 18)), 0);
      const npmAbi = ["function positions(uint256) view returns (uint96,address,address,address,uint24,int24,int24,uint128,uint256,uint256,uint128,uint128)"];
      const poolAbi = ["function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint8,bool)"];
      const npm = new ethers.Contract(C.libertyNpm || "0x19b1347900840e7a299F339868881750918FAD91", npmAbi, p);
      let vaultAqi = 0;
      await Promise.all((C.vaultV1Positions || []).map(async (vp) => {
        try {
          const [pos, slot0] = await Promise.all([
            npm.positions(vp.tokenId),
            new ethers.Contract(vp.pool, poolAbi, p).slot0()
          ]);
          const liq = Number(pos[7]);
          const sqrtP = Number(slot0[0]) / Math.pow(2, 96);
          const sqrtA = Math.pow(1.0001, Number(pos[5]) / 2);
          const sqrtB = Math.pow(1.0001, Number(pos[6]) / 2);
          let amt0 = 0, amt1 = 0;
          if (sqrtP <= sqrtA) amt0 = liq * (1 / sqrtA - 1 / sqrtB);
          else if (sqrtP < sqrtB) { amt0 = liq * (1 / sqrtP - 1 / sqrtB); amt1 = liq * (sqrtP - sqrtA); }
          else amt1 = liq * (sqrtB - sqrtA);
          const aqiIs0 = vp.token0.toLowerCase() === AQI.toLowerCase();
          vaultAqi += (aqiIs0 ? amt0 : amt1) / 1e18;
        } catch { vaultReadsOk = false; }
      }));
      const circ = Math.max(0, totalPoolAqi - vaultAqi);
      if (poolsOk && vaultReadsOk) {
        setText("homeCirc", fmtNum(circ) + " AQI");
        setText("statCirc", fmtNum(circ) + " AQI");
        setText("statCircPct", ((circ / TOTAL_SUPPLY) * 100).toFixed(2) + "% of supply in open pools");
        setText("statVault", fmtNum(vaultAqi) + " AQI");
        setText("vaultLockedAqi", fmtNum(vaultAqi) + " AQI");
      }

      if (aqinsReg !== null) setText("aqinsCount", fmtNum(Number(aqinsReg)));
      if (aqinsBurn !== null) setText("aqinsBurned", fmtNum(Number(ethers.formatUnits(aqinsBurn, 18))) + " AQI");
      setText("statsUpdated", "Live · " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + " · every 15 sec");
    } catch {
      // Let the next refresh try the RPC list again.
      if (provider) {
        try { provider.destroy(); } catch {}
        provider = null;
      }
    }
  }

  // ---- Marketplace ----
  function getMarketplaceAddress() {
    return (C.marketplaceAddress || localStorage.getItem("aqi_custom_marketplace") || "").trim();
  }

  function updateMarketplaceButtons() {
    const addr = getMarketplaceAddress();
    const live = /^0x[0-9a-fA-F]{40}$/.test(addr);
    const pill = $("mktStatusPill");
    if (pill) {
      pill.textContent = live ? "Live On-Chain" : "Launching Soon";
      pill.className = live ? "pill ok" : "pill warn";
    }
    if ($("mktApproveBtn")) $("mktApproveBtn").disabled = !live;
    if ($("mktListBtn")) $("mktListBtn").disabled = !live;
    if (live && $("mktActionMsg")) {
      $("mktActionMsg").textContent = "Marketplace contract: " + addr;
    }
  }

  async function loadMarketplace() {
    updateMarketplaceButtons();
    const addr = getMarketplaceAddress();
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) return;
    const p = await getReadProvider();
    if (!p) return;

    const mkt = new ethers.Contract(addr, MKT_ABI, p);
    const latest = await p.getBlockNumber();
    const fromBlock = Math.max(0, latest - 200000);
    const [listedLogs, cancelledLogs, soldLogs] = await Promise.all([
      mkt.queryFilter(mkt.filters.Listed(), fromBlock, latest).catch(() => []),
      mkt.queryFilter(mkt.filters.Cancelled(), fromBlock, latest).catch(() => []),
      mkt.queryFilter(mkt.filters.Sold(), fromBlock, latest).catch(() => [])
    ]);

    const closed = new Set([
      ...cancelledLogs.map((l) => l.args.listingId.toString()),
      ...soldLogs.map((l) => l.args.listingId.toString())
    ]);

    const activeCandidates = listedLogs.filter((l) => !closed.has(l.args.listingId.toString()));
    const execFlags = await Promise.all(
      activeCandidates.map((l) => mkt.isListingExecutable(l.args.listingId).catch(() => false))
    );
    const allActive = activeCandidates.filter((_, i) => execFlags[i]);
    const buyFilter = $("mktBuyCurrency") ? $("mktBuyCurrency").value : AQI;
    const active = allActive.filter((l) => buyFilter === "all" || l.args.paymentToken.toLowerCase() === buyFilter.toLowerCase());
    active.sort((a, b) => Number(b.args.paymentToken.toLowerCase() === AQI.toLowerCase()) - Number(a.args.paymentToken.toLowerCase() === AQI.toLowerCase()));
    showBurnQueue();

    const lBody = $("mktListingsBody");
    if (lBody) {
      if (!active.length) {
        lBody.innerHTML = '<tr><td colspan="5" class="muted">No active listings in this currency right now. Choose another currency above, or list an .aqi name or an AQI-linked NFT.</td></tr>';
      } else {
        lBody.innerHTML = active.map((l) => {
          const id = l.args.listingId.toString();
          const sym = PAYMENT_LABELS[l.args.paymentToken.toLowerCase()] || shortAddr(l.args.paymentToken);
          const priceStr = fmtNum(Number(ethers.formatUnits(l.args.price, 18)), 4) + " " + sym;
          const isSeller = account && account.toLowerCase() === l.args.seller.toLowerCase();
          const actionBtn = isSeller
            ? `<button class="btn btn-sm btn-ghost" data-mkt-cancel="${id}">Cancel</button>`
            : `<button class="btn btn-sm" data-mkt-buy="${id}" data-mkt-pay="${l.args.paymentToken}" data-mkt-price="${l.args.price.toString()}">Buy</button>`;
          const nftLabel = marketplaceNFTLabel(l.args.nft);
          return `<tr>
            <td>#${id}</td>
            <td><strong>${nftLabel}</strong> #${l.args.tokenId.toString()}</td>
            <td class="mono">${shortAddr(l.args.seller)}</td>
            <td><strong>${priceStr}</strong>${l.args.paymentToken.toLowerCase() === AQI.toLowerCase() ? '<div style="margin-top:5px;color:#ffd76a;font-size:.8rem;font-weight:700;">Pay in AQI, burn instantly 🔥</div>' : ''}</td>
            <td>${actionBtn}</td>
          </tr>`;
        }).join("");
      }
    }

    const sBody = $("mktSalesBody");
    if (sBody) {
      if (!soldLogs.length) {
        sBody.innerHTML = '<tr><td colspan="5" class="muted">No on-chain sales recorded yet.</td></tr>';
      } else {
        sBody.innerHTML = [...soldLogs].reverse().slice(0, 30).map((l) => {
          const sym = PAYMENT_LABELS[l.args.paymentToken.toLowerCase()] || shortAddr(l.args.paymentToken);
          const priceStr = fmtNum(Number(ethers.formatUnits(l.args.price, 18)), 4) + " " + sym;
          const nftLabel = marketplaceNFTLabel(l.args.nft);
          return `<tr>
            <td>#${l.args.listingId.toString()}</td>
            <td><strong>${nftLabel}</strong> #${l.args.tokenId.toString()}</td>
            <td class="mono">${shortAddr(l.args.seller)} → ${shortAddr(l.args.buyer)}</td>
            <td><strong>${priceStr}</strong></td>
            <td><a href="${EXPLORER}/tx/${l.transactionHash}" target="_blank" rel="noopener">Verify ↗</a></td>
          </tr>`;
        }).join("");
      }
    }
  }

  function marketplaceNFTLabel(nft) {
    const a = nft.toLowerCase();
    if (a === AQINS.toLowerCase()) return ".aqi Name";
    if (a === "0x192c6e00cbb371a9d8863c9b5f805b8f9103dde5") return "AQI Card";
    if (a === "0x21d32798d2cb14b2c2c64fd5c319fc674a7b5611") return "FUSEReserve";
    if (a === "0x87fa4f1403a01b82cbc8e1d147f3e945679373fb") return "Conviction Position";
    return "AQI NFT " + shortAddr(nft);
  }

  async function requireAQIMarketplaceNFT(addr, nft, tokenId) {
    const mkt = new ethers.Contract(addr, MKT_ABI, signer);
    if (!(await mkt.isNFTAllowed(nft, tokenId))) {
      throw new Error("Aquarian Innovation NFTs only (.aqi names and AQI-linked NFTs).");
    }
  }

  $("mktCollection")?.addEventListener("change", () => {
    $("mktNftAddr").value = $("mktCollection").value;
    if (!$("mktCollection").value) $("mktNftAddr").focus();
  });

  async function readBurnQuote(mkt, readProvider, value) {
    const pending = await mkt.pendingBurn(value);
    if (pending === 0n) return { pending, amount: 0n };
    const [amount, path, floor] = await Promise.all([mkt.nextFlushAmount(value), mkt.burnPath(value), mkt.flushFloor(value)]);
    if (amount === 0n) return { pending, amount };
    const router = new ethers.Contract(MKT_ROUTER, MKT_ROUTER_ABI, readProvider);
    const amounts = await router.getAmountsOut(amount, Array.from(path));
    const quote = BigInt(amounts[amounts.length - 1]);
    let minimum = (quote * 98n) / 100n;
    if (minimum < floor) minimum = floor;
    if (minimum === 0n) minimum = 1n;
    return { pending, amount, quote, minimum, floor };
  }

  function burnAmountText(amount, value) {
    return fmtNum(Number(ethers.formatUnits(amount, 18)), 6) + " " + (PAYMENT_LABELS[value.toLowerCase()] || "");
  }

  async function showBurnQueue(autoSelect = false) {
    const preview = $("mktFlushPreview");
    const select = $("mktFlushCurrency");
    const addr = getMarketplaceAddress();
    if (!preview || !select || !/^0x[0-9a-fA-F]{40}$/.test(addr)) return;
    try {
      const p = await getReadProvider();
      if (!p) return;
      const mkt = new ethers.Contract(addr, MKT_ABI, p);
      if (autoSelect) {
        const options = Array.from(select.options).map((o) => o.value);
        const balances = await Promise.all(options.map((v) => mkt.pendingBurn(v)));
        const i = balances.findIndex((b) => b > 0n);
        if (i >= 0) select.value = options[i];
      }
      const value = select.value;
      const q = await readBurnQuote(mkt, p, value);
      if (select.value !== value) return;
      if (q.pending === 0n) {
        preview.textContent = "No queued burn funds for " + PAYMENT_LABELS[value.toLowerCase()] + ".";
      } else if (q.amount === 0n) {
        preview.textContent = "Queued: " + burnAmountText(q.pending, value) + ". Pool liquidity is currently unavailable.";
      } else if (q.floor === 0n) {
        preview.textContent = "Queued: " + burnAmountText(q.pending, value) + ". The price history is warming up; flushing becomes available 30 minutes after marketplace deployment.";
      } else {
        preview.textContent = "Queued: " + burnAmountText(q.pending, value) + " · This flush: " + burnAmountText(q.amount, value) +
          " → about " + fmtNum(Number(ethers.formatUnits(q.quote, 18)), 4) + " AQI · Minimum burn: " +
          fmtNum(Number(ethers.formatUnits(q.minimum, 18)), 4) + " AQI";
      }
    } catch (e) {
      preview.textContent = "Unable to load the live burn quote. " + (e.shortMessage || e.message || "");
    }
  }

  async function marketplacePublicAction(kind, value) {
    const addr = getMarketplaceAddress();
    if (!addr) { setText("mktPublicMsg", "Marketplace contract is launching soon."); return; }
    const flushBtn = $("mktFlushBtn");
    if (kind === "flush" && flushBtn && flushBtn.disabled) return;
    try {
      if (kind === "flush" && flushBtn) flushBtn.disabled = true;
      if (!signer) await connectWallet();
      if (!signer) return;
      const mkt = new ethers.Contract(addr, MKT_ABI, signer);
      let tx;
      if (kind === "flush") {
        setText("mktPublicMsg", "Getting a live quote…");
        const q = await readBurnQuote(mkt, signer.provider, value);
        if (q.pending === 0n) { setText("mktPublicMsg", "No queued burn funds for " + PAYMENT_LABELS[value.toLowerCase()] + "."); return; }
        if (q.amount === 0n) throw new Error("Pool liquidity is currently unavailable.");
        if (q.floor === 0n) throw new Error("The 30-minute price history is still warming up. Try again shortly.");
        if (q.quote < q.floor) throw new Error("The live price is below the time-weighted protection floor. The burn funds remain queued; try again later.");
        const block = await signer.provider.getBlock("latest");
        const deadline = BigInt(block.timestamp + 5 * 60);
        setText("mktPublicMsg", "Buying and burning at least " + fmtNum(Number(ethers.formatUnits(q.minimum, 18)), 4) + " AQI…");
        tx = await mkt.flushBurn(value, q.minimum, deadline, q.amount);
      } else {
        if (!/^[0-9]+$/.test(value)) throw new Error("Enter a listing ID.");
        setText("mktPublicMsg", "Cleaning up expired listing…");
        tx = await mkt.expire(BigInt(value));
      }
      await tx.wait();
      setText("mktPublicMsg", kind === "flush" ? "AQI burn confirmed." : "Expired listing cleaned up.");
      loadMarketplace();
    } catch (e) { setText("mktPublicMsg", "Error: " + (e.shortMessage || e.message)); }
    finally {
      if (kind === "flush" && flushBtn) flushBtn.disabled = false;
    }
  }

  $("mktFlushBtn")?.addEventListener("click", () => marketplacePublicAction("flush", $("mktFlushCurrency").value));
  $("mktFlushCurrency")?.addEventListener("change", () => showBurnQueue());
  $("mktBuyCurrency")?.addEventListener("change", () => loadMarketplace().catch((e) => toast(e.shortMessage || e.message)));
  if ($("mktCurrency")) $("mktCurrency").value = AQI;
  if ($("mktBuyCurrency")) $("mktBuyCurrency").value = AQI;
  let burnQueueInitialized = false;
  document.querySelectorAll('[data-tab="marketplace"], [data-tab-link="marketplace"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      showBurnQueue(!burnQueueInitialized);
      burnQueueInitialized = true;
    });
  });
  $("mktExpireBtn")?.addEventListener("click", () => marketplacePublicAction("expire", $("mktExpireId").value.trim()));

  $("mktRefreshBtn")?.addEventListener("click", () => loadMarketplace().catch(() => {}));

  $("mktApproveBtn")?.addEventListener("click", async () => {
    const addr = getMarketplaceAddress();
    if (!addr) return;
    if (!signer) await connectWallet();
    if (!signer) return;
    try {
      const nft = new ethers.Contract($("mktNftAddr").value.trim(), ERC721_ABI, signer);
      const tokenId = BigInt($("mktTokenId").value.trim());
      await requireAQIMarketplaceNFT(addr, $("mktNftAddr").value.trim(), tokenId);
      setText("mktActionMsg", "Sending NFT approval…");
      const tx = await nft.approve(addr, tokenId);
      await tx.wait();
      setText("mktActionMsg", "NFT approved! Now click 2. Create Listing.");
      toast("NFT approved");
    } catch (e) { setText("mktActionMsg", "Error: " + (e.shortMessage || e.message)); }
  });

  $("mktListBtn")?.addEventListener("click", async () => {
    const addr = getMarketplaceAddress();
    if (!addr) return;
    if (!signer) await connectWallet();
    if (!signer) return;
    try {
      const mkt = new ethers.Contract(addr, MKT_ABI, signer);
      const nftAddr = $("mktNftAddr").value.trim();
      const tokenId = BigInt($("mktTokenId").value.trim());
      const pay = $("mktCurrency").value;
      const price = ethers.parseUnits($("mktPrice").value.trim(), 18);
      await requireAQIMarketplaceNFT(addr, nftAddr, tokenId);
      setText("mktActionMsg", "Creating listing on-chain…");
      const tx = await mkt.list(nftAddr, tokenId, pay, price);
      await tx.wait();
      setText("mktActionMsg", "Listing live on-chain!");
      toast("Listed!");
      loadMarketplace();
    } catch (e) { setText("mktActionMsg", "Error: " + (e.shortMessage || e.message)); }
  });

  document.addEventListener("click", async (e) => {
    const buyBtn = e.target.closest("[data-mkt-buy]");
    const cancelBtn = e.target.closest("[data-mkt-cancel]");
    const addr = getMarketplaceAddress();
    if (!addr || (!buyBtn && !cancelBtn)) return;
    if (!signer) await connectWallet();
    if (!signer) return;
    const mkt = new ethers.Contract(addr, MKT_ABI, signer);
    try {
      if (cancelBtn) {
        const tx = await mkt.cancel(BigInt(cancelBtn.dataset.mktCancel));
        await tx.wait();
        toast("Listing cancelled");
        loadMarketplace();
      } else if (buyBtn) {
        const id = BigInt(buyBtn.dataset.mktBuy);
        const pay = buyBtn.dataset.mktPay;
        const price = BigInt(buyBtn.dataset.mktPrice);
        if (pay === ethers.ZeroAddress) {
          const tx = await mkt.buy(id, price, ethers.ZeroAddress, id, { value: price });
          await tx.wait();
        } else {
          const erc = new ethers.Contract(pay, ERC20_ABI, signer);
          const allow = await erc.allowance(account, addr);
          if (allow < price) {
            const atx = await erc.approve(addr, price);
            await atx.wait();
          }
          const tx = await mkt.buy(id, price, pay, id);
          await tx.wait();
        }
        toast("Purchase confirmed!");
        loadMarketplace();
      }
    } catch (err) {
      toast(err.shortMessage || err.message || "Transaction failed");
    }
  });

  // ---- Animated burned total ----
  let lastBurned = null;
  let burnAnimation = 0;
  function showBurned(value) {
    const ids = ["homeBurned", "statBurned"];
    if (lastBurned === value) return;
    const previous = lastBurned;
    lastBurned = value;
    cancelAnimationFrame(burnAnimation);
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (previous === null || reduced || document.hidden) {
      ids.forEach((id) => setText(id, fmtNum(value) + " AQI"));
      return;
    }
    ids.forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.classList.remove("burn-pulse");
      void el.offsetWidth;
      el.classList.add("burn-pulse");
    });
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 1000);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = t === 1 ? value : previous + (value - previous) * eased;
      ids.forEach((id) => setText(id, fmtNum(current) + " AQI"));
      if (t < 1) burnAnimation = requestAnimationFrame(step);
    };
    burnAnimation = requestAnimationFrame(step);
  }

  // ---- Live Burn Feed ----
  const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  const FEED_BURNS = (C.burnAddresses || [
    "0x000000000000000000000000000000000000dEaD",
    "0x0000000000000000000000000000000000000000",
    "0x0000000000000000000000000000000000000369"
  ]).map((a) => a.toLowerCase());
  const burnEvents = new Map();
  let feedBusy = false;
  let feedReady = false;
  const blockTimes = new Map();

  async function feedJson(url, options = {}) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    try {
      const res = await fetch(url, { ...options, signal: ctl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function scanBurns() {
    const results = await Promise.allSettled(FEED_BURNS.map((dest) =>
      feedJson("https://api.scan.pulsechain.com/api/v2/addresses/" + dest +
        "/token-transfers?type=ERC-20&filter=to&token=" + AQI)
    ));
    if (!results.some((x) => x.status === "fulfilled" && Array.isArray(x.value.items))) {
      throw new Error("PulseScan unavailable");
    }
    const out = [];
    results.forEach((res) => {
      if (res.status !== "fulfilled" || !Array.isArray(res.value.items)) return;
      res.value.items.forEach((x) => {
        try {
          const token = String(x.token?.address_hash || x.token?.address || "").toLowerCase();
          const to = String(x.to?.hash || "").toLowerCase();
          const tx = String(x.transaction_hash || x.tx_hash || "").toLowerCase();
          const time = Date.parse(x.timestamp);
          if (token !== AQI.toLowerCase() || !FEED_BURNS.includes(to)) return;
          if (!/^0x[0-9a-f]{64}$/.test(tx) || !Number.isFinite(time)) return;
          const index = Number(x.log_index || 0);
          out.push({ id: tx + ":" + index, tx, time, index, amount: BigInt(x.total.value) });
        } catch {}
      });
    });
    return out;
  }

  function feedRpc(method, params) {
    return (async () => {
      const p = await getReadProvider();
      if (!p) throw new Error("RPC unavailable");
      return p.send(method, params);
    })();
  }

  let lastLogBlock = null;
  async function recentLogBurns(initial) {
    const latest = parseInt(await feedRpc("eth_blockNumber", []), 16);
    let from = initial || lastLogBlock === null ? Math.max(0, latest - 100000) : Math.max(0, lastLogBlock - 2);
    if (!initial && latest - from > 100000) from = latest - 100000;
    const logs = await feedRpc("eth_getLogs", [{
      address: AQI,
      fromBlock: "0x" + from.toString(16),
      toBlock: "0x" + latest.toString(16),
      topics: [TRANSFER_TOPIC, null, FEED_BURNS.map((a) => ethers.zeroPadValue(a, 32))]
    }]);
    lastLogBlock = latest;
    const selected = logs.filter((l) => !l.removed && String(l.address).toLowerCase() === AQI.toLowerCase())
      .sort((a, b) => (parseInt(b.blockNumber, 16) - parseInt(a.blockNumber, 16)) ||
        (parseInt(b.logIndex, 16) - parseInt(a.logIndex, 16)))
      .slice(0, 10);
    const blocks = [...new Set(selected.map((l) => l.blockNumber))];
    await Promise.all(blocks.map(async (b) => {
      if (blockTimes.has(b)) return;
      const block = await feedRpc("eth_getBlockByNumber", [b, false]);
      if (block) blockTimes.set(b, parseInt(block.timestamp, 16) * 1000);
    }));
    return selected.filter((l) => blockTimes.has(l.blockNumber)).map((l) => {
      const tx = l.transactionHash.toLowerCase();
      const index = parseInt(l.logIndex, 16);
      return { id: tx + ":" + index, tx, time: blockTimes.get(l.blockNumber), index, amount: BigInt(l.data) };
    });
  }

  function ago(time) {
    const sec = Math.max(0, Math.floor((Date.now() - time) / 1000));
    if (sec < 60) return "just now";
    const min = Math.floor(sec / 60);
    if (min < 60) return min + " min ago";
    const hr = Math.floor(min / 60);
    if (hr < 24) return hr + (hr === 1 ? " hr ago" : " hrs ago");
    const d = Math.floor(hr / 24);
    return d + (d === 1 ? " day ago" : " days ago");
  }

  function burnAmount(wei) {
    const n = Number(ethers.formatUnits(wei, 18));
    if (n > 0 && n < 0.01) return "<0.01 AQI";
    return n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " AQI";
  }

  function burnTimeEl(b) {
    const el = document.createElement("time");
    el.className = "burn-time";
    el.dateTime = new Date(b.time).toISOString();
    el.dataset.time = String(b.time);
    el.title = new Date(b.time).toLocaleString("en-US", { timeZone: "America/New_York" }) + " ET";
    el.textContent = ago(b.time);
    return el;
  }

  function burnLink(b, duplicate) {
    const a = document.createElement("a");
    a.href = "https://scan.pulsechain.com/tx/" + b.tx;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = "View tx ↗";
    if (duplicate) a.tabIndex = -1;
    return a;
  }

  function updateBurnTimes() {
    document.querySelectorAll(".burn-time").forEach((el) => {
      el.textContent = ago(Number(el.dataset.time));
    });
  }

  function renderBurns(newIds) {
    const list = [...burnEvents.values()]
      .sort((a, b) => (b.time - a.time) || (b.index - a.index))
      .slice(0, 10);
    const rows = $("burnFeedRows");
    const track = $("burnTickerTrack");
    if (!rows || !track) return;

    rows.replaceChildren();
    track.replaceChildren();
    if (!list.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 3;
      td.className = "muted";
      td.textContent = "No recent burns found.";
      tr.appendChild(td);
      rows.appendChild(tr);
      track.classList.remove("moving");
      track.textContent = "No recent burns found.";
      return;
    }

    list.forEach((b) => {
      const tr = document.createElement("tr");
      if (newIds.has(b.id)) tr.className = "burn-new";
      const cells = [document.createElement("td"), document.createElement("td"), document.createElement("td")];
      const amount = document.createElement("strong");
      amount.textContent = "🔥 " + burnAmount(b.amount);
      cells[0].appendChild(amount);
      cells[1].appendChild(burnTimeEl(b));
      cells[2].appendChild(burnLink(b, false));
      tr.append(...cells);
      rows.appendChild(tr);
    });

    // Repeat short lists so even a single burn fills the scrolling strip.
    const repeats = Math.max(1, Math.ceil(6 / list.length));
    for (let copy = 0; copy < 2; copy++) {
      const group = document.createElement("div");
      group.className = "burn-ticker-group";
      const hidden = copy === 1;
      if (hidden) group.setAttribute("aria-hidden", "true");
      for (let k = 0; k < repeats; k++) {
        list.forEach((b) => {
          const item = document.createElement("span");
          item.className = "burn-ticker-item" + (newIds.has(b.id) ? " burn-new" : "");
          const duplicated = hidden || k > 0;
          if (k > 0 && !hidden) item.setAttribute("aria-hidden", "true");
          const amount = document.createElement("strong");
          amount.textContent = "🔥 " + burnAmount(b.amount);
          item.append(amount, burnTimeEl(b), burnLink(b, duplicated));
          group.appendChild(item);
        });
      }
      track.appendChild(group);
    }
    track.classList.add("moving");
  }

  async function loadBurns() {
    if (feedBusy || document.hidden) return;
    feedBusy = true;
    try {
      let incoming = [];
      // After the backfill, check the chain directly so new burns appear without waiting for the explorer.
      let scanOk = false;
      let rpcOk = false;
      if (!feedReady) {
        try {
          incoming = await scanBurns();
          scanOk = true;
          try { lastLogBlock = parseInt(await feedRpc("eth_blockNumber", []), 16) - 5; } catch {}
        } catch {
          incoming = await recentLogBurns(true);
          rpcOk = true;
        }
      } else {
        const [scan, logs] = await Promise.allSettled([
          scanBurns(),
          recentLogBurns(lastLogBlock === null)
        ]);
        if (scan.status === "fulfilled") { incoming.push(...scan.value); scanOk = true; }
        if (logs.status === "fulfilled") { incoming.push(...logs.value); rpcOk = true; }
        if (!scanOk && !rpcOk) throw new Error("Burn feed unavailable");
      }

      const newIds = new Set();
      incoming.forEach((b) => {
        if (!burnEvents.has(b.id)) {
          burnEvents.set(b.id, b);
          if (feedReady) newIds.add(b.id);
        }
      });
      if (!feedReady || newIds.size) renderBurns(newIds);
      else updateBurnTimes();
      feedReady = true;
      setText("burnFeedStatus", "Live · every 15 sec");
      if (newIds.size) refreshLive();
    } catch {
      setText("burnFeedStatus", "Retrying…");
      if (!feedReady) {
        setText("burnTickerTrack", "Burn feed temporarily unavailable. Retrying…");
        const cell = document.querySelector("#burnFeedRows td");
        if (cell) cell.textContent = "Burn feed temporarily unavailable. Retrying…";
      }
    } finally {
      feedBusy = false;
    }
  }

  // ---- Auto-refresh while this page is visible ----
  let refreshTimer = null;
  let statsBusy = false;
  let statsAgain = false;

  function refreshStats() {
    if (document.hidden) return;
    if (statsBusy) { statsAgain = true; return; }
    statsBusy = true;
    loadLiveStats().catch(() => {}).finally(() => {
      statsBusy = false;
      if (statsAgain) {
        statsAgain = false;
        refreshStats();
      }
    });
  }

  function refreshLive() {
    refreshStats();
  }

  function liveTick() {
    if (document.hidden) return;
    updateBurnTimes();
    refreshStats();
    loadBurns();
  }

  function startLive() {
    if (document.hidden || refreshTimer !== null) return;
    liveTick();
    refreshTimer = setInterval(liveTick, 15000);
  }

  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("live-paused", document.hidden);
    if (document.hidden) {
      if (refreshTimer !== null) clearInterval(refreshTimer);
      refreshTimer = null;
    } else {
      startLive();
    }
  });

  // ---- Init ----
  renderStaticTables();
  updateMarketplaceButtons();
  activateTab(location.hash.replace("#", "") || "home", false);
  startLive();
})();
