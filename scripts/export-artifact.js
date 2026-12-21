const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const artifactPath = path.join(
  __dirname,
  "..",
  "artifacts",
  "contracts",
  "AQINameService.sol",
  "AQINameService.json"
);
const outPath = path.join(__dirname, "..", "domains", "artifact.js");

const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
const selectors = {};
for (const item of artifact.abi) {
  if (item.type !== "function") continue;
  const signature = `${item.name}(${item.inputs.map((input) => input.type).join(",")})`;
  selectors[signature] = ethers.id(signature).slice(0, 10);
}

const payload = {
  contractName: artifact.contractName,
  abi: artifact.abi,
  bytecode: artifact.bytecode,
  selectors,
};

const source = `window.AQI_NS_ARTIFACT = ${JSON.stringify(payload, null, 2)};\n`;
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, source);
console.log("Wrote", outPath);
console.log("Bytecode bytes", (artifact.bytecode.length - 2) / 2);
