const crypto = require("node:crypto");
const { query, getClient } = require("./db");
const { normalizeEmail, isValidEmail, getSession } = require("./auth");
const sebpay = require("./sebpay");
const stripe = require("./stripe");
const pricing = require("./pricing");
const resellers = require("./resellers");
const { TIERS, findTier, formatPrice } = require("./catalog");
const { renderTicketSvg, svgToPng } = require("./ticket-art");
const web3 = require("./web3");
const { ticketPdf } = require("./ticket-pdf");
const { sendMail, assertMailConfigured } = require("./mailer");
const { ticketMail } = require("./mail-templates");

const CURRENCY = "XOF";
const RECONCILE_WINDOW_HOURS = 24;
// Une réservation non payée garde sa place 30 minutes (pour les pass à quantité limitée).
const HOLD_MINUTES = 30;

// Visuel du billet (SVG + PNG) à partir d'une ligne de la table tickets.
function ticketArtwork(ticket) {
  const tier = findTier(ticket.type);
  const svg = renderTicketSvg({
    tier: tier ? tier.id : "standard",
    holder: `${ticket.prenom || ""} ${ticket.nom || ""}`.trim() || undefined,
    reference: ticket.reference,
    qrText: `${ticket.reference}-${({standard:'STD',premium:'PRM',vip:'VIP',salon:'SLN'})[tier ? tier.id : 'standard']}`,
    total: tier && tier.cap ? tier.cap : undefined,
  });
  return { svg, png: svgToPng(svg, 1200) };
}

async function totalLabel(ticket, tier) {
  const found = await query("SELECT amount, currency FROM sebpay_payments WHERE ticket_id = $1 LIMIT 1", [ticket.id]).catch(() => ({ rows: [] }));
  const row = found.rows[0];
  if (row && row.currency !== "XOF") return pricing.money(row.amount / 100, row.currency);
  return formatPrice(tier.price * ticket.quantite);
}

async function notifyPaid(ticket) {
  try {
    assertMailConfigured();
    const { png } = ticketArtwork(ticket);
    const tier = findTier(ticket.type);
    const mail = ticketMail({
      prenom: ticket.prenom,
      tierName: ticket.type,
      reference: ticket.reference,
      quantite: ticket.quantite,
      lang: ticket.lang,
      hasImage: Boolean(png),
      offered: String(ticket.price || "").startsWith("0"),
      receipt: String(ticket.price || "").startsWith("0")
        ? { unit: "Offert", total: "Offert", date: new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Porto-Novo" }) }
        : tier
        ? {
            unit: ticket.price,
            total: await totalLabel(ticket, tier),
            date: new Date().toLocaleString(ticket.lang === "en" ? "en-GB" : "fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Porto-Novo" }),
          }
        : null,
    });
    const result = await sendMail({
      to: ticket.email,
      ...mail,
      attachments: png
        ? [
            { filename: `billet-${ticket.reference}.png`, content: png, contentId: "ticket" },
            { filename: `billet-${ticket.reference}.pdf`, content: await ticketPdf(png, { reference: ticket.reference, type: ticket.type, holder: `${ticket.prenom || ""} ${ticket.nom || ""}`.trim(), qrText: `${ticket.reference}-${({standard:'STD',premium:'PRM',vip:'VIP',salon:'SLN'})[tier ? tier.id : 'standard']}` }) },
          ]
        : [],
    });
    if (result.skipped) throw new Error("Le fournisseur d'e-mail n'a pas envoyé le message.");
    await query("UPDATE tickets SET email_sent = true WHERE id = $1", [ticket.id]);
    return true;
  } catch (error) {
    // Le paiement est déjà enregistré : un échec d'e-mail ne doit pas le remettre en cause.
    console.error("[pay] e-mail de confirmation non envoyé", ticket.reference, error.message);
    return false;
  }
}

async function resendPendingTicketEmails() {
  const rows = (await query(
    "SELECT * FROM tickets WHERE status = 'paye' AND email_sent = false ORDER BY date"
  )).rows;
  let sent = 0;
  for (const ticket of rows) {
    if (await notifyPaid(ticket)) sent += 1;
  }
  return { sent, pending: rows.length - sent };
}

// Crée le billet en attente. Pour un pass à quantité limitée, le stock est vérifié sous verrou.
async function insertPendingTicket(tier, quantite, values) {
  const client = await getClient();
  try {
    await client.query("BEGIN");
    if (tier.cap) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`stock:${tier.id}`]);
      const sold = await client.query(
        `SELECT COALESCE(SUM(quantite), 0)::int AS n FROM tickets
          WHERE type = $1
            AND (status = 'paye'
                 OR (status = 'attente_paiement' AND date > now() - ($2 || ' minutes')::interval))`,
        [tier.name, String(HOLD_MINUTES)]
      );
      if (sold.rows[0].n + quantite > tier.cap) {
        await client.query("ROLLBACK");
        throw Object.assign(
          new Error(`Il ne reste plus assez de places pour le ${tier.name}.`),
          { status: 409 }
        );
      }
    }
    const inserted = await client.query(
      `INSERT INTO tickets
         (id, reference, type, price, quantite, status, status_label, user_id, email, prenom, nom, lang)
       VALUES ($1, $2, $3, $4, $5, 'attente_paiement', 'En attente de paiement', $6, $7, $8, $9, $10)
       RETURNING *`,
      values
    );
    await client.query("COMMIT");
    return inserted.rows[0];
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function baseUrl(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
  const host =
    req.headers["x-forwarded-host"] || req.headers.host || `localhost:${process.env.PORT || 3000}`;
  return (process.env.PUBLIC_URL || `${proto}://${host}`).replace(/\/+$/, "");
}

// Marque un paiement comme payé, une seule fois, de façon atomique.
async function markPaid(paymentId) {
  const updated = await query(
    `WITH p AS (
       UPDATE sebpay_payments SET status = 'paid', paid_at = now()
        WHERE id = $1 AND status = 'pending'
        RETURNING ticket_id
     )
     UPDATE tickets SET status = 'paye', status_label = 'Payé'
      WHERE id IN (SELECT ticket_id FROM p)
      RETURNING *`,
    [paymentId]
  );
  // Une seule fois par paiement : e-mail de confirmation avec le billet.
  if (updated.rows[0]) {
    await resellers.recordCommission(updated.rows[0].id).catch((e) => console.error("[commission]", e.message));
    await notifyPaid(updated.rows[0]);
    // NFT du billet (sans effet si le Web3 n'est pas configuré ; relancé plus tard en cas d'échec).
    await web3.mintForTicket(updated.rows[0]);
  }
}

async function markRejected(paymentId) {
  await query(
    `WITH p AS (
       UPDATE sebpay_payments SET status = 'rejected'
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
  const result = await query("SELECT * FROM sebpay_payments WHERE external_reference = $1 LIMIT 1", [
    reference,
  ]);
  const payment = result.rows[0];
  if (!payment) {
    return null;
  }
  if (payment.status !== "pending") {
    return payment.status;
  }

  if (payment.provider === "stripe") {
    const s = await stripe.retrieveSession(payment.checkout_session_id);
    if (s.client_reference_id !== reference) return "pending";
    if (s.payment_status === "paid") {
      if (Number(s.amount_total) !== payment.amount || String(s.currency).toUpperCase() !== payment.currency) {
        console.error("[pay] montant/devise Stripe incohérent", reference);
        return "pending";
      }
      await markPaid(payment.id);
      return "paid";
    }
    if (s.status === "expired") {
      await markRejected(payment.id);
      return "rejected";
    }
    return "pending";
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
       FROM sebpay_payments p JOIN tickets t ON t.id = p.ticket_id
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

  const tier = findTier(body.pass);
  const quantite = Math.min(6, Math.max(1, Math.floor(Number(body.quantite)) || 1));
  const email = normalizeEmail(session ? session.user.email : body.email);
  const prenom = String((session ? session.user.prenom : body.prenom) || "").trim().slice(0, 80);
  const nom = String((session ? session.user.nom : body.nom) || "").trim().slice(0, 80);

  const fields = {};
  if (!tier) {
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

  const lang = body.lang === "en" ? "en" : "fr";
  const market = pricing.marketOf(req, lang, body.cc);
  const quoted = market.international ? await pricing.quote(tier, market.country) : pricing.fcfa(tier);
  const amount = quoted.minor * quantite;

  let userId = session ? session.user.id : null;
  if (!userId) {
    const found = await query("SELECT id FROM users WHERE email = $1 LIMIT 1", [email]);
    userId = found.rows[0] ? found.rows[0].id : null;
  }

  // 1) Billet en attente de paiement (avec contrôle du stock pour les pass limités).
  let ticket = null;
  for (let attempt = 0; attempt < 5 && !ticket; attempt += 1) {
    try {
      ticket = await insertPendingTicket(tier, quantite, [
        crypto.randomUUID(),
        makeReference(),
        tier.name,
        quoted.label,
        quantite,
        userId,
        email,
        prenom,
        nom,
        lang,
      ]);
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
  await resellers.attach(ticket.id, body.reseller).catch((e) => console.error("[reseller]", e.message));

  // 2) Paiement associé.
  const paymentId = crypto.randomUUID();
  await query(
    `INSERT INTO sebpay_payments (id, ticket_id, external_reference, amount, currency, provider)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [paymentId, ticket.id, ticket.reference, amount, market.international ? quoted.currency : CURRENCY, market.international ? "stripe" : "sebpay"]
  );

  // 3) Session SebPay.
  const origin = baseUrl(req);
  if (market.international) {
    try {
      const s = await stripe.createSession({
        reference: ticket.reference,
        email,
        name: `Mad For Bounce — ${tier.name} × ${quantite}`,
        minor: quoted.minor * quantite,
        currency: quoted.currency,
        successUrl: `${origin}/${lang}/tickets?paid=${encodeURIComponent(ticket.reference)}`,
        cancelUrl: `${origin}/${lang}/tickets`,
      });
      await query("UPDATE sebpay_payments SET checkout_session_id = $1 WHERE id = $2", [s.id, paymentId]);
      sendJson(res, 201, { reference: ticket.reference, checkoutUrl: s.url });
    } catch (error) {
      await markRejected(paymentId).catch(() => {});
      throw error;
    }
    return;
  }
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
      await query("UPDATE sebpay_payments SET checkout_session_id = $1 WHERE id = $2", [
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
      "SELECT external_reference FROM sebpay_payments WHERE checkout_session_id = $1 LIMIT 1",
      [String(body.checkout_session_id)]
    );
    reference = found.rows[0] ? found.rows[0].external_reference : null;
  }

  if (reference && /^(MDF-[A-Z0-9]{5}|MFB-[A-Z0-9]{7})$/.test(String(reference))) {
    await reconcile(String(reference));
  }
  sendJson(res, 200, { ok: true });
}

async function status(req, res, url, helpers) {
  const { sendJson, sendError } = helpers;
  const reference = String(url.searchParams.get("ref") || "");
  if (!/^(MDF-[A-Z0-9]{5}|MFB-[A-Z0-9]{7})$/.test(reference)) {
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
  if (pathname === "/api/pay/stripe-webhook" && req.method === "POST") {
    // Simple signal : l'état réel est relu chez Stripe avec notre clé secrète.
    const body = await helpers.readJson(req);
    const ref = body && body.data && body.data.object && (body.data.object.client_reference_id || (body.data.object.metadata || {}).reference);
    if (ref && /^MDF-[A-Z0-9]{5}$/.test(String(ref))) await reconcile(String(ref)).catch((e) => console.error("[pay]", e.message));
    helpers.sendJson(res, 200, { ok: true });
    return true;
  }
  if (pathname === "/api/pricing" && req.method === "GET") {
    const lang = url.searchParams.get("lang") === "en" ? "en" : "fr";
    const market = pricing.marketOf(req, lang, url.searchParams.get("cc"));
    const prices = market.international
      ? await pricing.catalog(market.country)
      : Object.fromEntries(Object.values(TIERS).map((t) => [t.id, pricing.fcfa(t)]));
    helpers.sendJson(res, 200, { country: market.country, international: market.international, prices });
    return true;
  }
  if (pathname === "/api/pay/status" && req.method === "GET") {
    await status(req, res, url, helpers);
    return true;
  }
  return false;
}

module.exports = { handle, reconcileUser, ticketArtwork, notifyPaid, resendPendingTicketEmails, TIERS };
