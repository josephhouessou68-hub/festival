// Déploie le contrat, autorise minter + scanner et écrit la config dans .env.
//   Anvil local (défaut) :  anvil   puis   node web3/deploy.js
//   Autre réseau : WEB3_NETWORK=base-sepolia|base DEPLOYER_PRIVATE_KEY=0x... MINTER_PRIVATE_KEY=0x... SCANNER_PRIVATE_KEY=0x... node web3/deploy.js
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { ethers } = require("ethers");
const artifact = require("./MadForBounceTicketing.json");

// Comptes de test publics d'Anvil (#0 propriétaire, #1 minter serveur, #2 scanner) : JAMAIS en production.
const ANVIL = [
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
];
const NETWORKS = {
  local: { rpc: "http://127.0.0.1:8545", chainId: 31337 },
  "base-sepolia": { rpc: "https://sepolia.base.org", chainId: 84532 },
  base: { rpc: "https://mainnet.base.org", chainId: 8453 },
};

(async () => {
  const name = process.env.WEB3_NETWORK || "local";
  const net = NETWORKS[name];
  const local = name === "local";
  const keys = {
    deployer: process.env.DEPLOYER_PRIVATE_KEY || (local ? ANVIL[0] : null),
    minter: process.env.MINTER_PRIVATE_KEY || (local ? ANVIL[1] : null),
    scanner: process.env.SCANNER_PRIVATE_KEY || (local ? ANVIL[2] : null),
  };
  if (!net || !keys.deployer || !keys.minter || !keys.scanner) {
    console.error("Réseau inconnu ou clés manquantes (DEPLOYER_/MINTER_/SCANNER_PRIVATE_KEY).");
    process.exit(1);
  }
  const provider = new ethers.JsonRpcProvider(process.env.WEB3_RPC_URL || net.rpc, net.chainId, { staticNetwork: true, cacheTimeout: -1 });
  const deployer = new ethers.Wallet(keys.deployer, provider);
  const minter = new ethers.Wallet(keys.minter);
  const scanner = new ethers.Wallet(keys.scanner);

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, deployer);
  const contract = await factory.deploy(process.env.NFT_BASE_URI || "https://madforbounce.xyz/api/nft/{id}.json");
  await contract.waitForDeployment();
  await (await contract.setMinter(minter.address, true)).wait();
  await (await contract.setScanner(scanner.address, true)).wait();
  const address = await contract.getAddress();
  console.log(`Contrat : ${address} (${name})`);

  const lines = {
    WEB3_NETWORK: name,
    NFT_CONTRACT: address,
    MINTER_PRIVATE_KEY: keys.minter,
    SCANNER_PRIVATE_KEY: keys.scanner,
  };
  if (local) {
    const envFile = path.join(__dirname, "..", ".env");
    const current = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : "";
    const keep = current.split("\n").filter((l) => l && !/^(WEB3_NETWORK|NFT_CONTRACT|MINTER_PRIVATE_KEY|SCANNER_PRIVATE_KEY)=/.test(l));
    if (!/^WALLET_ENC_KEY=/m.test(current)) keep.push(`WALLET_ENC_KEY=${crypto.randomBytes(32).toString("hex")}`);
    if (!/^SCAN_TOKEN=/m.test(current)) keep.push(`SCAN_TOKEN=${crypto.randomBytes(24).toString("hex")}`);
    for (const [k, v] of Object.entries(lines)) keep.push(`${k}=${v}`);
    fs.writeFileSync(envFile, keep.join("\n") + "\n");
    console.log("Config écrite dans .env (lance ensuite le site : node dev-server.js).");
  } else {
    console.log("\nÀ ajouter dans Vercel (secrets, jamais dans git) :");
    console.log(`WEB3_NETWORK=${name}\nNFT_CONTRACT=${address}`);
  }
})().catch((e) => {
  console.error(e.shortMessage || e.message);
  process.exit(1);
});
