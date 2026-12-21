(function () {
  const chain = window.AQIChain;
  const els = {
    connect: document.getElementById("connect-btn"),
    deploy: document.getElementById("deploy-btn"),
    wallet: document.getElementById("wallet-line"),
    status: document.getElementById("deploy-status"),
    result: document.getElementById("deploy-result"),
    walletList: document.getElementById("wallet-list"),
  };

  let account = "";

  function setStatus(message, kind) {
    els.status.textContent = message || "";
    els.status.className = "status" + (kind ? " " + kind : "");
  }

  function renderWalletChoices(wallets) {
    if (!els.walletList) return;
    els.walletList.innerHTML = "";
    wallets.forEach(function (wallet) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "wallet-choice";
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

  async function connect(uuid) {
    try {
      account = await chain.connectWallet(uuid);
      els.wallet.textContent = "Connected " + account + " on PulseChain 369";
      els.connect.textContent = "Wallet Connected";
      els.deploy.disabled = false;
      setStatus("Ready to deploy.", "ok");
    } catch (error) {
      setStatus(error.message || "Wallet connection failed.", "bad");
    }
  }

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Contract address copied.", "ok");
    } catch (error) {
      setStatus("Could not copy the address.", "bad");
    }
  }

  async function deploy() {
    if (!account) {
      await connect();
      if (!account) return;
    }
    try {
      els.deploy.disabled = true;
      setStatus("Confirm the deploy transaction in your wallet…");
      const deployed = await chain.deployContract(account);
      const address = deployed.address;
      const txUrl = chain.PULSE.explorer + "/tx/" + deployed.hash;
      const appUrl = "./index.html?contract=" + address;
      els.result.hidden = false;
      els.result.innerHTML =
        "<p><strong>Contract deployed</strong></p>" +
        "<p class='mono'>" + address + "</p>" +
        "<p><a href='" + txUrl + "' target='_blank' rel='noopener noreferrer'>View transaction on PulseScan</a></p>" +
        "<div class='btn-row'>" +
        "<button type='button' class='btn btn-ghost' id='copy-btn'>Copy</button>" +
        "<a class='btn btn-solid' href='" + appUrl + "'>Open Live .aqi App</a>" +
        "</div>";
      document.getElementById("copy-btn").addEventListener("click", function () {
        copyText(address);
      });
      setStatus("Deployment confirmed.", "ok");
    } catch (error) {
      els.deploy.disabled = false;
      setStatus(error.message || "Deploy failed.", "bad");
    }
  }

  chain.startWalletDiscovery(renderWalletChoices);
  els.connect.addEventListener("click", function () { connect(); });
  els.deploy.addEventListener("click", deploy);
})();
