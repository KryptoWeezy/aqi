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

  const MKT_ABI = [
    "function list(address nft, uint256 tokenId, address paymentToken, uint256 price) external returns (uint256)",
    "function cancel(uint256 listingId) external",
    "function buy(uint256 listingId) external payable",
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
    const valid = ["home", "dex", "vault", "names", "marketplace", "stats", "newsletter", "zodiac"];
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

      const [burnBals, poolBals, aqinsReg, aqinsBurn] = await Promise.all([
        Promise.all(burnAddrs.map((a) => aqi.balanceOf(a).catch(() => 0n))),
        Promise.all(allPools.map((a) => aqi.balanceOf(a).catch(() => 0n))),
        new ethers.Contract(AQINS, AQINS_ABI, p).totalRegistered().catch(() => null),
        new ethers.Contract(AQINS, AQINS_ABI, p).totalAQIBurned().catch(() => null)
      ]);

      const burnedWei = burnBals.reduce((a, b) => a + b, 0n);
      const burned = Number(ethers.formatUnits(burnedWei, 18));
      setText("homeBurned", fmtNum(burned) + " AQI");
      setText("statBurned", fmtNum(burned) + " AQI");
      const bp = ((burned / TOTAL_SUPPLY) * 100).toFixed(2) + "% of initial supply";
      setText("homeBurnedPct", bp);
      setText("statBurnedPct", bp);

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
        } catch {}
      }));
      const circ = Math.max(0, totalPoolAqi - vaultAqi);
      setText("homeCirc", fmtNum(circ) + " AQI");
      setText("statCirc", fmtNum(circ) + " AQI");
      setText("statCircPct", ((circ / TOTAL_SUPPLY) * 100).toFixed(2) + "% of supply in open pools");
      setText("statVault", fmtNum(vaultAqi) + " AQI");
      setText("vaultLockedAqi", fmtNum(vaultAqi) + " AQI");

      if (aqinsReg !== null) setText("aqinsCount", fmtNum(Number(aqinsReg)));
      if (aqinsBurn !== null) setText("aqinsBurned", fmtNum(Number(ethers.formatUnits(aqinsBurn, 18))) + " AQI");
      setText("statsUpdated", "Live · " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    } catch {}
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
    const active = activeCandidates.filter((_, i) => execFlags[i]);

    const lBody = $("mktListingsBody");
    if (lBody) {
      if (!active.length) {
        lBody.innerHTML = '<tr><td colspan="5" class="muted">No active listings right now. List an ERC-721 or .aqi name above!</td></tr>';
      } else {
        lBody.innerHTML = active.map((l) => {
          const id = l.args.listingId.toString();
          const sym = PAYMENT_LABELS[l.args.paymentToken.toLowerCase()] || shortAddr(l.args.paymentToken);
          const priceStr = fmtNum(Number(ethers.formatUnits(l.args.price, 18)), 4) + " " + sym;
          const isSeller = account && account.toLowerCase() === l.args.seller.toLowerCase();
          const actionBtn = isSeller
            ? `<button class="btn btn-sm btn-ghost" data-mkt-cancel="${id}">Cancel</button>`
            : `<button class="btn btn-sm" data-mkt-buy="${id}" data-mkt-pay="${l.args.paymentToken}" data-mkt-price="${l.args.price.toString()}">Buy</button>`;
          const nftLabel = l.args.nft.toLowerCase() === AQINS.toLowerCase() ? ".aqi Name" : shortAddr(l.args.nft);
          return `<tr>
            <td>#${id}</td>
            <td><strong>${nftLabel}</strong> #${l.args.tokenId.toString()}</td>
            <td class="mono">${shortAddr(l.args.seller)}</td>
            <td><strong>${priceStr}</strong></td>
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
          const nftLabel = l.args.nft.toLowerCase() === AQINS.toLowerCase() ? ".aqi Name" : shortAddr(l.args.nft);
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

  $("mktRefreshBtn")?.addEventListener("click", () => loadMarketplace().catch(() => {}));

  $("mktApproveBtn")?.addEventListener("click", async () => {
    const addr = getMarketplaceAddress();
    if (!addr) return;
    if (!signer) await connectWallet();
    if (!signer) return;
    try {
      const nft = new ethers.Contract($("mktNftAddr").value.trim(), ERC721_ABI, signer);
      const tokenId = BigInt($("mktTokenId").value.trim());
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
          const tx = await mkt.buy(id, { value: price });
          await tx.wait();
        } else {
          const erc = new ethers.Contract(pay, ERC20_ABI, signer);
          const allow = await erc.allowance(account, addr);
          if (allow < price) {
            const atx = await erc.approve(addr, price);
            await atx.wait();
          }
          const tx = await mkt.buy(id);
          await tx.wait();
        }
        toast("Purchase confirmed!");
        loadMarketplace();
      }
    } catch (err) {
      toast(err.shortMessage || err.message || "Transaction failed");
    }
  });

  // ---- Init ----
  renderStaticTables();
  updateMarketplaceButtons();
  activateTab(location.hash.replace("#", "") || "home", false);
  loadLiveStats();
})();
