const crypto = require("node:crypto");
const { query } = require("./db");
const { normalizeEmail, isValidEmail, getSession } = require("./auth");
const sebpay = require("./sebpay");

// Prix de référence côté serveur, en FCFA par pass. Le prix envoyé par le navigateur est ignoré.
// Les clés correspondent au type de pass envoyé par billetterie.html (data-pass).
// À METTRE À JOUR si les tarifs changent.
const CATALOG = {
  "Standard — 1 jour": 15000,
  "VIP — 1 jour": 25000,
  "Pass 3 jours": 35000,
};

const CURRENCY = "XOF";
const RECONCILE_WINDOW_HOURS = 24;

function formatPrice(amount) {
  return `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
}

function baseUrl(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
  const host =
    req.headers["x-forwarded-host"] || req.headers.host || `localhost:${process.env.PORT || 3000}`;
  return (process.env.PUBLIC_URL || `${proto}://${host}`).replace(/\/+$/, "");
}

// Marque un paiement comme payé, une seule fois, de façon atomique.
async function markPaid(paymentId) {
  await query(
    `WITH p AS (
       UPDATE payments SET status = 'paid', paid_at = now()
        WHERE id = $1 AND status = 'pending'
        RETURNING ticket_id
     )
     UPDATE tickets SET status = 'paye', status_label = 'Payé'
      WHERE id IN (SELECT ticket_id FROM p)`,
    [paymentId]
  );
  // TODO : c'est ici (une seule fois par paiement) que l'on déclenchera le mint du NFT.
}

async function markRejected(paymentId) {
  await query(
    `WITH p AS (
       UPDATE payments SET status = 'rejected'
        WHERE id = $1 AND status = 'pending'
        RETURNING ticket_id
     )
     UPDATE tickets SET status = 'paiement_refuse', status_label = 'Paiement refusé'
      WHERE id IN (SELECT ticket_id FROM p)`,
    [paymentId]
  );
}

// Interroge SebPay pour un paiement en attente et met la base à jour.
async function reconcile(reference) {
  const result = await query("SELECT * FROM payments WHERE external_reference = $1 LIMIT 1", [
    reference,
  ]);
  const payment = result.rows[0];
  if (!payment) {
    return null;
  }
  if (payment.status !== "pending") {
    return payment.status;
  }

  const session = await sebpay.retrieveCheckoutSession(reference);
  const transactionStatus = String(session.transaction_status || "").toLowerCase();

  if (session.external_reference && session.external_reference !== reference) {
    console.error("[pay] référence incohérente", reference);
    return "pending";
  }

  if (transactionStatus === "approved") {
    if (session.amount != null && Number(session.amount) !== payment.amount) {
      console.error("[pay] montant incohérent", reference, session.amount, payment.amount);
      return "pending";
    }
    if (session.currency && String(session.currency).toUpperCase() !== payment.currency) {
      console.error("[pay] devise incohérente", reference, session.currency);
      return "pending";
    }
    await markPaid(payment.id);
    return "paid";
  }

  if (transactionStatus === "rejected") {
    await markRejected(payment.id);
    return "rejected";
  }

  return "pending";
}

// Rattrape les paiements récents d'un utilisateur dont le webhook n'est pas encore arrivé.
async function reconcileUser(userId) {
  const result = await query(
    `SELECT p.external_reference
       FROM payments p JOIN tickets t ON t.id = p.ticket_id
      WHERE t.user_id = $1
        AND p.status = 'pending'
        AND p.created_at > now() - ($2 || ' hours')::interval
      ORDER BY p.created_at DESC
      LIMIT 5`,
    [userId, String(RECONCILE_WINDOW_HOURS)]
  );
  for (const row of result.rows) {
    try {
      await reconcile(row.external_reference);
    } catch (error) {
      console.error("[pay] rapprochement impossible", row.external_reference, error.message);
    }
  }
}

async function createCheckout(req, res, helpers) {
  const { sendJson, sendError, readJson, makeReference } = helpers;
  const body = await readJson(req);
  const session = await getSession(req);

  const pass = String(body.pass || "").trim();
  const quantite = Math.min(6, Math.max(1, Math.floor(Number(body.quantite)) || 1));
  const email = normalizeEmail(session ? session.user.email : body.email);
  const prenom = String((session ? session.user.prenom : body.prenom) || "").trim().slice(0, 80);
  const nom = String((session ? session.user.nom : body.nom) || "").trim().slice(0, 80);

  const fields = {};
  if (!Object.prototype.hasOwnProperty.call(CATALOG, pass)) {
    fields.pass = "Choisis un pass valide.";
  }
  if (!isValidEmail(email)) {
    fields.email = "Saisis une adresse e-mail valide.";
  }
  if (prenom.length < 2) {
    fields.prenom = "Indique ton prénom.";
  }
  if (nom.length < 2) {
    fields.nom = "Indique ton nom.";
  }
  if (Object.keys(fields).length) {
    sendError(res, 422, "Impossible de lancer le paiement.", fields);
    return;
  }

  const unitPrice = CATALOG[pass];
  const amount = unitPrice * quantite;

  let userId = session ? session.user.id : null;
  if (!userId) {
    const found = await query("SELECT id FROM users WHERE email = $1 LIMIT 1", [email]);
    userId = found.rows[0] ? found.rows[0].id : null;
  }

  // 1) Billet en attente de paiement.
  let ticket = null;
  for (let attempt = 0; attempt < 5 && !ticket; attempt += 1) {
    try {
      const inserted = await query(
        `INSERT INTO tickets
           (id, reference, type, price, quantite, status, status_label, user_id, email, prenom, nom)
         VALUES ($1, $2, $3, $4, $5, 'attente_paiement', 'En attente de paiement', $6, $7, $8, $9)
         RETURNING *`,
        [crypto.randomUUID(), makeReference(), pass, formatPrice(unitPrice), quantite, userId, email, prenom, nom]
      );
      ticket = inserted.rows[0];
    } catch (error) {
      if (error.code === "23505" && String(error.constraint || "").includes("reference")) {
        continue;
      }
      throw error;
    }
  }
  if (!ticket) {
    throw new Error("Impossible de générer une référence de billet unique.");
  }

  // 2) Paiement associé.
  const paymentId = crypto.randomUUID();
  await query(
    `INSERT INTO payments (id, ticket_id, external_reference, amount, currency)
     VALUES ($1, $2, $3, $4, $5)`,
    [paymentId, ticket.id, ticket.reference, amount, CURRENCY]
  );

  // 3) Session SebPay.
  const origin = baseUrl(req);
  try {
    const checkout = await sebpay.createCheckoutSession({
      amount,
      currency: CURRENCY,
      externalReference: ticket.reference,
      redirectUrl: `${origin}/mon-compte?ref=${encodeURIComponent(ticket.reference)}`,
      callbackUrl: `${origin}/api/pay/webhook`,
      metadata: { reference: ticket.reference },
    });
    if (checkout.sessionId) {
      await query("UPDATE payments SET checkout_session_id = $1 WHERE id = $2", [
        String(checkout.sessionId),
        paymentId,
      ]);
    }
    sendJson(res, 201, { reference: ticket.reference, checkoutUrl: checkout.checkoutUrl });
  } catch (error) {
    await markRejected(paymentId).catch(() => {});
    throw error;
  }
}

// Le webhook n'est qu'un signal : on ne lit pas son contenu comme une preuve,
// on relit la session chez SebPay avec nos clés secrètes.
async function webhook(req, res, helpers) {
  const { sendJson, readJson } = helpers;
  const body = await readJson(req);

  let reference =
    (body.metadata && body.metadata.reference) || body.external_reference || null;

  if (!reference && body.checkout_session_id) {
    const found = await query(
      "SELECT external_reference FROM payments WHERE checkout_session_id = $1 LIMIT 1",
      [String(body.checkout_session_id)]
    );
    reference = found.rows[0] ? found.rows[0].external_reference : null;
  }

  if (reference && /^MFB-[A-Z0-9]{7}$/.test(String(reference))) {
    await reconcile(String(reference));
  }
  sendJson(res, 200, { ok: true });
}

async function status(req, res, url, helpers) {
  const { sendJson, sendError } = helpers;
  const reference = String(url.searchParams.get("ref") || "");
  if (!/^MFB-[A-Z0-9]{7}$/.test(reference)) {
    sendError(res, 400, "Référence invalide.");
    return;
  }
  const state = await reconcile(reference);
  if (!state) {
    sendError(res, 404, "Paiement introuvable.");
    return;
  }
  sendJson(res, 200, { status: state });
}

// Retourne true si la requête a été prise en charge.
async function handle(req, res, url, helpers) {
  const pathname = url.pathname;
  if (pathname === "/api/pay/checkout" && req.method === "POST") {
    await createCheckout(req, res, helpers);
    return true;
  }
  if (pathname === "/api/pay/webhook" && req.method === "POST") {
    await webhook(req, res, helpers);
    return true;
  }
  if (pathname === "/api/pay/status" && req.method === "GET") {
    await status(req, res, url, helpers);
    return true;
  }
  return false;
}

module.exports = { handle, reconcileUser, CATALOG };
