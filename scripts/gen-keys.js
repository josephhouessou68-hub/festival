// Génère les secrets Web3 À COPIER dans Vercel (variables d'environnement). Ne jamais les mettre dans git ni dans un chat.
//   node scripts/gen-keys.js
const crypto = require("node:crypto");
const { ethers } = require("ethers");

const minter = ethers.Wallet.createRandom();
console.log("# Wallet MINTER (le serveur l'utilise pour frapper les NFT ; il doit avoir un peu d'ETH Base pour le gas)");
console.log(`MINTER_ADDRESS=${minter.address}`);
console.log(`MINTER_PRIVATE_KEY=${minter.privateKey}`);
console.log("\n# Clé de chiffrement des wallets des acheteurs (SAUVEGARDE-LA : sans elle, les wallets ne sont plus récupérables)");
console.log(`WALLET_ENC_KEY=${crypto.randomBytes(32).toString("hex")}`);
console.log("\n# Jeton du scanner d'entrée");
console.log(`SCAN_TOKEN=${crypto.randomBytes(24).toString("hex")}`);
