const { expect } = require("chai");
const { ethers, network } = require("hardhat");

const AQI_TOKEN = "0x4F9c985a762875f0A12C11eBA850b2945aEFD964";
const BURN_ADDRESS = "0x000000000000000000000000000000000000dEaD";
const YEAR = 365n * 24n * 60n * 60n;
const GRACE = 28n * 24n * 60n * 60n;
const BURN_PER_YEAR = 200_000n * 10n ** 18n;
const THREE_CHAR_BURN_PER_YEAR = 1_000_000n * 10n ** 18n;

async function etchAQI() {
  const Mock = await ethers.getContractFactory("MockAQI");
  const deployed = await Mock.deploy();
  await deployed.waitForDeployment();
  const code = await ethers.provider.getCode(await deployed.getAddress());
  await network.provider.send("hardhat_setCode", [AQI_TOKEN, code]);
  return ethers.getContractAt("MockAQI", AQI_TOKEN);
}

async function deployFixture() {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const aqi = await etchAQI();
  const Factory = await ethers.getContractFactory("AQINameService");
  const ns = await Factory.deploy();
  await ns.waitForDeployment();

  const fund = 50_000_000n * 10n ** 18n;
  for (const signer of [owner, alice, bob, carol]) {
    await aqi.mint(signer.address, fund);
    await aqi.connect(signer).approve(await ns.getAddress(), fund);
  }

  return { ns, aqi, owner, alice, bob, carol };
}

async function increaseTime(seconds) {
  await network.provider.send("evm_increaseTime", [Number(seconds)]);
  await network.provider.send("evm_mine");
}

function decodeDataUri(uri) {
  const prefix = "data:application/json;base64,";
  expect(uri.startsWith(prefix)).to.equal(true);
  return JSON.parse(Buffer.from(uri.slice(prefix.length), "base64").toString("utf8"));
}

function namehash(domain) {
  let node = ethers.ZeroHash;
  if (!domain) return node;
  const labels = domain.split(".");
  for (let i = labels.length - 1; i >= 0; i--) {
    node = ethers.keccak256(
      ethers.concat([node, ethers.keccak256(ethers.toUtf8Bytes(labels[i]))])
    );
  }
  return node;
}

describe("AQINameService", function () {
  it("registers names for 1 through 5 years and burns the exact AQI ladder to the dead address", async function () {
    const { ns, aqi, alice } = await deployFixture();
    const names = ["oney", "twoo", "three", "four", "fivee"];

    for (let years = 1; years <= 5; years++) {
      const label = names[years - 1];
      const cost = BURN_PER_YEAR * BigInt(years);
      const beforeDead = await aqi.balanceOf(BURN_ADDRESS);
      const beforeUser = await aqi.balanceOf(alice.address);

      await ns.connect(alice).register(label, years);

      expect(await aqi.balanceOf(BURN_ADDRESS)).to.equal(beforeDead + cost);
      expect(await aqi.balanceOf(alice.address)).to.equal(beforeUser - cost);
      expect(await ns.ownerOf(await ns.tokenIdOf(label))).to.equal(alice.address);
      expect(await ns.resolve(label)).to.equal(alice.address);

      const expiry = await ns.expiresAt(label);
      const now = BigInt((await ethers.provider.getBlock("latest")).timestamp);
      expect(expiry).to.equal(now + YEAR * BigInt(years));
    }

    expect(await ns.totalRegistered()).to.equal(5n);
    expect(await ns.totalAQIBurned()).to.equal(BURN_PER_YEAR * 15n);
    expect(await ns.name()).to.equal("AQINameService");
    expect(await ns.symbol()).to.equal("AQINS");
  });

  it("rejects registration years outside 1-5 and names that fail validation", async function () {
    const { ns, alice } = await deployFixture();

    await expect(ns.connect(alice).register("validname", 0)).to.be.revertedWith("years");
    await expect(ns.connect(alice).register("validname", 6)).to.be.revertedWith("years");

    const invalid = [
      "ab",
      "a".repeat(33),
      "-abc",
      "abc-",
      "ab_c",
      "ab.c",
      "ab c",
      "",
      ".aqi",
    ];
    for (const label of invalid) {
      await expect(ns.connect(alice).register(label, 1)).to.be.revertedWith("invalid name");
      expect(await ns.isAvailable(label)).to.equal(false);
    }

    expect(await ns.isAvailable("abc")).to.equal(true);
    await ns.connect(alice).register("Good-Name.aqi", 1);
    expect(await ns.resolve("good-name")).to.equal(alice.address);
    expect(await ns.isAvailable("good-name")).to.equal(false);
  });

  it("enforces the 5-year cap on renewals and lets only the owner renew during grace", async function () {
    const { ns, alice, bob } = await deployFixture();
    await ns.connect(alice).register("capname", 5);

    await expect(ns.connect(alice).renew("capname", 1)).to.be.revertedWith("cap");
    await expect(ns.connect(bob).renew("capname", 1)).to.be.revertedWith("not owner");

    await increaseTime(YEAR);
    await ns.connect(alice).renew("capname", 1);
    const expiry = await ns.expiresAt("capname");
    const now = BigInt((await ethers.provider.getBlock("latest")).timestamp);
    expect(expiry).to.be.lte(now + 5n * YEAR);

    await increaseTime(expiry - now + 1n);
    expect(await ns.resolve("capname")).to.equal(alice.address);
    await expect(ns.connect(bob).renew("capname", 1)).to.be.revertedWith("not owner");
    await expect(ns.connect(bob).register("capname", 1)).to.be.revertedWith("taken");

    await ns.connect(alice).renew("capname", 1);
    expect(await ns.resolve("capname")).to.equal(alice.address);
  });

  it("lets anyone re-register cleanly after expiry plus the 28-day grace period", async function () {
    const { ns, aqi, alice, bob } = await deployFixture();
    await ns.connect(alice).register("reclaim", 1);
    await ns.connect(alice).setTarget("reclaim", bob.address);
    await ns.connect(alice).setText("reclaim", "x", "alice");
    await ns.connect(alice).setPrimaryName("reclaim");

    const expiry = await ns.expiresAt("reclaim");
    const now = BigInt((await ethers.provider.getBlock("latest")).timestamp);
    await increaseTime(expiry - now + GRACE);
    expect(await ns.isAvailable("reclaim")).to.equal(false);
    expect(await ns.resolve("reclaim")).to.equal(bob.address);

    await increaseTime(1);
    expect(await ns.isAvailable("reclaim")).to.equal(true);
    expect(await ns.resolve("reclaim")).to.equal(ethers.ZeroAddress);
    await expect(ns.connect(alice).renew("reclaim", 1)).to.be.revertedWith("expired");

    const beforeDead = await aqi.balanceOf(BURN_ADDRESS);
    await ns.connect(bob).register("reclaim", 2);
    expect(await aqi.balanceOf(BURN_ADDRESS)).to.equal(beforeDead + BURN_PER_YEAR * 2n);
    expect(await ns.ownerOf(await ns.tokenIdOf("reclaim"))).to.equal(bob.address);
    expect(await ns.resolve("reclaim")).to.equal(bob.address);
    expect(await ns.getText("reclaim", "x")).to.equal("");
    expect(await ns.targetOf("reclaim")).to.equal(ethers.ZeroAddress);
    expect(await ns.reverseResolve(alice.address)).to.equal("");
    expect(await ns.totalRegistered()).to.equal(1n);
  });

  it("transfers the NFT, updates resolution, reverse lookup, and text records", async function () {
    const { ns, alice, bob } = await deployFixture();
    await ns.connect(alice).register("transferme", 1);
    const tokenId = await ns.tokenIdOf("transferme");

    await ns.connect(alice).setTarget("transferme", bob.address);
    expect(await ns.resolve("transferme")).to.equal(bob.address);
    await ns.connect(alice).setTarget("transferme", ethers.ZeroAddress);
    expect(await ns.resolve("transferme")).to.equal(alice.address);

    await ns.connect(alice).setText("transferme", "x", "kryptoweezy");
    await ns.connect(alice).setText("transferme", "telegram", "AquarianInnovation");
    await ns.connect(alice).setText("transferme", "avatar", "https://example.com/a.png");
    await ns.connect(alice).setText("transferme", "url", "https://kryptoweezy.github.io/aqi/");
    expect(await ns.getText("transferme", "x")).to.equal("kryptoweezy");
    expect(await ns.getText("transferme", "telegram")).to.equal("AquarianInnovation");
    await expect(ns.connect(alice).setText("transferme", "email", "nope")).to.be.revertedWith("key");
    await expect(ns.connect(bob).setText("transferme", "x", "bob")).to.be.revertedWith("not owner");

    await ns.connect(alice).setPrimaryName("transferme");
    expect(await ns.reverseResolve(alice.address)).to.equal("transferme");

    await ns.connect(alice).transferFrom(alice.address, bob.address, tokenId);
    expect(await ns.ownerOf(tokenId)).to.equal(bob.address);
    expect(await ns.resolve("transferme")).to.equal(bob.address);
    expect(await ns.reverseResolve(alice.address)).to.equal("");
    expect(await ns.getText("transferme", "url")).to.equal("https://kryptoweezy.github.io/aqi/");

    await ns.connect(bob).setPrimaryName("transferme.aqi");
    expect(await ns.reverseResolve(bob.address)).to.equal("transferme");
    await expect(ns.connect(alice).setPrimaryName("transferme")).to.be.revertedWith("not owner");

    const owned = await ns.namesOf(bob.address);
    expect(owned).to.deep.equal(["transferme"]);
  });

  it("returns on-chain tokenURI JSON with the .aqi name, expiry date, and SVG image", async function () {
    const { ns, alice } = await deployFixture();
    await ns.connect(alice).register("starborn", 3);
    const tokenId = await ns.tokenIdOf("starborn");
    const uri = await ns.tokenURI(tokenId);
    const meta = decodeDataUri(uri);

    expect(meta.name).to.equal("starborn.aqi");
    expect(meta.image.startsWith("data:image/svg+xml;base64,")).to.equal(true);

    const svg = Buffer.from(meta.image.split(",")[1], "base64").toString("utf8");
    expect(svg).to.include("starborn.aqi");
    expect(svg).to.include("<svg");
    expect(svg).to.include("Expires ");

    const expiry = await ns.expiresAt("starborn");
    const date = new Date(Number(expiry) * 1000).toISOString().slice(0, 10);
    expect(svg).to.include(date);
    expect(meta.attributes[1].value).to.equal(date);

    await expect(ns.tokenURI(1)).to.be.revertedWith("missing token");
  });

  it("prices every term through burnCost and keeps lowercase names unique", async function () {
    const { ns, alice, bob } = await deployFixture();

    for (let years = 1; years <= 5; years++) {
      expect(await ns.burnCost("weezy", years)).to.equal(BURN_PER_YEAR * BigInt(years));
      expect(await ns.burnCost("abc", years)).to.equal(THREE_CHAR_BURN_PER_YEAR * BigInt(years));
    }

    await ns.connect(alice).register("Weezy.aqi", 1);
    expect(await ns.tokenIdOf("weezy")).to.equal(await ns.tokenIdOf("WEEZY.aqi"));
    expect(await ns.isAvailable("weezy")).to.equal(false);
    await expect(ns.connect(bob).register("weezy", 1)).to.be.revertedWith("taken");
    await expect(ns.connect(bob).register("WEEZY", 2)).to.be.revertedWith("taken");

    const expiry = await ns.expiresAt("weezy");
    const now = BigInt((await ethers.provider.getBlock("latest")).timestamp);
    await increaseTime(expiry - now + 1n);
    expect(await ns.isAvailable("weezy")).to.equal(false);
    await expect(ns.connect(bob).register("weezy.aqi", 1)).to.be.revertedWith("taken");
  });

  it("burns 1M AQI per year for 3-character names and 200k per year for longer names", async function () {
    const { ns, aqi, alice } = await deployFixture();

    for (let years = 1; years <= 5; years++) {
      const shortName = "a" + years + "z";
      const longName = "long" + years;
      expect(shortName.length).to.equal(3);
      expect(await ns.burnCost(shortName, years)).to.equal(THREE_CHAR_BURN_PER_YEAR * BigInt(years));
      expect(await ns.burnCost(longName, years)).to.equal(BURN_PER_YEAR * BigInt(years));

      const beforeDead = await aqi.balanceOf(BURN_ADDRESS);
      await ns.connect(alice).register(shortName, years);
      expect(await aqi.balanceOf(BURN_ADDRESS)).to.equal(
        beforeDead + THREE_CHAR_BURN_PER_YEAR * BigInt(years)
      );
    }
  });

  it("treats unregistered and post-grace names as unresolved", async function () {
    const { ns, alice } = await deployFixture();
    expect(await ns.resolve("nobody")).to.equal(ethers.ZeroAddress);
    expect(await ns.expiresAt("nobody")).to.equal(0n);
    expect(await ns.reverseResolve(alice.address)).to.equal("");
    await ns.connect(alice).register("lived", 1);
    expect(await ns.isAvailable("lived")).to.equal(false);
  });

  it("exposes ENS/PNS resolver methods for addr, text, name, and namehash", async function () {
    const { ns, alice, bob } = await deployFixture();
    await ns.connect(alice).register("starborn", 2);
    await ns.connect(alice).setTarget("starborn", bob.address);
    await ns.connect(alice).setText("starborn", "x", "kryptoweezy");
    await ns.connect(alice).setText("starborn", "url", "https://kryptoweezy.github.io/aqi/");
    await ns.connect(alice).setPrimaryName("starborn");

    const expectedNode = namehash("starborn.aqi");
    expect(await ns.AQI_NODE()).to.equal(namehash("aqi"));
    expect(await ns.nodeOf("starborn")).to.equal(expectedNode);
    expect(await ns.nodeOf("StarBorn.aqi")).to.equal(expectedNode);

    expect(await ns.addr(expectedNode)).to.equal(bob.address);
    expect(await ns.text(expectedNode, "x")).to.equal("kryptoweezy");
    expect(await ns.text(expectedNode, "url")).to.equal("https://kryptoweezy.github.io/aqi/");
    expect(await ns["name(bytes32)"](expectedNode)).to.equal("starborn.aqi");

    const reverse = await ns.reverseNode(alice.address);
    expect(reverse).to.equal(namehash(alice.address.slice(2).toLowerCase() + ".addr.reverse"));
    expect(await ns["name(bytes32)"](reverse)).to.equal("starborn.aqi");

    expect(await ns.supportsInterface("0x01ffc9a7")).to.equal(true);
    expect(await ns.supportsInterface("0x80ac58cd")).to.equal(true);
    expect(await ns.supportsInterface("0x5b5e139f")).to.equal(true);
    expect(await ns.supportsInterface("0x3b3b57de")).to.equal(true);
    expect(await ns.supportsInterface("0x59d1d43c")).to.equal(true);
    expect(await ns.supportsInterface("0x691f3431")).to.equal(true);
    expect(await ns.supportsInterface("0xffffffff")).to.equal(false);

    const iface = ns.interface;
    expect(iface.getFunction("addr(bytes32)").selector).to.equal("0x3b3b57de");
    expect(iface.getFunction("text(bytes32,string)").selector).to.equal("0x59d1d43c");
    expect(iface.getFunction("name(bytes32)").selector).to.equal("0x691f3431");

    await ns.connect(alice).transferFrom(alice.address, bob.address, await ns.tokenIdOf("starborn"));
    expect(await ns.addr(expectedNode)).to.equal(bob.address);
    expect(await ns["name(bytes32)"](reverse)).to.equal("");
    expect(await ns["name(bytes32)"](expectedNode)).to.equal("starborn.aqi");

    expect(await ns.addr(namehash("missing.aqi"))).to.equal(ethers.ZeroAddress);
    expect(await ns.text(namehash("missing.aqi"), "x")).to.equal("");
    expect(await ns["name(bytes32)"](namehash("missing.aqi"))).to.equal("");
  });
});
