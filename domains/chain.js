(function (global) {
  const AQI_TOKEN = "0x4F9c985a762875f0A12C11eBA850b2945aEFD964";
  const BURN_ADDRESS = "0x000000000000000000000000000000000000dEaD";
  const PULSE = {
    chainId: "0x171",
    chainIdDec: 369,
    chainName: "PulseChain",
    rpcUrl: "https://rpc.pulsechain.com",
    explorer: "https://scan.pulsechain.com",
    nativeCurrency: { name: "Pulse", symbol: "PLS", decimals: 18 },
  };
  const BURN_PER_YEAR = 200000n * 10n ** 18n;
  const THREE_CHAR_BURN_PER_YEAR = 1000000n * 10n ** 18n;
  const discoveredWallets = [];
  let selectedProvider = null;
  let discoveryStarted = false;
  const SELECTORS = {
    "allowance(address,address)": "0xdd62ed3e",
    "approve(address,uint256)": "0x095ea7b3",
    "balanceOf(address)": "0x70a08231",
  };

  function artifact() {
    return global.AQI_NS_ARTIFACT || { abi: [], bytecode: "0x", selectors: {} };
  }

  function selector(signature) {
    return artifact().selectors[signature] || SELECTORS[signature];
  }

  function pad32(hex) {
    return hex.replace(/^0x/, "").padStart(64, "0");
  }

  function encodeAddress(value) {
    return pad32(value.toLowerCase());
  }

  function encodeUint(value) {
    return pad32(BigInt(value).toString(16));
  }

  function encodeString(value) {
    const bytes = new TextEncoder().encode(value);
    let hex = "";
    for (const b of bytes) hex += b.toString(16).padStart(2, "0");
    const len = encodeUint(bytes.length);
    const padded = hex.padEnd(Math.ceil(hex.length / 64) * 64, "0");
    return len + padded;
  }

  function encodeCall(signature, values) {
    const types = signature.slice(signature.indexOf("(") + 1, -1);
    const typeList = types ? types.split(",") : [];
    const sel = selector(signature);
    if (!sel) throw new Error("Missing selector for " + signature);

    const heads = [];
    const tails = [];
    let dynamicOffset = typeList.length * 32;

    for (let i = 0; i < typeList.length; i++) {
      const type = typeList[i];
      const value = values[i];
      if (type === "string" || type === "bytes") {
        heads.push(encodeUint(dynamicOffset));
        const encoded = encodeString(String(value));
        tails.push(encoded);
        dynamicOffset += encoded.length / 2;
      } else if (type === "address") {
        heads.push(encodeAddress(value));
      } else if (type === "uint256" || type === "bool") {
        heads.push(encodeUint(type === "bool" ? (value ? 1 : 0) : value));
      } else {
        throw new Error("Unsupported type " + type);
      }
    }
    return sel + heads.join("") + tails.join("");
  }

  function strip0x(data) {
    return (data || "0x").replace(/^0x/, "");
  }

  function readWord(data, offset) {
    return strip0x(data).slice(offset * 2, offset * 2 + 64);
  }

  function decodeUint(data) {
    const word = readWord(data, 0) || "0";
    return BigInt("0x" + word);
  }

  function decodeAddress(data) {
    return "0x" + readWord(data, 0).slice(24);
  }

  function decodeBool(data) {
    return decodeUint(data) !== 0n;
  }

  function decodeString(data) {
    const hex = strip0x(data);
    if (!hex) return "";
    const offset = Number(BigInt("0x" + hex.slice(0, 64)));
    const len = Number(BigInt("0x" + hex.slice(offset * 2, offset * 2 + 64)));
    const start = offset * 2 + 64;
    const bytes = hex.slice(start, start + len * 2);
    const out = [];
    for (let i = 0; i < bytes.length; i += 2) out.push(parseInt(bytes.slice(i, i + 2), 16));
    return new TextDecoder().decode(new Uint8Array(out));
  }

  function decodeStringArray(data) {
    const hex = strip0x(data);
    if (!hex) return [];
    const offset = Number(BigInt("0x" + hex.slice(0, 64)));
    const base = offset * 2;
    const len = Number(BigInt("0x" + hex.slice(base, base + 64)));
    const items = [];
    for (let i = 0; i < len; i++) {
      const itemOffset = Number(BigInt("0x" + hex.slice(base + 64 + i * 64, base + 128 + i * 64)));
      const abs = offset + 32 + itemOffset;
      const strLen = Number(BigInt("0x" + hex.slice(abs * 2, abs * 2 + 64)));
      const start = abs * 2 + 64;
      const bytes = hex.slice(start, start + strLen * 2);
      const out = [];
      for (let j = 0; j < bytes.length; j += 2) out.push(parseInt(bytes.slice(j, j + 2), 16));
      items.push(new TextDecoder().decode(new Uint8Array(out)));
    }
    return items;
  }

  async function rpc(method, params) {
    const response = await fetch(PULSE.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const json = await response.json();
    if (json.error) throw new Error(json.error.message || "RPC error");
    return json.result;
  }

  async function ethCall(to, data) {
    return rpc("eth_call", [{ to, data }, "latest"]);
  }

  function walletRank(wallet) {
    const label = ((wallet.info && wallet.info.name) || "") + " " + ((wallet.info && wallet.info.rdns) || "");
    if (/internet\s*money/i.test(label)) return 0;
    if (/zkx/i.test(label)) return 1;
    return 2;
  }

  function listWallets() {
    return discoveredWallets.slice().sort(function (a, b) {
      return walletRank(a) - walletRank(b);
    });
  }

  function rememberWallet(detail) {
    if (!detail || !detail.provider || !detail.info) return;
    const uuid = detail.info.uuid || detail.info.rdns || detail.info.name;
    if (discoveredWallets.some(function (wallet) { return (wallet.info.uuid || wallet.info.rdns) === uuid; })) return;
    discoveredWallets.push(detail);
  }

  function startWalletDiscovery(onUpdate) {
    if (!discoveryStarted) {
      discoveryStarted = true;
      global.addEventListener("eip6963:announceProvider", function (event) {
        rememberWallet(event.detail);
        if (onUpdate) onUpdate(listWallets());
      });
      global.dispatchEvent(new Event("eip6963:requestProvider"));
    }
    global.setTimeout(function () {
      if (!discoveredWallets.length && global.ethereum) {
        rememberWallet({
          info: {
            uuid: "injected-fallback",
            name: global.ethereum.isInternetMoney
              ? "Internet Money Wallet"
              : global.ethereum.isZKX
                ? "ZKX Wallet"
                : "PulseChain Wallet",
            icon: "",
            rdns: "injected.fallback",
          },
          provider: global.ethereum,
        });
      }
      if (onUpdate) onUpdate(listWallets());
    }, 280);
  }

  function selectWallet(uuid) {
    const match = discoveredWallets.find(function (wallet) {
      return wallet.info.uuid === uuid || wallet.info.rdns === uuid;
    });
    selectedProvider = match ? match.provider : null;
    return match || null;
  }

  function getProvider() {
    return selectedProvider || global.ethereum || null;
  }

  function localBurnCost(name, years) {
    const perYear = String(name || "").length === 3 ? THREE_CHAR_BURN_PER_YEAR : BURN_PER_YEAR;
    return perYear * BigInt(years);
  }

  async function ensurePulseChain() {
    const provider = getProvider();
    if (!provider) throw new Error("No PulseChain wallet found. Open this page in Internet Money Wallet, ZKX Wallet, or another Web3 wallet.");
    const current = await provider.request({ method: "eth_chainId" });
    if (current === PULSE.chainId) return;
    try {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: PULSE.chainId }],
      });
    } catch (error) {
      if (error && (error.code === 4902 || error.code === -32603)) {
        await provider.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: PULSE.chainId,
            chainName: PULSE.chainName,
            nativeCurrency: PULSE.nativeCurrency,
            rpcUrls: [PULSE.rpcUrl],
            blockExplorerUrls: [PULSE.explorer],
          }],
        });
      } else {
        throw error;
      }
    }
  }

  async function connectWallet(uuid) {
    if (uuid) selectWallet(uuid);
    if (!getProvider() && discoveredWallets.length) {
      selectWallet(listWallets()[0].info.uuid);
    }
    const provider = getProvider();
    if (!provider) throw new Error("No PulseChain wallet found. Open this page in Internet Money Wallet, ZKX Wallet, or another Web3 wallet.");
    const accounts = await provider.request({ method: "eth_requestAccounts" });
    await ensurePulseChain();
    return accounts[0];
  }

  async function sendTx(from, to, data) {
    const provider = getProvider();
    await ensurePulseChain();
    const hash = await provider.request({
      method: "eth_sendTransaction",
      params: [{ from, to, data }],
    });
    return waitForReceipt(hash);
  }

  async function deployContract(from) {
    const provider = getProvider();
    await ensurePulseChain();
    const hash = await provider.request({
      method: "eth_sendTransaction",
      params: [{ from, data: artifact().bytecode }],
    });
    const receipt = await waitForReceipt(hash);
    return { hash, receipt, address: receipt.contractAddress };
  }

  async function waitForReceipt(hash) {
    for (let i = 0; i < 80; i++) {
      const receipt = await rpc("eth_getTransactionReceipt", [hash]);
      if (receipt) {
        if (receipt.status === "0x0") throw new Error("Transaction failed");
        return receipt;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    throw new Error("Timed out waiting for confirmation");
  }

  function normalizeName(raw) {
    let value = String(raw || "").trim().toLowerCase();
    if (value.endsWith(".aqi")) value = value.slice(0, -4);
    if (value.length < 3 || value.length > 32) return "";
    if (!/^[a-z0-9-]+$/.test(value)) return "";
    if (value.startsWith("-") || value.endsWith("-")) return "";
    return value;
  }

  function formatAqi(amount) {
    const whole = amount / 10n ** 18n;
    return whole.toLocaleString("en-US") + " AQI";
  }

  function formatDate(ts) {
    if (!ts) return "—";
    return new Date(Number(ts) * 1000).toISOString().slice(0, 10);
  }

  function shortAddr(addr) {
    if (!addr) return "";
    return addr.slice(0, 6) + "…" + addr.slice(-4);
  }

  function isAddress(value) {
    return /^0x[a-fA-F0-9]{40}$/.test(value || "");
  }

  global.AQIChain = {
    AQI_TOKEN,
    BURN_ADDRESS,
    PULSE,
    BURN_PER_YEAR,
    THREE_CHAR_BURN_PER_YEAR,
    artifact,
    startWalletDiscovery,
    listWallets,
    selectWallet,
    localBurnCost,
    encodeCall,
    decodeUint,
    decodeAddress,
    decodeBool,
    decodeString,
    decodeStringArray,
    rpc,
    ethCall,
    getProvider,
    ensurePulseChain,
    connectWallet,
    sendTx,
    deployContract,
    normalizeName,
    formatAqi,
    formatDate,
    shortAddr,
    isAddress,
  };
})(window);
