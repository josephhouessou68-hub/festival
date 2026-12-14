// NFT des billets (ERC-1155 non transférable, un NFT par numéro MDF-XXXXX) : Anvil en local, Base Sepolia puis Base.
//
// Variables d'environnement (jamais dans git) :
//   WEB3_NETWORK         local (Anvil, défaut) | base-sepolia | base
//   WEB3_RPC_URL         optionnel (sinon RPC public du réseau)
//   NFT_CONTRACT         adresse du contrat déployé
//   MINTER_PRIVATE_KEY   clé du wallet « minter » du serveur (porte le gas, rôle MINTER)
//   SCANNER_PRIVATE_KEY  optionnel : clé ayant le rôle SCANNER (sinon on réutilise MINTER_PRIVATE_KEY)
//   WALLET_ENC_KEY       32 octets en hexadécimal (64 caractères) : chiffre les clés des wallets acheteurs
const crypto = require("node:crypto");
const { query } = require("./db");

const NETWORKS = {
  local: {
    name: "Anvil (local)",
    rpc: "http://127.0.0.1:8545",
    explorer: null,
    chainId: 31337,
  },
  "base-sepolia": {
    name: "Base Sepolia (test)",
    rpc: "https://sepolia.base.org",
    explorer: "https://sepolia.basescan.org",
    chainId: 84532,
  },
  base: {
    name: "Base",
    rpc: "https://mainnet.base.org",
    explorer: "https://basescan.org",
    chainId: 8453,
  },
};

const TIER_INDEX = { standard: 1, premium: 2, vip: 3, salon: 4 };

function network() {
  return NETWORKS[process.env.WEB3_NETWORK || "local"] || NETWORKS.local;
}

function isConfigured() {
  return Boolean(
    process.env.NFT_CONTRACT && process.env.MINTER_PRIVATE_KEY && /^[0-9a-fA-F]{64}$/.test(process.env.WALLET_ENC_KEY || "")
  );
}

function publicInfo() {
  const net = network();
  return {
    enabled: isConfigured(),
    network: net.name,
    explorer: net.explorer,
    contract: process.env.NFT_CONTRACT || null,
  };
}

// ---- Chiffrement des clés privées (AES-256-GCM) ----
function encKey() {
  return Buffer.from(process.env.WALLET_ENC_KEY, "hex");
}

function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("hex")).join(".");
}

function decrypt(payload) {
  const [iv, tag, data] = payload.split(".").map((part) => Buffer.from(part, "hex"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", encKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

// ---- Provider / contrat (ethers chargé à la demande) ----
let cache = null;

function chain() {
  if (cache) {
    return cache;
  }
  const { ethers } = require("ethers");
  const artifact = require("../web3/MadForBounceTicketing.json");
  const net = network();
  const provider = new ethers.JsonRpcProvider(process.env.WEB3_RPC_URL || net.rpc, Number(process.env.WEB3_CHAIN_ID) || net.chainId, {
    staticNetwork: true,
    cacheTimeout: -1,
  });
  const minter = new ethers.Wallet(process.env.MINTER_PRIVATE_KEY, provider);
  const scanner = process.env.SCANNER_PRIVATE_KEY ? new ethers.Wallet(process.env.SCANNER_PRIVATE_KEY, provider) : minter;
  cache = {
    ethers,
    provider,
    minterContract: new ethers.Contract(process.env.NFT_CONTRACT, artifact.abi, minter),
    scannerContract: new ethers.Contract(process.env.NFT_CONTRACT, artifact.abi, scanner),
  };
  return cache;
}

function reset() {
  cache = null;
}

// ---- Wallets des acheteurs ----
// Un wallet par compte. La clé privée n'est stockée que chiffrée.
async function getOrCreateWallet(userId) {
  const found = await query("SELECT address FROM user_wallets WHERE user_id = $1", [userId]);
  if (found.rows[0]) {
    return found.rows[0].address;
  }
  const { ethers } = require("ethers");
  const wallet = ethers.Wallet.createRandom();
  await query(
    "INSERT INTO user_wallets (user_id, address, enc_key) VALUES ($1, $2, $3) ON CONFLICT (user_id) DO NOTHING",
    [userId, wallet.address, encrypt(wallet.privateKey)]
  );
  const stored = await query("SELECT address FROM user_wallets WHERE user_id = $1", [userId]);
  return stored.rows[0].address;
}

// Wallet complet (clé déchiffrée) : réservé à la signature des scans côté serveur.
async function getWallet(userId) {
  const { ethers } = require("ethers");
  const result = await query("SELECT enc_key FROM user_wallets WHERE user_id = $1", [userId]);
  if (!result.rows[0]) {
    throw new Error("wallet introuvable");
  }
  return new ethers.Wallet(decrypt(result.rows[0].enc_key));
}

async function walletAddressOf(userId) {
  const result = await query("SELECT address FROM user_wallets WHERE user_id = $1", [userId]);
  return result.rows[0] ? result.rows[0].address : null;
}

function tierIdOf(ticketType) {
  const { findTier } = require("./catalog");
  const tier = findTier(ticketType);
  return tier ? tier.id : null;
}

// ---- Mint ----
// Idempotent : la référence du billet ne peut être frappée qu'une fois (vérifié aussi par le contrat).
async function mintForTicket(ticket) {
  if (!isConfigured() || !ticket || ticket.status !== "paye" || !ticket.user_id) {
    return null;
  }
  if (ticket.nft_status === "minted") {
    return ticket;
  }
  const tierId = tierIdOf(ticket.type);
  if (!(tierId in TIER_INDEX)) {
    return null;
  }

  // Un seul mint à la fois par billet (verrou applicatif simple via la base).
  const lock = await query(
    `UPDATE tickets SET nft_status = 'minting'
      WHERE id = $1 AND (nft_status IS NULL OR nft_status IN ('pending', 'failed'))
      RETURNING id`,
    [ticket.id]
  );
  if (!lock.rows[0]) {
    return null;
  }

  try {
    const { ethers, minterContract } = chain();
    const to = await getOrCreateWallet(ticket.user_id);
    const serial = ticket.reference;

    let txHash = null;
    let holder = await minterContract.holderOf(serial);
    if (holder === ethers.ZeroAddress) {
      const tx = await minterContract.mintBatch([serial], [to], [TIER_INDEX[tierId]]);
      txHash = tx.hash;
      await query("UPDATE tickets SET nft_tx = $2 WHERE id = $1", [ticket.id, txHash]);
      await tx.wait(1, 8000);
      holder = await minterContract.holderOf(serial);
    }
    // Le « token id » ERC-1155 est la catégorie ; le NFT est identifié par son numéro MDF-XXXXX.
    const tokenId = holder === ethers.ZeroAddress ? "0" : String(TIER_INDEX[tierId]);
    const done = tokenId !== "0";
    await query(
      "UPDATE tickets SET nft_status = $2, nft_token_id = $3, nft_tx = COALESCE($4, nft_tx) WHERE id = $1",
      [ticket.id, done ? "minted" : "pending", done ? tokenId : null, txHash]
    );
    return done ? tokenId : null;
  } catch (error) {
    // En attente de nouvelle tentative (sera relancé à la prochaine lecture de « Mon compte »).
    console.error("[web3] mint impossible pour", ticket.reference, "-", error.shortMessage || error.message);
    await query("UPDATE tickets SET nft_status = 'failed' WHERE id = $1", [ticket.id]).catch(() => {});
    return null;
  }
}

// Relance les mints en attente d'un compte (appelé quand l'utilisateur ouvre « Mon compte »).
async function mintPendingForUser(userId) {
  if (!isConfigured()) {
    return;
  }
  const pending = await query(
    `SELECT * FROM tickets
      WHERE user_id = $1 AND status = 'paye' AND (nft_status IS NULL OR nft_status IN ('pending', 'failed'))
      ORDER BY date ASC LIMIT 3`,
    [userId]
  );
  for (const ticket of pending.rows) {
    await mintForTicket(ticket);
  }
}

// ---- Validation à l'entrée ----
// La base fait foi (une seule validation, atomique) ; le contrat est mis à jour ensuite.
async function consumeTicket(code) {
  const clean = String(code || "").trim().toUpperCase();
  const reference = clean.replace(/-(STD|PRM|VIP|SLN)$/, "");
  const found = await query("SELECT * FROM tickets WHERE reference = $1", [reference]);
  const ticket = found.rows[0];
  if (!ticket) {
    return { ok: false, reason: "inconnu" };
  }
  if (ticket.status !== "paye") {
    return { ok: false, reason: "non_paye" };
  }
  const updated = await query(
    "UPDATE tickets SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING *",
    [ticket.id]
  );
  if (!updated.rows[0]) {
    return { ok: false, reason: "deja_utilise", usedAt: ticket.used_at };
  }
  if (isConfigured() && ticket.nft_token_id) {
    try {
      const { ethers, scannerContract } = chain();
      const holder = await getWallet(ticket.user_id);
      const deadline = Math.floor(Date.now() / 1000) + 300;
      const digest = await scannerContract.scanDigest(ticket.reference, "ENTREE", deadline);
      const signature = holder.signingKey.sign(digest).serialized;
      const tx = await scannerContract.scanTicket(ticket.reference, TIER_INDEX[tierIdOf(ticket.type)], "ENTREE", deadline, signature);
      await tx.wait(1, 8000);
    } catch (error) {
      console.error("[web3] scanTicket impossible pour", reference, "-", error.shortMessage || error.message);
    }
  }
  return {
    ok: true,
    type: ticket.type,
    reference: ticket.reference,
    prenom: ticket.prenom,
    nom: ticket.nom,
    quantite: ticket.quantite,
  };
}

module.exports = {
  isConfigured,
  publicInfo,
  getOrCreateWallet,
  walletAddressOf,
  getWallet,
  mintForTicket,
  mintPendingForUser,
  consumeTicket,
  encrypt,
  decrypt,
  reset,
  TIER_INDEX,
};
