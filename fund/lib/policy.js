const { get } = require("./db");
const { getProtocol } = require("./protocols");
const { buildContext, requiredFieldsFor } = require("./templates");

const ACTIVE_STATUSES = [
  "ready",
  "queued",
  "submitted",
  "manual",
  "offers",
  "accepted",
  "funded",
  "repaying",
];

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function limit(name, fallback) {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function isAddress(value) {
  return typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function dailySubmitted(safeAddress) {
  const row = safeAddress
    ? get(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM loan_requests
         WHERE submitted_at LIKE ? AND safe_address = ? AND status NOT IN ('draft','ready','cancelled','rejected')`,
        [`${today()}%`, safeAddress]
      )
    : get(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM loan_requests
         WHERE submitted_at LIKE ? AND status NOT IN ('draft','ready','cancelled','rejected')`,
        [`${today()}%`]
      );
  return num(row?.total, 0);
}

function duplicateActive(protocolId, excludeId) {
  const row = get(
    `SELECT COUNT(*) AS total FROM loan_requests
     WHERE protocol_id = ? AND id != ? AND status IN (${ACTIVE_STATUSES.map(() => "?").join(",")})`,
    [protocolId, excludeId || 0, ...ACTIVE_STATUSES]
  );
  return num(row?.total, 0);
}

function check(request, settings = {}) {
  const protocol = getProtocol(request.protocol_id);
  const errors = [];
  const warnings = [];

  if (!protocol) {
    errors.push({ code: "protocol_unknown", message: "Protocole inconnu." });
    return { ok: false, errors, warnings, limits: {} };
  }

  const ctx = buildContext(request, settings);
  const maxRequest = limit("BOT_MAX_REQUEST_USD", 100000);
  const maxDaily = limit("BOT_MAX_DAILY_USD", 250000);
  const amount = num(request.amount);

  if (!amount || amount <= 0) {
    errors.push({ code: "amount_invalid", message: "Le montant doit etre superieur a 0." });
  }
  if (amount > maxRequest) {
    errors.push({
      code: "amount_over_cap",
      message: `Montant ${amount} > plafond par demande BOT_MAX_REQUEST_USD=${maxRequest}. Segmenter en tranches.`,
    });
  }
  if (protocol.maxAmount && amount > protocol.maxAmount) {
    const severity = protocol.maxAmount <= 10000 ? errors : warnings;
    severity.push({
      code: "protocol_ticket",
      message: `Ticket ${amount} > maximum indicatif ${protocol.maxAmount} pour ${protocol.name}. Prevoir plusieurs contrats/tranches.`,
    });
  }
  if (amount < num(protocol.minAmount)) {
    errors.push({
      code: "protocol_min",
      message: `Ticket ${amount} < minimum ${protocol.minAmount} pour ${protocol.name}.`,
    });
  }

  if (!request.safe_address || !(isAddress(request.safe_address) || String(request.safe_address).startsWith("["))) {
    errors.push({
      code: "safe_missing",
      message: "Adresse Gnosis Safe manquante ou invalide (SAFE_ADDRESS ou champ safe_address).",
    });
  }
  if (!settings.safe_address && !request.safe_address) {
    warnings.push({
      code: "safe_not_configured",
      message: "Renseigner SAFE_ADDRESS dans les parametres ou .env avant soumission.",
    });
  }

  if (protocol.collateral) {
    if (num(request.collateral_amount) <= 0) {
      errors.push({
        code: "collateral_missing",
        message: `${protocol.name} exige un collateral : renseigner collateral et collateral_amount.`,
      });
    }
    if (num(request.ltv) <= 0) {
      warnings.push({ code: "ltv_missing", message: "LTV non renseignee (recommande : <= 50%)." });
    }
    if (num(request.ltv) > 75) {
      errors.push({ code: "ltv_too_high", message: "LTV > 75% : risque de liquidation trop eleve." });
    } else if (num(request.ltv) > 60) {
      warnings.push({ code: "ltv_high", message: "LTV > 60% : buffer de liquidation faible." });
    }
  }

  if (protocol.kyb) {
    if (process.env.BOT_ALLOW_KYB === "1") {
      warnings.push({
        code: "kyb_required",
        message: `${protocol.name} exige un KYB/KYC institutionnel : eligibilite a confirmer.`,
      });
    } else {
      errors.push({
        code: "kyb_required",
        message: `${protocol.name} exige une entite/KYB : hors contrainte actuelle. Utiliser BOT_ALLOW_KYB=1 pour forcer.`,
      });
    }
  }
  if (protocol.kyc && !protocol.kyb) {
    warnings.push({
      code: "kyc_required",
      message: `${protocol.name} demande un KYC (ID + selfie) et une confirmation d'eligibilite Benin.`,
    });
  }
  if (protocol.adapter === "manual" || protocol.adapter === "manual-defi") {
    warnings.push({
      code: "manual_adapter",
      message: `${protocol.name} : soumission manuelle assistee (aucun endpoint public configure).`,
    });
  }
  if (protocol.adapter === "aave-v3" && !process.env.RPC_URL) {
    warnings.push({
      code: "rpc_missing",
      message: "RPC_URL absent : simulation et encodage DeFi limites.",
    });
  }

  const missing = requiredFieldsFor(request, ctx);
  if (missing.length) {
    errors.push({
      code: "fields_missing",
      message: `Champs requis manquants : ${missing.join(", ")}.`,
    });
  }

  if (duplicateActive(protocol.id, request.id) >= 2) {
    warnings.push({
      code: "duplicate_active",
      message: `Plusieurs demandes actives deja en cours pour ${protocol.name}.`,
    });
  }

  const submittedToday = dailySubmitted(request.safe_address || settings.safe_address);
  if (submittedToday + amount > maxDaily) {
    errors.push({
      code: "daily_cap",
      message: `Plafond journalier BOT_MAX_DAILY_USD=${maxDaily} depasse (${submittedToday} + ${amount}).`,
    });
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    limits: { maxRequest, maxDaily, submittedToday, remainingToday: Math.max(0, maxDaily - submittedToday) },
    protocol: protocol.id,
    checkedAt: new Date().toISOString(),
  };
}

function tranches(amount, maxTicket = 50000, minTicket = 25000) {
  const total = Math.max(0, Math.round(num(amount)));
  if (!total) return [];
  const ceiling = Math.max(1, Math.round(num(maxTicket, 50000)));
  const floor = Math.max(0, Math.round(num(minTicket, 25000)));
  const parts = [];
  let remaining = total;
  while (remaining > 0) {
    let slice = Math.min(ceiling, remaining);
    if (remaining - slice > 0 && remaining - slice < floor) {
      slice = Math.max(floor, Math.ceil(remaining / 2));
      slice = Math.min(ceiling, slice);
    }
    parts.push(slice);
    remaining -= slice;
  }
  return parts;
}

const TRANSITIONS = {
  draft: ["ready", "cancelled"],
  ready: ["queued", "submitted", "manual", "accepted", "cancelled"],
  queued: ["submitted", "manual", "ready", "cancelled"],
  submitted: ["offers", "accepted", "rejected", "cancelled"],
  manual: ["submitted", "offers", "accepted", "rejected", "cancelled"],
  offers: ["accepted", "rejected", "cancelled"],
  accepted: ["funded", "cancelled"],
  funded: ["repaying"],
  repaying: ["closed"],
  closed: [],
  rejected: ["ready"],
  cancelled: [],
};

function canTransition(from, to) {
  return Boolean(TRANSITIONS[from] && TRANSITIONS[from].includes(to));
}

module.exports = {
  check,
  tranches,
  canTransition,
  TRANSITIONS,
  ACTIVE_STATUSES,
  isAddress,
  dailySubmitted,
};
