const { buildContext } = require("./templates");
const { buildAaveIntent } = require("./defi");

function timeoutMs() {
  return Number(process.env.SUBMIT_TIMEOUT_MS || 15000);
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs()),
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch (error) {
    payload = { raw: text.slice(0, 1000) };
  }
  if (!response.ok) {
    const error = new Error(`Soumission HTTP ${response.status}: ${text.slice(0, 300)}`);
    error.code = "submission_failed";
    error.status = response.status;
    throw error;
  }
  return { status: response.status, payload };
}

function basePayload(request, protocol, dossier, message, settings) {
  const ctx = buildContext(request, settings);
  return {
    source: "mfb-fund-ops",
    generated_at: new Date().toISOString(),
    protocol: {
      id: protocol.id,
      name: protocol.name,
      link: protocol.link,
      channel: protocol.channel,
      eligibility: protocol.eligibility,
    },
    request: {
      id: request.id,
      amount: Number(request.amount),
      asset: request.asset,
      network: request.network,
      duration_days: Number(request.duration_days),
      rate_max: Number(request.rate_max),
      ltv: Number(request.ltv),
      collateral: request.collateral,
      collateral_amount: Number(request.collateral_amount),
      safe_address: request.safe_address,
      purpose: request.purpose,
      next_action: request.next_action,
      next_action_on: request.next_action_on,
    },
    contact: {
      name: request.contact_name || settings.organization || "Mad For Bounce",
      channel: request.contact_channel,
    },
    organization: {
      name: ctx.organization,
      festival: ctx.festival,
      location: ctx.location,
      dates: ctx.dates,
      traction: ctx.reservations,
    },
    dossier,
    message,
  };
}

function manualInstructions(protocol, request) {
  const steps = [];
  if (protocol.channel === "defi") {
    steps.push(
      "1. Verifier le collateral (montant, reseau, proprietaire).",
      "2. Generer les intents supply + borrow via POST /api/loan-requests/:id/intents.",
      "3. Simuler chaque intent (POST /api/intents/:id/simulate) avant toute proposition.",
      "4. Proposer la transaction au Safe (POST /api/intents/:id/propose) puis faire signer le seuil.",
      "5. Verifier la reception USDC/USDT sur le Safe et enregistrer un flux."
    );
  } else if (protocol.channel === "p2p_btc") {
    steps.push(
      `1. Se connecter a ${protocol.link} et creer/parcourir les offres.`,
      `2. Creer une demande de ${request.amount} ${request.asset} contre ${request.collateral_amount || "[X]"} ${request.collateral || "BTC"} (duree ${request.duration_days} j, LTV ${request.ltv || "[..]"}%).`,
      "3. Accepter les termes, generer le contrat multisig, deposer le BTC en escrow.",
      "4. A l'acceptation, renseigner les termes dans l'app (POST /api/loan-requests/:id/accept).",
      "5. Rembourser capital + interets avant echeance pour liberer le BTC."
    );
  } else if (protocol.channel === "p2p_reputation") {
    steps.push(
      `1. Connecter le wallet sur ${protocol.link}.`,
      `2. Publier une loan request de ${request.amount} ${request.asset} (duree ${request.duration_days} j, taux max ${request.rate_max || "[..]"}%).`,
      "3. Partager la demande (communaute, diaspora) et suivre les offres.",
      "4. Si financement >= 80%, selectionner les offres et recevoir les fonds sur le Safe.",
      "5. Enregistrer l'engagement puis rembourser on-chain."
    );
  } else if (protocol.channel === "kyc_credit") {
    steps.push(
      `1. Se connecter sur ${protocol.link}.`,
      "2. Completer le KYC (ID + selfie) et confirmer l'eligibilite Benin.",
      "3. Demander la limite de credit et emprunter dans la limite.",
      "4. Rembourser a temps pour augmenter la limite."
    );
  } else {
    steps.push(
      `1. Ecrire a ${protocol.name} (${protocol.link}) avec le message prepare.`,
      "2. Envoyer le data room et le one-pager.",
      "3. Qualifier l'eligibilite (KYC/KYB, ticket, delais).",
      "4. Si accord, enregistrer les termes via /accept."
    );
  }
  return steps;
}

function defiIntentSpecs(request, protocol) {
  if (protocol.adapter !== "aave-v3") return null;
  return [
    buildAaveIntent(request, "supply"),
    buildAaveIntent(request, "borrow"),
  ];
}

async function submit(request, protocol, dossier, message, settings, options = {}) {
  const payload = basePayload(request, protocol, dossier, message, settings);
  const dryRun = Boolean(options.dryRun);

  if (protocol.adapter === "aave-v3") {
    const specs = defiIntentSpecs(request, protocol);
    return {
      mode: "defi",
      status: "manual",
      payload,
      intents: specs,
      instructions: manualInstructions(protocol, request),
      external_ref: "",
    };
  }

  if (protocol.adapter === "manual-defi") {
    return {
      mode: "manual",
      status: "manual",
      payload,
      intents: null,
      instructions: [
        "1. Choisir le marche/vault et recuperer l'adresse du contrat.",
        "2. Construire l'intent (supply/borrow) manuellement ou via l'UI du protocole.",
        "3. Simuler avant proposition Safe, puis faire signer le seuil.",
        ...manualInstructions(protocol, request),
      ],
      external_ref: "",
    };
  }

  const webhookUrl = (protocol.envKey && process.env[protocol.envKey]) || process.env.SUBMIT_WEBHOOK_URL;
  if (webhookUrl) {
    if (dryRun) {
      return {
        mode: "webhook",
        status: "ready",
        payload: { url: webhookUrl, body: payload },
        instructions: [],
        external_ref: "",
        dry_run: true,
      };
    }
    const result = await postJson(webhookUrl, payload);
    return {
      mode: "webhook",
      status: "submitted",
      payload,
      instructions: [],
      external_ref: String(result.payload?.id || result.payload?.reference || ""),
      http_status: result.status,
    };
  }

  if (protocol.adapter === "webhook" && process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    const text = `${message}\n\n---\nDossier: ${(dossier.checklist || []).slice(0, 6).join(" | ")}`;
    if (dryRun) {
      return {
        mode: "telegram",
        status: "ready",
        payload: { chat_id: process.env.TELEGRAM_CHAT_ID, text: text.slice(0, 4000) },
        instructions: [],
        external_ref: "",
        dry_run: true,
      };
    }
    const result = await postJson(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      { chat_id: process.env.TELEGRAM_CHAT_ID, text: text.slice(0, 4000), disable_web_page_preview: true }
    );
    return {
      mode: "telegram",
      status: "submitted",
      payload,
      instructions: [],
      external_ref: String(result.payload?.result?.message_id || ""),
      http_status: result.status,
    };
  }

  if (protocol.adapter === "webhook" && process.env.DISCORD_WEBHOOK_URL) {
    const content = `${message}\n\nDossier: ${(dossier.checklist || []).slice(0, 6).join(" | ")}`.slice(0, 1900);
    if (dryRun) {
      return {
        mode: "discord",
        status: "ready",
        payload: { url: process.env.DISCORD_WEBHOOK_URL, body: { content } },
        instructions: [],
        external_ref: "",
        dry_run: true,
      };
    }
    const result = await postJson(process.env.DISCORD_WEBHOOK_URL, { content });
    return {
      mode: "discord",
      status: "submitted",
      payload,
      instructions: [],
      external_ref: "",
      http_status: result.status,
    };
  }

  return {
    mode: "manual",
    status: "manual",
    payload,
    instructions: manualInstructions(protocol, request),
    external_ref: "",
  };
}

module.exports = {
  submit,
  basePayload,
  manualInstructions,
  postJson,
};
