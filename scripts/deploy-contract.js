// Déploie le contrat des billets.
//   DEPLOYER_PRIVATE_KEY=0x... MINTER_ADDRESS=0x... [SCANNER_ADDRESS=0x...] [WEB3_NETWORK=base-sepolia|base] node scripts/deploy-contract.js
const { ethers } = require("ethers");
const artifact = require("../contracts/MadForBounceTickets.json");

const NETWORKS = {
  "base-sepolia": { rpc: "https://sepolia.base.org", chainId: 84532, explorer: "https://sepolia.basescan.org" },
  base: { rpc: "https://mainnet.base.org", chainId: 8453, explorer: "https://basescan.org" },
};

(async () => {
  const net = NETWORKS[process.env.WEB3_NETWORK || "base-sepolia"];
  if (!net || !process.env.DEPLOYER_PRIVATE_KEY || !process.env.MINTER_ADDRESS) {
    console.error("Variables requises : DEPLOYER_PRIVATE_KEY, MINTER_ADDRESS (et WEB3_NETWORK optionnel).");
    process.exit(1);
  }
  const provider = new ethers.JsonRpcProvider(process.env.WEB3_RPC_URL || net.rpc, net.chainId);
  const deployer = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
  const baseUri = process.env.NFT_BASE_URI || "https://madforbounce.xyz/api/nft/";
  console.log("Déploiement depuis", deployer.address, "sur", process.env.WEB3_NETWORK || "base-sepolia");
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, deployer);
  const contract = await factory.deploy(
    deployer.address,
    process.env.MINTER_ADDRESS,
    process.env.SCANNER_ADDRESS || process.env.MINTER_ADDRESS,
    baseUri
  );
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  console.log("\nContrat déployé :", address);
  console.log(`NFT_CONTRACT=${address}`);
  console.log(`${net.explorer}/address/${address}`);
})().catch((error) => {
  console.error(error.shortMessage || error.message);
  process.exit(1);
});
