const repo = require("./repo");
const lending = require("./lending-repo");
const { getProtocol } = require("./protocols");
const { prepare: buildDocuments } = require("./templates");
const policy = require("./policy");
const adapters = require("./adapters");
const defi = require("./defi");
const safe = require("./safe");

function httpError(status, message, extra = {}) {
  return Object.assign(new Error(message), { status, ...extra });
}

function text(value, max = 2000) {
  return String(value ?? "").trim().slice(0, max);
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function dateOrEmpty(value) {
  const candidate = text(value, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(candidate) ? candidate : "";
}

function normalize(body, existing = {}) {
  const protocolId = text(body.protocol_id ?? existing.protocol_id, 60).toLowerCase();
  const protocol = getProtocol(protocolId);
  if (!protocol) {
    throw httpError(400, `Protocole inconnu : ${protocolId || "(vide)"}. Voir GET /api/protocols.`);
  }
  const settings = repo.getSettings();
  return {
    protocol,
    fields: {
      protocol_id: protocol.id,
      channel: protocol.channel,
      adapter: protocol.adapter,
      amount: Math.max(0, number(body.amount ?? existing.amount, 0)),
      asset: text(body.asset ?? existing.asset ?? "USDC", 16).toUpperCase(),
      network: text(body.network ?? existing.network ?? protocol.defaultNetwork ?? "ethereum", 24).toLowerCase(),
      rate_max: Math.max(0, number(body.rate_max ?? existing.rate_max, 0)),
      duration_days: Math.max(1, Math.round(number(body.duration_days ?? existing.duration_days, 90))),
      ltv: Math.max(0, number(body.ltv ?? existing.ltv, 0)),
      collateral: text(body.collateral ?? existing.collateral ?? "", 40).toUpperCase(),
      collateral_amount: Math.max(0, number(body.collateral_amount ?? existing.collateral_amount, 0)),
      purpose: text(body.purpose ?? existing.purpose ?? "", 800),
      contact_name: text(body.contact_name ?? existing.contact_name ?? settings.organization ?? "", 160),
      contact_channel: text(body.contact_channel ?? existing.contact_channel ?? "", 240),
      safe_address: text(body.safe_address ?? existing.safe_address ?? settings.safe_address ?? process.env.SAFE_ADDRESS ?? "", 80),
      notes: text(body.notes ?? existing.notes ?? "", 4000),
      next_action: text(body.next_action ?? existing.next_action ?? "", 240),
      next_action_on: dateOrEmpty(body.next_action_on ?? existing.next_action_on),
    },
  };
}

function refreshDocuments(request, settings = repo.getSettings()) {
  const documents = buildDocuments(request, settings);
  return {
    ...documents,
    policy: policy.check({ ...request, dossier: undefined }, settings),
  };
}

function createRequest(body = {}) {
  const { protocol, fields } = normalize(body);
  if (!fields.amount) throw httpError(400, "Le montant est obligatoire.");
  if (!fields.duration_days) fields.duration_days = 90;

  const created = lending.createRequest({ ...fields, status: "draft" });
  lending.addEvent(created.id, "created", `Demande creee pour ${protocol.name} (${fields.amount} ${fields.asset}).`);
  return prepareRequest(created.id);
}

function prepareRequest(id, actor = "bot") {
  const request = lending.getRequest(id);
  if (!request) throw httpError(404, "Demande introuvable.");
  const settings = repo.getSettings();
  const documents = buildDocuments(request, settings);
  const check = policy.check(request, settings);
  const status = request.status === "draft" && check.ok ? "ready" : request.status;
  const payload = {
    message: documents.message,
    dossier: JSON.stringify(documents.dossier),
    policy: JSON.stringify(check),
    status,
  };
  const updated = lending.updateRequest(id, payload);
  lending.addEvent(
    id,
    "prepared",
    check.ok ? "Dossier et message generes ; demande prete." : `Pre-requis manquants : ${check.errors.map((e) => e.message).join(" ")}`,
    actor
  );
  return { ...updated, dossier: documents.dossier, policy: check };
}

async function submitRequest(id, options = {}) {
  const request = lending.getRequest(id);
  if (!request) throw httpError(404, "Demande introuvable.");
  if (!["draft", "ready", "queued", "manual", "rejected"].includes(request.status)) {
    throw httpError(409, `Statut ${request.status} incompatible avec une soumission.`);
  }
  const protocol = getProtocol(request.protocol_id);
  if (!protocol) throw httpError(400, "Protocole inconnu.");

  const settings = repo.getSettings();
  const documents = buildDocuments(request, settings);
  const check = policy.check(request, settings);
  if (!check.ok && !options.force) {
    throw httpError(409, `Regles de risque non satisfaites : ${check.errors.map((e) => e.message).join(" ")}`, {
      policy: check,
    });
  }

  const result = await adapters.submit(request, protocol, documents.dossier, documents.message, settings, {
    dryRun: options.dryRun,
  });

  if (options.dryRun) {
    return { dry_run: true, mode: result.mode, status: result.status, payload: result.payload, intents: result.intents, instructions: result.instructions };
  }

  const createdIntents = [];
  if (result.intents) {
    for (const spec of result.intents) {
      createdIntents.push(
        lending.createIntent({
          request_id: id,
          kind: spec.kind,
          chain_id: spec.chain_id,
          to_addr: spec.to_addr,
          value_wei: spec.value_wei,
          data: spec.data,
          description: spec.description,
          status: "draft",
        })
      );
    }
  }

  const nextActionOn = lending.addDays(lending.today(), 3);
  const updated = lending.updateRequest(id, {
    status: result.status === "submitted" ? "submitted" : "manual",
    message: documents.message,
    dossier: JSON.stringify(documents.dossier),
    policy: JSON.stringify(check),
    payload: JSON.stringify(result.payload),
    adapter: result.mode,
    external_ref: result.external_ref || "",
    submitted_at: result.status === "submitted" ? new Date().toISOString() : "",
    next_action: result.status === "submitted" ? "Relancer si pas de reponse sous 72h" : "Soumettre manuellement via le canal indique",
    next_action_on: nextActionOn,
  });
  lending.addEvent(
    id,
    "submitted",
    result.status === "submitted"
      ? `Soumis via ${result.mode}${result.external_ref ? ` (ref ${result.external_ref})` : ""}.`
      : `Soumission manuelle requise (${result.mode}).`,
    options.actor || "bot"
  );
  if (createdIntents.length) {
    lending.addEvent(id, "intents", `${createdIntents.length} intent(s) DeFi genere(s) : ${createdIntents.map((i) => i.kind).join(", ")}.`);
  }
  lending.enqueueJob("follow_up", id, `${nextActionOn} 09:00:00`);

  return {
    ...updated,
    dossier: documents.dossier,
    policy: check,
    submission: { mode: result.mode, instructions: result.instructions, http_status: result.http_status },
    intents: createdIntents,
  };
}

function acceptRequest(id, body = {}) {
  const request = lending.getRequest(id);
  if (!request) throw httpError(404, "Demande introuvable.");
  if (!policy.canTransition(request.status, "accepted")) {
    throw httpError(409, `Transition ${request.status} -> accepted interdite.`);
  }
  const principal = Math.max(0, number(body.amount ?? request.amount));
  const rate = Math.max(0, number(body.rate ?? request.rate_max));
  const duration = Math.max(1, Math.round(number(body.duration_days ?? request.duration_days)));
  if (!principal) throw httpError(400, "Montant accepte invalide.");

  const updated = lending.updateRequest(id, {
    status: "accepted",
    amount: principal,
    rate_max: rate,
    duration_days: duration,
    next_action: "Attendre le tirage / la reception des fonds sur le Safe",
  });

  const debt = repo.createDebt({
    counterparty: getProtocol(request.protocol_id)?.name || request.protocol_id,
    kind: `Pret ${request.channel} (${request.protocol_id})`,
    principal,
    rate,
    start_date: lending.today(),
    maturity: lending.addDays(lending.today(), duration),
    collateral: request.collateral ? `${request.collateral_amount} ${request.collateral}` : "",
    status: "engage",
    proof: `loan_request:${id}`,
    notes: request.purpose || "",
  });

  const schedule = lending.createSchedule(id, lending.today());
  lending.addEvent(
    id,
    "accepted",
    `Termes acceptes : ${principal} ${request.asset} a ${rate}% sur ${duration} j. Echeancier 6 mois cree (debt #${debt.id}).`
  );
  return { ...updated, debt, schedule };
}

function fundRequest(id, body = {}) {
  const request = lending.getRequest(id);
  if (!request) throw httpError(404, "Demande introuvable.");
  if (!policy.canTransition(request.status, "funded") && request.status !== "funded") {
    throw httpError(409, `Transition ${request.status} -> funded interdite.`);
  }
  const amount = Math.max(0, number(body.amount ?? request.amount));
  const txHash = text(body.tx_hash, 200);
  const network = text(body.network ?? request.network, 24);
  const asset = text(body.asset ?? request.asset, 16);
  const flow = repo.createFlow({
    date: lending.today(),
    direction: "in",
    category: "financement",
    counterparty: getProtocol(request.protocol_id)?.name || request.protocol_id,
    asset,
    amount,
    network,
    safe_address: request.safe_address,
    tx_hash: txHash,
    status: "recu",
    notes: `Tirage loan_request #${id}`,
  });
  const updated = lending.updateRequest(id, {
    status: "funded",
    funded_at: new Date().toISOString(),
    next_action: "Demarrer le remboursement selon l'echeancier",
  });
  const debts = repo.listDebts();
  const debt = debts.find((entry) => entry.proof === `loan_request:${id}`);
  const updatedDebt = debt ? repo.updateDebt(debt.id, { status: "encaisse" }) : null;
  lending.addEvent(id, "funded", `Fonds recus : ${amount} ${asset} sur ${network}${txHash ? ` (tx ${txHash})` : ""}. Flux #${flow.id}.`);
  return { ...updated, flow, debt: updatedDebt };
}

function markRepaying(id) {
  const request = lending.getRequest(id);
  if (!request) throw httpError(404, "Demande introuvable.");
  if (!policy.canTransition(request.status, "repaying")) {
    throw httpError(409, `Transition ${request.status} -> repaying interdite.`);
  }
  const updated = lending.updateRequest(id, { status: "repaying" });
  lending.addEvent(id, "repaying", "Phase de remboursement demarree.");
  return updated;
}

function closeRequest(id) {
  const request = lending.getRequest(id);
  if (!request) throw httpError(404, "Demande introuvable.");
  if (!policy.canTransition(request.status, "closed")) {
    throw httpError(409, `Transition ${request.status} -> closed interdite.`);
  }
  const updated = lending.updateRequest(id, { status: "closed", next_action: "" });
  const debts = repo.listDebts();
  const debt = debts.find((entry) => entry.proof === `loan_request:${id}`);
  if (debt) repo.updateDebt(debt.id, { status: "rembourse" });
  lending.addEvent(id, "closed", "Pret cloture : principal et interets rembourses.");
  return updated;
}

function updateRequest(id, body = {}) {
  const request = lending.getRequest(id);
  if (!request) throw httpError(404, "Demande introuvable.");
  const { fields } = normalize(body, request);
  delete fields.protocol_id;
  delete fields.channel;
  delete fields.adapter;
  const updated = lending.updateRequest(id, fields);
  lending.addEvent(id, "updated", "Champs de la demande mis a jour.");
  return prepareRequest(updated.id);
}

function createIntent(id, kind, options = {}) {
  const request = lending.getRequest(id);
  if (!request) throw httpError(404, "Demande introuvable.");
  const allowed = ["supply", "borrow", "repay", "withdraw"];
  if (!allowed.includes(kind)) throw httpError(400, `Intent inconnu : ${kind}.`);
  if (!["accepted", "funded", "repaying"].includes(request.status) && !["supply", "borrow"].includes(kind)) {
    throw httpError(409, `Intent ${kind} impossible au statut ${request.status}.`);
  }
  const spec = defi.buildAaveIntent(request, kind, options);
  const expectedChain = Number(process.env.SAFE_CHAIN_ID || 0);
  if (expectedChain && expectedChain !== spec.chain_id && process.env.BOT_ALLOW_CROSS_CHAIN !== "1") {
    throw httpError(409, `Chaine intent ${spec.chain_id} != SAFE_CHAIN_ID ${expectedChain}.`);
  }
  const intent = lending.createIntent({
    request_id: id,
    kind: spec.kind,
    chain_id: spec.chain_id,
    to_addr: spec.to_addr,
    value_wei: spec.value_wei,
    data: spec.data,
    description: spec.description,
    status: "draft",
  });
  lending.addEvent(id, "intent_created", `${kind} : ${spec.description} (intent #${intent.id}).`);
  return intent;
}

async function simulateIntentById(intentId) {
  const intent = lending.getIntent(intentId);
  if (!intent) throw httpError(404, "Intent introuvable.");
  if (intent.status === "executed") throw httpError(409, "Intent deja execute.");
  try {
    const simulation = await defi.simulateIntent(intent);
    const updated = lending.updateIntent(intentId, { status: "simulated", simulation: JSON.stringify(simulation), error: "" });
    if (intent.request_id) lending.addEvent(intent.request_id, "intent_simulated", `Intent #${intentId} simule avec succes.`);
    return { ...updated, simulation };
  } catch (error) {
    const simulation = { ok: false, error: error.message, code: error.code || "", at: new Date().toISOString() };
    const updated = lending.updateIntent(intentId, { status: "failed", simulation: JSON.stringify(simulation), error: error.message });
    if (intent.request_id) lending.addEvent(intent.request_id, "intent_failed", `Simulation #${intentId} echouee : ${error.message}`);
    return { ...updated, simulation, error: error.message };
  }
}

async function proposeIntentById(intentId, options = {}) {
  const intent = lending.getIntent(intentId);
  if (!intent) throw httpError(404, "Intent introuvable.");
  if (intent.status === "executed") throw httpError(409, "Intent deja execute.");
  if (intent.status !== "simulated" && process.env.BOT_SKIP_SIMULATION !== "1") {
    throw httpError(409, "Simulation requise avant proposition (BOT_SKIP_SIMULATION=1 pour forcer).");
  }
  const result = await safe.proposeIntent(intent, { nonce: options.nonce });
  if (result.status === "proposed") {
    const updated = lending.updateIntent(intentId, { status: "proposed", safe_tx_hash: result.safe_tx_hash });
    if (intent.request_id) {
      lending.addEvent(intent.request_id, "intent_proposed", `Intent #${intentId} propose au Safe (${result.safe_tx_hash}).`);
    }
    return { ...updated, proposal: result };
  }
  if (intent.request_id) {
    lending.addEvent(intent.request_id, "intent_manual", `Intent #${intentId} : proposition manuelle requise.`);
  }
  return { ...intent, proposal: result };
}

function markIntentExecuted(intentId, txHash = "") {
  const intent = lending.getIntent(intentId);
  if (!intent) throw httpError(404, "Intent introuvable.");
  const updated = lending.updateIntent(intentId, { status: "executed" });
  if (intent.request_id) lending.addEvent(intent.request_id, "intent_executed", `Intent #${intentId} execute${txHash ? ` (tx ${txHash})` : ""}.`);
  return updated;
}

function getRequestDetails(id) {
  const request = lending.getRequest(id);
  if (!request) throw httpError(404, "Demande introuvable.");
  const settings = repo.getSettings();
  const protocol = getProtocol(request.protocol_id);
  const check = policy.check(request, settings);
  return {
    ...request,
    dossier: safeParse(request.dossier, {}),
    payload: safeParse(request.payload, {}),
    policy: check,
    protocol,
    events: lending.listEvents(id),
    repayments: lending.listRepayments(id),
    intents: lending.listIntents(id),
  };
}

function safeParse(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    return fallback;
  }
}

module.exports = {
  createRequest,
  prepareRequest,
  submitRequest,
  acceptRequest,
  fundRequest,
  markRepaying,
  closeRequest,
  updateRequest,
  createIntent,
  simulateIntentById,
  proposeIntentById,
  markIntentExecuted,
  getRequestDetails,
  safeParse,
};
