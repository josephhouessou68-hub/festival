const { Interface, isAddress, parseUnits, MaxUint256 } = require("ethers");

const AAVE_POOL_ABI = [
  "function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode)",
  "function borrow(address asset, uint256 amount, uint256 interestRateMode, uint16 referralCode, address onBehalfOf)",
  "function repay(address asset, uint256 amount, uint256 interestRateMode, address onBehalfOf)",
  "function withdraw(address asset, uint256 amount, address to)",
];

const aaveInterface = new Interface(AAVE_POOL_ABI);

const NETWORKS = {
  ethereum: {
    chainId: 1,
    aavePool: "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2",
    assets: {
      USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
      USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
      DAI: { address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", decimals: 18 },
      WETH: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", decimals: 18 },
      ETH: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", decimals: 18 },
      WBTC: { address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", decimals: 8 },
      BTC: { address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", decimals: 8 },
    },
  },
  base: {
    chainId: 8453,
    aavePool: "0xA238Dd80C259a72e81d7e4664a9801593F98d1c5",
    assets: {
      USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
      WETH: { address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      ETH: { address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      WBTC: { address: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", decimals: 8 },
    },
  },
  arbitrum: {
    chainId: 42161,
    aavePool: "0x794a61358D6845594F94dc1DB02A252b5b4814aD",
    assets: {
      USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      USDT: { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
      DAI: { address: "0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1", decimals: 18 },
      WETH: { address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", decimals: 18 },
      WBTC: { address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", decimals: 8 },
    },
  },
  optimism: {
    chainId: 10,
    aavePool: "0x794a61358D6845594F94dc1DB02A252b5b4814aD",
    assets: {
      USDC: { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      USDT: { address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
      DAI: { address: "0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1", decimals: 18 },
      WETH: { address: "0x4200000000000000000000000000000000000006", decimals: 18 },
    },
  },
  polygon: {
    chainId: 137,
    aavePool: "0x794a61358D6845594F94dc1DB02A252b5b4814aD",
    assets: {
      USDC: { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
      USDT: { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
      DAI: { address: "0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063", decimals: 18 },
      WETH: { address: "0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619", decimals: 18 },
      WBTC: { address: "0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6", decimals: 8 },
    },
  },
};

function networkConfig(network) {
  const key = String(network || "ethereum").toLowerCase();
  const config = NETWORKS[key];
  if (!config) {
    throw Object.assign(new Error(`Reseau non supporte pour Aave : ${network}`), { code: "network_unsupported" });
  }
  const envPool = process.env[`AAVE_POOL_${key.toUpperCase()}`];
  return { ...config, aavePool: envPool && isAddress(envPool) ? envPool : config.aavePool, key };
}

function tokenConfig(network, symbol) {
  const config = networkConfig(network);
  const upper = String(symbol || "").toUpperCase();
  const envAddress = process.env[`TOKEN_${upper}_${config.key.toUpperCase()}`];
  const token = config.assets[upper];
  if (!token && !(envAddress && isAddress(envAddress))) {
    throw Object.assign(new Error(`Actif non supporte sur ${config.key} : ${symbol}`), {
      code: "asset_unsupported",
    });
  }
  const decimals = token ? token.decimals : Number(process.env[`TOKEN_${upper}_DECIMALS`] || 18);
  return {
    symbol: upper,
    address: envAddress && isAddress(envAddress) ? envAddress : token.address,
    decimals,
  };
}

function amountToUnits(amount, decimals) {
  const normalized = String(Number(amount) || 0);
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw Object.assign(new Error(`Montant invalide : ${amount}`), { code: "amount_invalid" });
  }
  return parseUnits(normalized, decimals);
}

function buildAaveIntent(request, kind, options = {}) {
  const safe = options.safeAddress || request.safe_address;
  if (!safe || !isAddress(safe)) {
    throw Object.assign(new Error("Adresse Safe invalide pour l'intent DeFi."), { code: "safe_invalid" });
  }
  const network = options.network || request.network || "ethereum";
  const config = networkConfig(network);
  const referralCode = Number(process.env.AAVE_REFERRAL_CODE || 0);

  if (kind === "supply") {
    const token = tokenConfig(network, request.collateral);
    const amount = amountToUnits(Number(request.collateral_amount) || 0, token.decimals);
    const data = aaveInterface.encodeFunctionData("supply", [token.address, amount, safe, referralCode]);
    return intent(config, "supply", data, `Aave supply ${request.collateral_amount} ${token.symbol} pour le Safe`);
  }

  if (kind === "borrow") {
    const token = tokenConfig(network, request.asset || "USDC");
    const amount = amountToUnits(Number(request.amount) || 0, token.decimals);
    const rateMode = Number(process.env.AAVE_INTEREST_RATE_MODE || 2);
    const data = aaveInterface.encodeFunctionData("borrow", [
      token.address,
      amount,
      rateMode,
      referralCode,
      safe,
    ]);
    return intent(config, "borrow", data, `Aave borrow ${request.amount} ${token.symbol} vers le Safe`);
  }

  if (kind === "repay") {
    const token = tokenConfig(network, request.asset || "USDC");
    const amount = options.full ? MaxUint256 : amountToUnits(Number(options.amount ?? request.amount) || 0, token.decimals);
    const rateMode = Number(process.env.AAVE_INTEREST_RATE_MODE || 2);
    const data = aaveInterface.encodeFunctionData("repay", [token.address, amount, rateMode, safe]);
    return intent(config, "repay", data, `Aave repay ${options.full ? "totalite" : options.amount || request.amount} ${token.symbol}`);
  }

  if (kind === "withdraw") {
    const token = tokenConfig(network, request.collateral);
    const amount = options.full
      ? MaxUint256
      : amountToUnits(Number(options.amount ?? request.collateral_amount) || 0, token.decimals);
    const data = aaveInterface.encodeFunctionData("withdraw", [token.address, amount, safe]);
    return intent(config, "withdraw", data, `Aave withdraw ${options.full ? "totalite" : amount} ${token.symbol}`);
  }

  throw Object.assign(new Error(`Type d'intent DeFi inconnu : ${kind}`), { code: "intent_unknown" });
}

function intent(config, kind, data, description) {
  return {
    kind,
    chain_id: config.chainId,
    to_addr: config.aavePool,
    value_wei: "0",
    data,
    description,
    protocol: "aave-v3",
    network: config.key,
  };
}

async function rpcCall(method, params, rpcUrl = process.env.RPC_URL) {
  if (!rpcUrl) {
    throw Object.assign(new Error("RPC_URL non configure."), { code: "rpc_missing" });
  }
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
    signal: AbortSignal.timeout(Number(process.env.RPC_TIMEOUT_MS || 10000)),
  });
  if (!response.ok) {
    throw Object.assign(new Error(`RPC HTTP ${response.status}`), { code: "rpc_http" });
  }
  const payload = await response.json();
  if (payload.error) {
    const error = new Error(payload.error.message || "Erreur RPC");
    error.code = "rpc_error";
    error.data = payload.error.data;
    throw error;
  }
  return payload.result;
}

async function simulateIntent(intentRecord) {
  const from = process.env.SAFE_ADDRESS;
  if (!from || !isAddress(from)) {
    throw Object.assign(new Error("SAFE_ADDRESS requis pour simuler depuis le Safe."), { code: "safe_missing" });
  }
  const result = await rpcCall("eth_call", [
    { from, to: intentRecord.to_addr, value: "0x0", data: intentRecord.data },
    "latest",
  ]);
  return {
    ok: true,
    from,
    to: intentRecord.to_addr,
    chain_id: intentRecord.chain_id,
    result,
    simulated_at: new Date().toISOString(),
  };
}

async function chainId() {
  const value = await rpcCall("eth_chainId", []);
  return Number.parseInt(value, 16);
}

module.exports = {
  NETWORKS,
  networkConfig,
  tokenConfig,
  buildAaveIntent,
  simulateIntent,
  rpcCall,
  chainId,
};
