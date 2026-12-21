(function () {
  const chain = window.AQIChain;
  const yearCosts = [1, 2, 3, 4, 5];

  const state = {
    account: "",
    years: 1,
    name: "",
    available: false,
    expiry: 0n,
    owner: "",
  };

  const els = {
    connect: document.getElementById("connect-btn"),
    wallet: document.getElementById("wallet-line"),
    banner: document.getElementById("contract-banner"),
    burned: document.getElementById("stat-burned"),
    names: document.getElementById("stat-names"),
    search: document.getElementById("search-input"),
    searchBtn: document.getElementById("search-btn"),
    searchStatus: document.getElementById("search-status"),
    searchResult: document.getElementById("search-result"),
    yearRow: document.getElementById("year-row"),
    register: document.getElementById("register-btn"),
    tx: document.getElementById("tx-status"),
    mine: document.getElementById("my-names"),
    previewName: document.getElementById("preview-name"),
    previewResolve: document.getElementById("preview-resolve"),
    previewExpiry: document.getElementById("preview-expiry"),
    marquee: document.getElementById("marquee-track"),
    walletList: document.getElementById("wallet-list"),
    ladder: document.getElementById("burn-ladder"),
  };

  const exampleNames = [
    "aquarian.aqi",
    "pulsechain.aqi",
    "hexbond.aqi",
    "libertyswap.aqi",
    "pdai.aqi",
    "weezy.aqi",
  ];

  function contractAddress() {
    const params = new URLSearchParams(window.location.search);
    const override = params.get("contract");
    if (chain.isAddress(override)) return override;
    if (chain.isAddress(window.CONTRACT_ADDRESS)) return window.CONTRACT_ADDRESS;
    return "";
  }

  function setStatus(el, message, kind) {
    el.textContent = message || "";
    el.className = "status" + (kind ? " " + kind : "");
  }

  function formatBurnLabel(amount) {
    const whole = amount / 10n ** 18n;
    if (whole >= 1000000n && whole % 1000000n === 0n) return (whole / 1000000n).toString() + "M";
    if (whole % 1000n === 0n) return (whole / 1000n).toString() + "k";
    return whole.toString();
  }

  function renderYears() {
    const shortName = state.name && state.name.length === 3;
    if (els.ladder) {
      els.ladder.textContent = shortName
        ? "3-character names: 1 yr = 1M AQI · 2 yrs = 2M · 3 yrs = 3M · 4 yrs = 4M · 5 yrs = 5M AQI. 100% burned to 0x0000…dEaD."
        : "4+ character names: 1 yr = 200k AQI · 2 yrs = 400k · 3 yrs = 600k · 4 yrs = 800k · 5 yrs = 1M AQI. 3-character names burn 1M AQI per year. 100% burned to 0x0000…dEaD.";
    }
    els.yearRow.innerHTML = "";
    yearCosts.forEach(function (years) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "year" + (state.years === years ? " active" : "");
      const cost = chain.localBurnCost(state.name || "name", years);
      button.innerHTML =
        "<strong>" + years + (years === 1 ? " year" : " years") + "</strong>" +
        "<span>" + formatBurnLabel(cost) + " AQI</span>" +
        "<em>Burned to 0x0000…dEaD</em>";
      button.addEventListener("click", function () {
        state.years = years;
        renderYears();
        updateRegisterButton();
      });
      els.yearRow.appendChild(button);
    });
  }

  function renderWalletChoices(wallets) {
    if (!els.walletList) return;
    els.walletList.innerHTML = "";
    if (!wallets.length) return;
    wallets.forEach(function (wallet) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "wallet-choice";
      button.setAttribute("data-wallet", wallet.info.uuid);
      const icon = wallet.info.icon
        ? "<img src='" + wallet.info.icon + "' alt='' width='28' height='28'>"
        : "<span class='wallet-fallback'>" + (wallet.info.name || "W").slice(0, 1) + "</span>";
      button.innerHTML = icon + "<span>" + (wallet.info.name || "PulseChain Wallet") + "</span>";
      button.addEventListener("click", function () {
        connect(wallet.info.uuid);
      });
      els.walletList.appendChild(button);
    });
  }

  function updateRegisterButton() {
    const ready = Boolean(contractAddress() && state.account && state.name);
    if (!ready) {
      els.register.disabled = true;
      els.register.textContent = "Burn & Mint .aqi NFT";
      return;
    }
    const now = BigInt(Math.floor(Date.now() / 1000));
    const mine = state.owner && state.account && state.owner.toLowerCase() === state.account.toLowerCase();
    if (state.available) {
      els.register.disabled = false;
      els.register.textContent = "Burn & Mint .aqi NFT · " + state.years + " yr";
    } else if (mine && state.expiry + 28n * 24n * 60n * 60n >= now) {
      els.register.disabled = false;
      els.register.textContent = "Renew · " + state.years + " yr";
    } else {
      els.register.disabled = true;
      els.register.textContent = "Name unavailable";
    }
  }

  async function call(signature, values, decoder) {
    const to = contractAddress();
    const data = chain.encodeCall(signature, values || []);
    const raw = await chain.ethCall(to, data);
    return decoder(raw);
  }

  async function loadStats() {
    if (!contractAddress()) {
      els.burned.textContent = "—";
      els.names.textContent = "—";
      return;
    }
    try {
      const burned = await call("totalAQIBurned()", [], chain.decodeUint);
      const total = await call("totalRegistered()", [], chain.decodeUint);
      els.burned.textContent = chain.formatAqi(burned);
      els.names.textContent = total.toString();
    } catch (error) {
      els.burned.textContent = "Unavailable";
      els.names.textContent = "Unavailable";
    }
  }

  function updatePreview(raw, resolved) {
    const typed = String(raw || "").trim();
    const name = chain.normalizeName(typed);
    const label = name ? name + ".aqi" : (typed ? typed : "yourname.aqi");
    els.previewName.textContent = label;
    const target = resolved && resolved !== "0x0000000000000000000000000000000000000000"
      ? resolved
      : "0x…";
    els.previewResolve.textContent = label + " → " + target;
    if (!typed) {
      els.previewExpiry.textContent = "Preview updates as you type";
    } else if (!name) {
      els.previewExpiry.textContent = "Name is not valid yet";
    }
  }

  function renderMarquee() {
    const items = exampleNames.concat(exampleNames).map(function (item) {
      return "<span>" + item + "</span>";
    }).join("");
    els.marquee.innerHTML = items;
  }

  async function lookupName(raw) {
    const name = chain.normalizeName(raw);
    state.name = name;
    renderYears();
    state.available = false;
    state.expiry = 0n;
    state.owner = "";
    els.searchResult.hidden = true;
    updatePreview(raw);

    if (!raw.trim()) {
      setStatus(els.searchStatus, "Enter 3–32 characters: a–z, 0–9, and hyphens.");
      updateRegisterButton();
      return;
    }
    if (!name) {
      setStatus(els.searchStatus, "That name is not valid. Use 3–32 lowercase letters, digits, or hyphens.", "bad");
      updateRegisterButton();
      return;
    }
    if (!contractAddress()) {
      setStatus(els.searchStatus, name + ".aqi is ready to check after the contract is deployed.", "bad");
      els.previewExpiry.textContent = "Waiting for the live contract";
      updateRegisterButton();
      return;
    }

    try {
      const available = await call("isAvailable(string)", [name], chain.decodeBool);
      const expiry = await call("expiresAt(string)", [name], chain.decodeUint);
      const resolved = await call("resolve(string)", [name], chain.decodeAddress);
      let owner = "";
      if (expiry !== 0n) {
        const tokenId = await call("tokenIdOf(string)", [name], chain.decodeUint);
        try {
          owner = await call("ownerOf(uint256)", [tokenId], chain.decodeAddress);
        } catch (error) {
          owner = "";
        }
      }
      state.available = available;
      state.expiry = expiry;
      state.owner = owner;

      let message;
      let kind = "ok";
      if (available && expiry === 0n) {
        message = name + ".aqi is available.";
      } else if (available) {
        message = name + ".aqi expired and can be registered again.";
      } else if (expiry !== 0n && BigInt(Math.floor(Date.now() / 1000)) > expiry) {
        message = name + ".aqi is in the 28-day grace period. Only the current owner can renew.";
        kind = "";
      } else {
        message = name + ".aqi is registered until " + chain.formatDate(expiry) + ".";
        kind = "";
      }
      setStatus(els.searchStatus, message, kind);
      updatePreview(name, resolved);
      els.previewExpiry.textContent = expiry ? "Expires " + chain.formatDate(expiry) : "Available to register";

      els.searchResult.hidden = false;
      els.searchResult.innerHTML =
        "<p><strong>" + name + ".aqi</strong></p>" +
        "<p class='muted'>Expires: " + (expiry ? chain.formatDate(expiry) : "—") + "</p>" +
        "<p class='muted'>Resolves to: " + (resolved === "0x0000000000000000000000000000000000000000" ? "—" : resolved) + "</p>" +
        "<p class='muted'>Owner: " + (owner || "—") + "</p>";
    } catch (error) {
      setStatus(els.searchStatus, error.message || "Could not read the contract.", "bad");
    }
    updateRegisterButton();
  }

  async function ensureAllowance(cost) {
    const data = chain.encodeCall("allowance(address,address)", [state.account, contractAddress()]);
    const raw = await chain.ethCall(chain.AQI_TOKEN, data);
    const allowance = chain.decodeUint(raw);
    if (allowance >= cost) return;
    setStatus(els.tx, "Approve AQI in your wallet…");
    const approveData = chain.encodeCall("approve(address,uint256)", [contractAddress(), cost]);
    const receipt = await chain.sendTx(state.account, chain.AQI_TOKEN, approveData);
    setStatus(els.tx, "Approval confirmed: " + receipt.transactionHash);
  }

  async function registerOrRenew() {
    if (!state.account) {
      await connect();
      if (!state.account) return;
    }
    let cost = chain.localBurnCost(state.name, state.years);
    try {
      cost = await call("burnCost(string,uint256)", [state.name, state.years], chain.decodeUint);
    } catch (error) {
      cost = chain.localBurnCost(state.name, state.years);
    }
    try {
      els.register.disabled = true;
      await ensureAllowance(cost);
      const mine = state.owner && state.owner.toLowerCase() === state.account.toLowerCase();
      const signature = state.available ? "register(string,uint256)" : "renew(string,uint256)";
      if (!state.available && !mine) throw new Error("Only the current owner can renew this name.");
      setStatus(els.tx, state.available ? "Burn AQI and mint your .aqi NFT…" : "Renewing name…");
      const data = chain.encodeCall(signature, [state.name, state.years]);
      const receipt = await chain.sendTx(state.account, contractAddress(), data);
      setStatus(
        els.tx,
        "Confirmed. View on PulseScan: " + chain.PULSE.explorer + "/tx/" + receipt.transactionHash,
        "ok"
      );
      await lookupName(state.name);
      await loadStats();
      await loadMine();
    } catch (error) {
      setStatus(els.tx, error.message || "Transaction failed.", "bad");
    }
    updateRegisterButton();
  }

  async function connect(uuid) {
    try {
      state.account = await chain.connectWallet(uuid);
      els.wallet.textContent = "Connected " + state.account + " on PulseChain 369";
      els.connect.textContent = "Wallet Connected";
      updateRegisterButton();
      await loadMine();
    } catch (error) {
      setStatus(els.tx, error.message || "Wallet connection failed.", "bad");
    }
  }

  function field(label, id, value, placeholder) {
    return (
      "<div class='field'><label for='" + id + "'>" + label + "</label>" +
      "<input id='" + id + "' value='" + (value || "") + "' placeholder='" + (placeholder || "") + "'></div>"
    );
  }

  async function loadMine() {
    els.mine.innerHTML = "";
    if (!contractAddress() || !state.account) {
      els.mine.innerHTML = "<p class='muted'>Connect on PulseChain to load names owned by this wallet.</p>";
      return;
    }
    try {
      const names = await call("namesOf(address)", [state.account], chain.decodeStringArray);
      const primary = await call("reverseResolve(address)", [state.account], chain.decodeString);
      if (!names.length) {
        els.mine.innerHTML = "<p class='muted'>This wallet does not own any .aqi names yet.</p>";
        return;
      }
      for (const name of names) {
        const expiry = await call("expiresAt(string)", [name], chain.decodeUint);
        const target = await call("targetOf(string)", [name], chain.decodeAddress);
        const x = await call("getText(string,string)", [name, "x"], chain.decodeString);
        const telegram = await call("getText(string,string)", [name, "telegram"], chain.decodeString);
        const avatar = await call("getText(string,string)", [name, "avatar"], chain.decodeString);
        const url = await call("getText(string,string)", [name, "url"], chain.decodeString);
        const card = document.createElement("article");
        card.className = "name-card";
        const safe = name.replace(/[^a-z0-9-]/g, "");
        card.innerHTML =
          "<h3>" + name + ".aqi</h3>" +
          "<p class='muted'>Expires " + chain.formatDate(expiry) + (primary === name ? " · Primary name" : "") + "</p>" +
          field("Target address", "target-" + safe, target === "0x0000000000000000000000000000000000000000" ? "" : target, "0x…") +
          field("X", "x-" + safe, x, "@handle") +
          field("Telegram", "tg-" + safe, telegram, "username") +
          field("Avatar URL", "avatar-" + safe, avatar, "https://") +
          field("Website", "url-" + safe, url, "https://") +
          "<div class='btn-row' style='margin-top:12px;'>" +
          "<button type='button' class='btn btn-solid' data-save='" + name + "'>Save records</button>" +
          "<button type='button' class='btn btn-ghost' data-primary='" + name + "'>Set primary</button>" +
          "<button type='button' class='btn btn-ghost' data-renew='" + name + "'>Renew " + state.years + " yr</button>" +
          "</div>";
        els.mine.appendChild(card);
      }
    } catch (error) {
      els.mine.innerHTML = "<p class='status bad'>" + (error.message || "Could not load names.") + "</p>";
    }
  }

  async function saveRecords(name) {
    const safe = name.replace(/[^a-z0-9-]/g, "");
    const target = document.getElementById("target-" + safe).value.trim();
    const records = {
      x: document.getElementById("x-" + safe).value.trim(),
      telegram: document.getElementById("tg-" + safe).value.trim(),
      avatar: document.getElementById("avatar-" + safe).value.trim(),
      url: document.getElementById("url-" + safe).value.trim(),
    };
    try {
      setStatus(els.tx, "Saving records for " + name + ".aqi…");
      const targetAddr = target || "0x0000000000000000000000000000000000000000";
      if (target && !chain.isAddress(target)) throw new Error("Target must be a 0x address.");
      await chain.sendTx(state.account, contractAddress(), chain.encodeCall("setTarget(string,address)", [name, targetAddr]));
      for (const key of Object.keys(records)) {
        await chain.sendTx(
          state.account,
          contractAddress(),
          chain.encodeCall("setText(string,string,string)", [name, key, records[key]])
        );
      }
      setStatus(els.tx, "Records saved for " + name + ".aqi.", "ok");
      await loadMine();
    } catch (error) {
      setStatus(els.tx, error.message || "Could not save records.", "bad");
    }
  }

  async function setPrimary(name) {
    try {
      setStatus(els.tx, "Setting primary name…");
      await chain.sendTx(state.account, contractAddress(), chain.encodeCall("setPrimaryName(string)", [name]));
      setStatus(els.tx, name + ".aqi is now your primary name.", "ok");
      await loadMine();
    } catch (error) {
      setStatus(els.tx, error.message || "Could not set primary name.", "bad");
    }
  }

  async function renewName(name) {
    state.name = name;
    renderYears();
    state.available = false;
    state.owner = state.account;
    await registerOrRenew();
  }

  function bind() {
    renderMarquee();
    renderYears();
    updatePreview("");
    const address = contractAddress();
    if (!address) {
      els.banner.hidden = false;
      els.banner.innerHTML = "Contract is not deployed yet. Use the <a href='./deploy.html'>1-button deploy page</a>, then open this app with <span class='mono'>?contract=0x…</span>.";
    } else {
      els.banner.hidden = false;
      els.banner.innerHTML = "Live contract <a class='mono' href='" + chain.PULSE.explorer + "/address/" + address + "' target='_blank' rel='noopener noreferrer'>" + address + "</a>";
    }

    chain.startWalletDiscovery(renderWalletChoices);
    els.connect.addEventListener("click", function () { connect(); });
    els.searchBtn.addEventListener("click", function () { lookupName(els.search.value); });
    els.search.addEventListener("input", function () {
      state.name = chain.normalizeName(els.search.value);
      renderYears();
      updatePreview(els.search.value);
      window.clearTimeout(bind.timer);
      bind.timer = window.setTimeout(function () { lookupName(els.search.value); }, 280);
    });
    els.register.addEventListener("click", registerOrRenew);
    els.mine.addEventListener("click", function (event) {
      const save = event.target.closest("[data-save]");
      const primary = event.target.closest("[data-primary]");
      const renew = event.target.closest("[data-renew]");
      if (save) saveRecords(save.getAttribute("data-save"));
      if (primary) setPrimary(primary.getAttribute("data-primary"));
      if (renew) renewName(renew.getAttribute("data-renew"));
    });

    if (window.ethereum) {
      window.ethereum.on && window.ethereum.on("accountsChanged", function (accounts) {
        state.account = accounts[0] || "";
        els.wallet.textContent = state.account ? "Connected " + state.account + " on PulseChain 369" : "Wallet not connected";
        updateRegisterButton();
        loadMine();
      });
    }

    loadStats();
    updateRegisterButton();
  }

  bind();
})();
