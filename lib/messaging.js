const crypto = require("node:crypto");
const { query } = require("./db");
const { hmac, normalizeEmail, isValidEmail } = require("./auth");
const { sendMail, assertMailConfigured } = require("./mailer");
const staff = require("./staff");
const resellers = require("./resellers");
const {
  newsletterWelcomeMail,
  contactAdminMail,
  contactConfirmationMail,
  staffRequestMail,
  staffRefusedMail,
  resellerRequestMail,
  resellerRefusedMail,
} = require("./mail-templates");

const adminEmail = () => process.env.ADMIN_EMAIL || "contact@madforbounce.xyz";
const clean = (value, max) => String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const ipHash = (ip, kind) => hmac(`${kind}:${ip}`).slice(0, 24);

async function submitNewsletter(body, ip) {
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) throw bad("Saisis une adresse e-mail valide.");
  const hash = ipHash(ip, "newsletter");
  const rate = await query(
    "SELECT count(*)::int AS n FROM newsletter_subscribers WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'",
    [hash]
  );
  if (rate.rows[0].n >= 10) throw bad("Trop d'inscriptions depuis ce réseau. Réessaie plus tard.", 429);

  await query(
    "INSERT INTO newsletter_subscribers (email, ip_hash, lang) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING",
    [email, hash, body.lang === "en" ? "en" : "fr"]
  );
  const subscriber = (await query("SELECT welcome_sent, lang FROM newsletter_subscribers WHERE email = $1", [email])).rows[0];
  if (subscriber.welcome_sent) return { ok: true, alreadySubscribed: true, emailSent: true };

  try {
    await sendMail({ to: email, ...newsletterWelcomeMail({ lang: subscriber.lang }) });
    await query("UPDATE newsletter_subscribers SET welcome_sent = true WHERE email = $1", [email]);
    return { ok: true, alreadySubscribed: false, emailSent: true };
  } catch (error) {
    console.error("[newsletter] e-mail de bienvenue non envoyé :", error.message);
    return { ok: true, alreadySubscribed: false, emailSent: false };
  }
}

async function sendContactEmails(contact, states = {}) {
  const [notificationSent, confirmationSent] = await Promise.all([
    (async () => {
      if (states.notification_sent) return true;
      try {
        await sendMail({ to: adminEmail(), replyTo: contact.email, ...contactAdminMail(contact) });
        await query("UPDATE contact_messages SET notification_sent = true WHERE id = $1", [contact.id]);
        return true;
      } catch (error) {
        console.error("[contact] notification à l'équipe non envoyée :", error.message);
        return false;
      }
    })(),
    (async () => {
      if (states.confirmation_sent) return true;
      try {
        await sendMail({
          to: contact.email,
          ...contactConfirmationMail({ nom: contact.nom, sujet: contact.sujet, lang: contact.lang }),
        });
        await query("UPDATE contact_messages SET confirmation_sent = true WHERE id = $1", [contact.id]);
        return true;
      } catch (error) {
        console.error("[contact] accusé de réception non envoyé :", error.message);
        return false;
      }
    })(),
  ]);
  return { notificationSent, confirmationSent };
}

async function submitContact(body, ip) {
  const nom = clean(body.nom, 100);
  const email = normalizeEmail(body.email);
  const sujet = clean(body.sujet, 100).replace(/[\r\n]/g, " ");
  const message = String(body.message || "").trim().slice(0, 3000);
  const lang = body.lang === "en" ? "en" : "fr";
  if (nom.length < 2) throw bad("Indique ton nom (2 caractères minimum).");
  if (!isValidEmail(email)) throw bad("Saisis une adresse e-mail valide.");
  if (sujet.length < 2) throw bad("Choisis un sujet.");
  if (message.length < 5) throw bad("Le message doit contenir au moins 5 caractères.");
  if (body.consentement !== true) throw bad("Accepte l'utilisation de tes données pour traiter ta demande.");

  const hash = ipHash(ip, "contact");
  const rate = await query(
    "SELECT count(*)::int AS n FROM contact_messages WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'",
    [hash]
  );
  if (rate.rows[0].n >= 5) throw bad("Trop de messages depuis ce réseau. Réessaie plus tard.", 429);

  const id = crypto.randomUUID();
  await query(
    `INSERT INTO contact_messages (id, nom, email, sujet, message, lang, ip_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, nom, email, sujet, message, lang, hash]
  );
  const status = await sendContactEmails({ id, nom, email, sujet, message, lang });
  return { ok: true, ...status };
}

async function resendPendingEmails() {
  assertMailConfigured();
  let sent = 0;
  let pending = 0;

  const staffRequests = (await query(
    "SELECT id, prenom, nom, email, telephone, age, sexe, fonction, message FROM staff_requests WHERE status = 'pending' AND notification_sent = false ORDER BY created_at"
  )).rows;
  for (const request of staffRequests) {
    try {
      await sendMail({ to: adminEmail(), ...staffRequestMail(request) });
      await query("UPDATE staff_requests SET notification_sent = true WHERE id = $1", [request.id]);
      sent += 1;
    } catch (error) {
      console.error("[staff] renvoi de notification impossible :", error.message);
      pending += 1;
    }
  }

  const resellerRequests = (await query(
    "SELECT id, nom, contact, email, telephone, pays, ville, activite, message FROM resellers WHERE status = 'pending' AND request_email_sent = false ORDER BY created_at"
  )).rows;
  for (const request of resellerRequests) {
    try {
      await sendMail({ to: adminEmail(), ...resellerRequestMail(request) });
      await query("UPDATE resellers SET request_email_sent = true WHERE id = $1", [request.id]);
      sent += 1;
    } catch (error) {
      console.error("[reseller] renvoi de notification impossible :", error.message);
      pending += 1;
    }
  }

  const staffRefusals = (await query(
    "SELECT id, prenom, email FROM staff_requests WHERE status = 'refused' AND decision_email_sent = false ORDER BY decided_at"
  )).rows;
  for (const request of staffRefusals) {
    try {
      await sendMail({ to: request.email, ...staffRefusedMail({ prenom: request.prenom }) });
      await query("UPDATE staff_requests SET decision_email_sent = true WHERE id = $1", [request.id]);
      sent += 1;
    } catch (error) {
      console.error("[staff] renvoi de décision impossible :", error.message);
      pending += 1;
    }
  }

  const resellerRefusals = (await query(
    "SELECT id, nom, contact, email FROM resellers WHERE status = 'refused' AND decision_email_sent = false ORDER BY decided_at"
  )).rows;
  for (const request of resellerRefusals) {
    try {
      await sendMail({ to: request.email, ...resellerRefusedMail(request) });
      await query("UPDATE resellers SET decision_email_sent = true WHERE id = $1", [request.id]);
      sent += 1;
    } catch (error) {
      console.error("[reseller] renvoi de décision impossible :", error.message);
      pending += 1;
    }
  }

  const staffCodes = (await query(
    "SELECT id FROM staff_access WHERE active = true AND email_sent = false ORDER BY created_at"
  )).rows;
  for (const row of staffCodes) {
    try {
      const result = await staff.resendCode(row.id);
      if (result.emailSent) sent += 1;
      else pending += 1;
    } catch (error) {
      console.error("[staff] renvoi du code impossible :", error.message);
      pending += 1;
    }
  }

  const resellerCodes = (await query(
    "SELECT id FROM resellers WHERE status = 'active' AND access_email_sent = false ORDER BY created_at"
  )).rows;
  for (const row of resellerCodes) {
    try {
      const result = await resellers.resetCode(row.id);
      if (result.emailSent) sent += 1;
      else pending += 1;
    } catch (error) {
      console.error("[reseller] renvoi du code impossible :", error.message);
      pending += 1;
    }
  }

  const subscribers = (await query(
    "SELECT email, lang FROM newsletter_subscribers WHERE welcome_sent = false ORDER BY created_at"
  )).rows;
  for (const subscriber of subscribers) {
    try {
      await sendMail({ to: subscriber.email, ...newsletterWelcomeMail({ lang: subscriber.lang }) });
      await query("UPDATE newsletter_subscribers SET welcome_sent = true WHERE email = $1", [subscriber.email]);
      sent += 1;
    } catch (error) {
      console.error("[newsletter] renvoi impossible :", error.message);
      pending += 1;
    }
  }

  const contacts = (await query(
    `SELECT id, nom, email, sujet, message, lang, notification_sent, confirmation_sent
       FROM contact_messages
      WHERE notification_sent = false OR confirmation_sent = false
      ORDER BY created_at`
  )).rows;
  for (const contact of contacts) {
    const status = await sendContactEmails(contact, contact);
    const notificationAttempted = !contact.notification_sent;
    const confirmationAttempted = !contact.confirmation_sent;
    sent += Number(notificationAttempted && status.notificationSent) + Number(confirmationAttempted && status.confirmationSent);
    pending += Number(notificationAttempted && !status.notificationSent) + Number(confirmationAttempted && !status.confirmationSent);
  }
  return { sent, pending };
}

module.exports = { submitNewsletter, submitContact, resendPendingEmails };
