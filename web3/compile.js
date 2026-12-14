// Compile le contrat -> web3/MadForBounceTicketing.json (abi + bytecode).  Usage : node web3/compile.js
const fs = require("node:fs");
const path = require("node:path");
const solc = require("solc");

const root = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(__dirname, "MadForBounceTicketing.sol"), "utf8");
const input = {
  language: "Solidity",
  sources: { "MadForBounceTicketing.sol": { content: source } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
  },
};
const findImport = (file) => {
  try {
    return { contents: fs.readFileSync(path.join(root, "node_modules", file), "utf8") };
  } catch {
    return { error: `Introuvable : ${file}` };
  }
};
const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImport }));
const errors = (out.errors || []).filter((e) => e.severity === "error");
if (errors.length) {
  console.error(errors.map((e) => e.formattedMessage).join("\n"));
  process.exit(1);
}
const c = out.contracts["MadForBounceTicketing.sol"].MadForBounceTicketing;
fs.writeFileSync(
  path.join(__dirname, "MadForBounceTicketing.json"),
  JSON.stringify({ contractName: "MadForBounceTicketing", abi: c.abi, bytecode: "0x" + c.evm.bytecode.object })
);
console.log("OK -> web3/MadForBounceTicketing.json");
