const { TypedDataEncoder, Wallet, isAddress, getAddress } = require("ethers");

const SAFE_TX_TYPES = {
  SafeTx: [
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "data", type: "bytes" },
    { name: "operation", type: "uint8" },
    { name: "safeTxGas", type: "uint256" },
    { name: "baseGas", type: "uint256" },
    { name: "gasPrice", type: "uint256" },
    { name: "gasToken", type: "address" },
    { name: "refundReceiver", type: "address" },
    { name: "nonce", type: "uint256" },
  ],
};

const SERVICES = {
  1: "https://safe-transaction-mainnet.safe.global",
  8453: "https://safe-transaction-base.safe.global",
  42161: "https://safe-transaction-arbitrum.safe.global",
  10: "https://safe-transaction-optimism.safe.global",
  137: "https://safe-transaction-polygon.safe.global",
};

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function serviceUrl(chainId) {
  if (process.env.SAFE_TX_SERVICE_URL) {
    return process.env.SAFE_TX_SERVICE_URL.replace(/\/+$/, "");
  }
  const base = SERVICES[Number(chainId)] || SERVICES[1];
  return base.replace(/\/+$/, "");
}

function config() {
  const safe = process.env.SAFE_ADDRESS || "";
  return {
    safe,
    valid: isAddress(safe),
    chainId: Number(process.env.SAFE_CHAIN_ID || 1),
    signingEnabled: process.env.BOT_ALLOW_SIGNING === "1",
    hasSigner: Boolean(process.env.SAFE_SIGNER_PRIVATE_KEY),
    serviceUrl: serviceUrl(process.env.SAFE_CHAIN_ID || 1),
  };
}

function buildSafeTx(intent, nonce) {
  const value = BigInt(intent.value_wei || "0");
  return {
    to: getAddress(intent.to_addr),
    value,
    data: intent.data || "0x",
    operation: 0,
    safeTxGas: 0n,
    baseGas: 0n,
    gasPrice: 0n,
    gasToken: ZERO_ADDRESS,
    refundReceiver: ZERO_ADDRESS,
    nonce: BigInt(nonce),
  };
}

function domain(chainId, safeAddress) {
  return { chainId: Number(chainId), verifyingContract: getAddress(safeAddress) };
}

function hashSafeTx(safeTx, chainId, safeAddress) {
  return TypedDataEncoder.hash(domain(chainId, safeAddress), SAFE_TX_TYPES, safeTx);
}

async function fetchJson(url, options = {}) {
  const auth = process.env.SAFE_TX_SERVICE_API_KEY;
  const response = await fetch(url, {
    ...options,
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(Number(process.env.SAFE_TIMEOUT_MS || 15000)),
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch (error) {
    payload = { raw: text };
  }
  if (!response.ok) {
    const error = new Error(
      `Safe Tx Service HTTP ${response.status}: ${typeof payload === "string" ? payload : JSON.stringify(payload).slice(0, 300)}`
    );
    error.code = "safe_service";
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function getNonce(chainId, safeAddress) {
  const payload = await fetchJson(`${serviceUrl(chainId)}/api/v1/safes/${getAddress(safeAddress)}/`);
  const nonce = Number(payload?.nonce);
  if (!Number.isInteger(nonce) || nonce < 0) {
    throw Object.assign(new Error("Nonce Safe introuvable."), { code: "safe_nonce" });
  }
  return nonce;
}

function checkTarget(to) {
  const allowlist = String(process.env.SAFE_ALLOWED_TARGETS || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (!allowlist.length) return true;
  return allowlist.some((entry) => isAddress(entry) && entry.toLowerCase() === String(to).toLowerCase());
}

function prepareProposal(intent, nonce) {
  const settings = config();
  if (!settings.valid) {
    throw Object.assign(new Error("SAFE_ADDRESS manquant ou invalide."), { code: "safe_missing" });
  }
  if (!isAddress(intent.to_addr)) {
    throw Object.assign(new Error("Adresse cible invalide."), { code: "target_invalid" });
  }
  if (!checkTarget(intent.to_addr)) {
    throw Object.assign(new Error("Adresse cible hors allowlist SAFE_ALLOWED_TARGETS."), { code: "target_not_allowed" });
  }
  const safeTx = buildSafeTx(intent, nonce);
  const safeTxHash = hashSafeTx(safeTx, intent.chain_id, settings.safe);
  return { settings, safeTx, safeTxHash };
}

async function proposeIntent(intent, options = {}) {
  const settings = config();
  if (!settings.valid) {
    throw Object.assign(new Error("SAFE_ADDRESS manquant ou invalide."), { code: "safe_missing" });
  }
  if (!settings.signingEnabled || !settings.hasSigner) {
    return {
      status: "manual",
      reason:
        "Signature desactivee : definir BOT_ALLOW_SIGNING=1 et SAFE_SIGNER_PRIVATE_KEY (signer de service), ou proposer manuellement depuis l'UI Safe.",
      safe_address: settings.safe,
      intent_id: intent.id || null,
      unsigned: {
        to: intent.to_addr,
        value: String(intent.value_wei || "0"),
        data: intent.data,
        chain_id: intent.chain_id,
      },
    };
  }

  const nonce = options.nonce ?? (await getNonce(intent.chain_id, settings.safe));
  const { safeTx, safeTxHash } = prepareProposal(intent, nonce);

  const wallet = new Wallet(process.env.SAFE_SIGNER_PRIVATE_KEY);
  const signature = await wallet.signTypedData(
    domain(intent.chain_id, settings.safe),
    SAFE_TX_TYPES,
    safeTx
  );

  const body = {
    to: safeTx.to,
    value: safeTx.value.toString(),
    data: safeTx.data,
    operation: safeTx.operation,
    safeTxGas: safeTx.safeTxGas.toString(),
    baseGas: safeTx.baseGas.toString(),
    gasPrice: safeTx.gasPrice.toString(),
    gasToken: safeTx.gasToken,
    refundReceiver: safeTx.refundReceiver,
    nonce,
    safeTxHash,
    contractTransactionHash: safeTxHash,
    sender: wallet.address,
    signature,
    origin: process.env.SAFE_ORIGIN || "mfb-fund-ops",
  };

  const payload = await fetchJson(
    `${settings.serviceUrl}/api/v1/safes/${getAddress(settings.safe)}/multisig-transactions/`,
    { method: "POST", body: JSON.stringify(body) }
  );

  return {
    status: "proposed",
    safe_address: settings.safe,
    safe_tx_hash: safeTxHash,
    nonce,
    signer: wallet.address,
    service: settings.serviceUrl,
    response: payload,
  };
}

function unsignedProposal(intent) {
  const settings = config();
  const nonceEnv = Number(process.env.SAFE_NONCE);
  const nonce = Number.isInteger(nonceEnv) && nonceEnv >= 0 ? nonceEnv : null;
  const safeTx = buildSafeTx(intent, nonce ?? 0);
  const safeTxHash = settings.valid ? hashSafeTx(safeTx, intent.chain_id, settings.safe) : "";
  return {
    safe_address: settings.safe,
    chain_id: Number(intent.chain_id),
    nonce,
    safe_tx_hash: safeTxHash,
    to: safeTx.to,
    value: safeTx.value.toString(),
    data: safeTx.data,
    operation: 0,
  };
}

module.exports = {
  SAFE_TX_TYPES,
  config,
  serviceUrl,
  getNonce,
  buildSafeTx,
  hashSafeTx,
  prepareProposal,
  proposeIntent,
  unsignedProposal,
  checkTarget,
};
