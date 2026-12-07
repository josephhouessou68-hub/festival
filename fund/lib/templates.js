const { getProtocol } = require("./protocols");

function money(value, currency = "USD") {
  const amount = Number(value) || 0;
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(amount)} ${currency}`;
}

function dateFr(iso) {
  if (!iso) return "[date]";
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function addDays(iso, days) {
  const date = new Date(`${iso || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Number(days || 0));
  return date.toISOString().slice(0, 10);
}

function buildContext(request, settings = {}) {
  const protocol = getProtocol(request.protocol_id) || {};
  const amount = Number(request.amount) || 0;
  const rate = Number(request.rate_max) || 0;
  const duration = Number(request.duration_days) || 90;
  const start = new Date().toISOString().slice(0, 10);
  const repaymentDate = addDays(start, duration);
  return {
    protocol,
    organization: settings.organization || "Mad For Bounce",
    festival: "festival urbain international Mad For Bounce",
    location: "Cotonou (Benin)",
    dates: "20-21 ou 27-28 aout 2027",
    amount: money(amount, request.asset || "USD"),
    amountRaw: amount,
    asset: request.asset || "USDC",
    rate,
    duration,
    ltv: Number(request.ltv) || 0,
    collateral: request.collateral || "[collateral]",
    collateralAmount: Number(request.collateral_amount) || 0,
    safe: request.safe_address || settings.safe_address || "[adresse Gnosis Safe]",
    network: request.network || protocol.defaultNetwork || "ethereum",
    repaymentDate,
    repaymentDateFr: dateFr(repaymentDate),
    startFr: dateFr(start),
    contact: request.contact_name || settings.organization || "Mad For Bounce",
    purpose: request.purpose || "financer les depenses operationnelles et la production du festival",
    reservations: "100 kUSD de reservations",
    tranches: "[25-100 k]",
  };
}

function messageFor(request, settings = {}) {
  const ctx = buildContext(request, settings);
  const channel = ctx.protocol.channel || request.channel || "manual";

  if (channel === "defi") {
    return [
      `Objet : Confirmation d'usage ${ctx.protocol.name || "DeFi"} via Gnosis Safe (emprunt ${ctx.asset})`,
      "",
      "Bonjour l'equipe,",
      "",
      `Nous exploitons un Gnosis Safe (reseau : ${ctx.network}, adresse : ${ctx.safe}) et souhaitons deposer ${ctx.collateralAmount ? `${ctx.collateralAmount} ${ctx.collateral}` : ctx.collateral} en collateral puis emprunter ${ctx.amount} pour ${ctx.purpose} (${ctx.festival}, ${ctx.location}, ${ctx.dates}). Remboursement prevu sur ${ctx.duration} jours (echeance ${ctx.repaymentDateFr}) via les revenus de billetterie et partenariats (traction : ${ctx.reservations}).`,
      "",
      `Pouvez-vous confirmer la compatibilite Safe/interface, les parametres de risque (LTV cible ${ctx.ltv || "[..]"}%, liquidation) et les bonnes pratiques recommandees ?`,
      "",
      `Merci,`,
      `${ctx.contact}`,
    ].join("\n");
  }

  if (channel === "p2p_btc") {
    return [
      "Bonjour,",
      "",
      `Nous cherchons a emprunter ${ctx.amount} contre ${ctx.collateralAmount ? `${ctx.collateralAmount} ${ctx.collateral}` : ctx.collateral} en escrow multisig (duree ${ctx.duration} jours, LTV ${ctx.ltv || "[..]"}%, taux max ${ctx.rate || "[..]"}%).`,
      "",
      `Les fonds serviront au financement operationnel du ${ctx.festival} a ${ctx.location} (${ctx.dates}). Traction : ${ctx.reservations}. Remboursement prevu le ${ctx.repaymentDateFr} via les revenus evenementiels, vers le Safe ${ctx.safe} (${ctx.network}).`,
      "",
      "Pouvez-vous confirmer vos conditions (taux, LTV, frais, reseau de versement, procedure de margin call/liquidation) ?",
      "",
      "Cordialement,",
      ctx.contact,
    ].join("\n");
  }

  if (channel === "p2p_reputation") {
    return [
      `Objet : Demande de pret ${ctx.asset} - evenement ${ctx.organization} (Cotonou)`,
      "",
      "Bonjour,",
      "",
      `Nous publions une demande de ${ctx.amount} (duree ${ctx.duration} jours, taux max ${ctx.rate || "[..]"}%) pour financer la production du ${ctx.festival} (${ctx.dates}, ${ctx.location}).`,
      "",
      `Traction : ${ctx.reservations}. Remboursement prevu sur ${ctx.duration} jours (echeance ${ctx.repaymentDateFr}). Wallet de reception : ${ctx.safe}, reseau ${ctx.network}. Nous pouvons partager un data room (budget, previsions, calendrier, preuves de traction).`,
      "",
      "Merci de considerer notre demande ou d'indiquer les informations supplementaires requises.",
      "",
      ctx.contact,
    ].join("\n");
  }

  if (channel === "kyc_credit") {
    return [
      "Objet : Demande d'acces / limite de credit pour besoins evenementiels",
      "",
      "Bonjour,",
      "",
      `Nous souhaitons ouvrir une limite de credit progressive (${ctx.amount}, duree ${ctx.duration} jours) pour le ${ctx.festival} a ${ctx.location} (${ctx.dates}).`,
      `Traction : ${ctx.reservations}. Le wallet de reception est le Safe ${ctx.safe} (${ctx.network}).`,
      "",
      "Merci de confirmer l'eligibilite depuis le Benin (KYC ID + selfie) et le processus d'augmentation de limite.",
      "",
      ctx.contact,
    ].join("\n");
  }

  if (channel === "event_finance") {
    return [
      `Objet : Financement evenementiel adosse billetterie - ${ctx.organization}`,
      "",
      "Bonjour,",
      "",
      `Nous recherchons un financement de ${ctx.amount} (duree ${ctx.duration} jours) adosse aux revenus de billetterie du ${ctx.festival} (${ctx.dates}, ${ctx.location}).`,
      `Traction : ${ctx.reservations}. Reception sur Gnosis Safe : ${ctx.safe} (${ctx.network}).`,
      "",
      "Pouvez-vous preciser vos conditions d'eligibilite (KYC seul, structure requise, integration ticketing, delais) ?",
      "",
      ctx.contact,
    ].join("\n");
  }

  return [
    "Objet : Exploration d'un financement adosse aux revenus de billetterie",
    "",
    "Bonjour,",
    "",
    `Nous explorons un financement de ${ctx.amount} adosse aux revenus de billetterie et contrats B2B du ${ctx.festival} (${ctx.dates}, ${ctx.location}).`,
    "Nous ne disposons pas encore d'entite constituee (KYC fondateurs possible).",
    "",
    "Quelles options pre-KYB, ou via structure partenaire, existent pour ce ticket ?",
    "",
    ctx.contact,
  ].join("\n");
}

function dossierFor(request, settings = {}) {
  const ctx = buildContext(request, settings);
  const channel = ctx.protocol.channel || request.channel || "manual";

  const common = [
    `One-pager : probleme, traction (${ctx.reservations}), use of funds, calendrier, plan de remboursement`,
    `Data room : reservations anonymisees, projections, budget detaille, calendrier, equipe`,
    `Adresse Gnosis Safe (${ctx.network}) : ${ctx.safe}`,
    "Politique de remboursement (3-6 mois) et waterfall",
    `Demande : ${ctx.amount}, duree ${ctx.duration} jours, taux max ${ctx.rate || "n/a"}%`,
  ];

  const byChannel = {
    defi: [
      "Inventaire du collateral et preuve de propriete (actif, montant, chaine)",
      `Parametres de risque : LTV cible ${ctx.ltv || "[..]"}%, health factor minimum, buffer, plan de liquidation`,
      "Simulation de la transaction (eth_call) avant proposition Safe",
      "Verification de la liquidite du pool et du reseau",
    ],
    p2p_btc: [
      "Preuve de capacite BTC (adresse/txid) et montant disponible",
      `Montant en stablecoin demande (${ctx.amount}), duree, taux max, reseau de reception`,
      "Procedure d'escrow multisig et de liberation du BTC",
      "Plan de remboursement et sources",
    ],
    p2p_reputation: [
      "Adresse wallet et historique on-chain",
      "Preuves de reputation / attestations si disponibles",
      "Tranches de demande et plan de remboursement",
      "Pour Union : identification des vouchers et montants de vouch",
    ],
    kyc_credit: [
      "Piece d'identite valide + selfie (KYC)",
      "Wallet de reception et plan d'usage/remboursement",
      "Confirmation d'eligibilite Benin",
    ],
    event_finance: [
      "Preuves de billetterie (volumes, reservations)",
      "Calendrier de l'evenement et partenaires",
      "Plan de settlement on-chain vers le Safe",
    ],
    institutional: [
      "Presentation de la structure (si existante) et beneficiaires effectifs",
      "Etats financiers / contrats / factures verifiables",
      "Politique AML et wallet de reception",
      "Prevoir >3 semaines (NDA, KYC/KYB, due diligence, term sheet)",
    ],
    manual: ["Data room completes", "Termes proposes par ecrit", "Plan de remboursement chiffre"],
  };

  return {
    channel,
    protocol: ctx.protocol.name,
    link: ctx.protocol.link,
    checklist: [...common, ...(byChannel[channel] || byChannel.manual)],
    requiredFields: requiredFieldsFor(request, ctx),
    generatedAt: new Date().toISOString(),
  };
}

function requiredFieldsFor(request, ctx) {
  const missing = [];
  if (!ctx.amountRaw || ctx.amountRaw <= 0) missing.push("amount");
  if (!request.asset) missing.push("asset");
  if (!request.network) missing.push("network");
  if (!ctx.safe || String(ctx.safe).startsWith("[")) missing.push("safe_address");
  if (!request.duration_days || Number(request.duration_days) <= 0) missing.push("duration_days");
  if (!request.rate_max || Number(request.rate_max) <= 0) missing.push("rate_max");
  if (ctx.protocol.collateral && !ctx.collateralAmount) missing.push("collateral_amount");
  if (ctx.protocol.collateral && !request.collateral) missing.push("collateral");
  return missing;
}

function prepare(request, settings = {}) {
  return {
    message: messageFor(request, settings),
    dossier: dossierFor(request, settings),
  };
}

module.exports = {
  prepare,
  messageFor,
  dossierFor,
  buildContext,
  requiredFieldsFor,
  money,
  dateFr,
  addDays,
};
