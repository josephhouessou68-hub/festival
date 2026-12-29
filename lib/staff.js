// Accès équipe : demandes, validation par l'organisation, codes personnels (stockés hachés), révocation.
const crypto = require("node:crypto");
const { query } = require("./db");
const { sendMail } = require("./mailer");
const { staffRequestMail, staffCodeMail, staffRefusedMail } = require("./mail-templates");

const FONCTIONS = ["Contrôle d'accès", "Sécurité", "Accueil", "Directeur des opérations (COO)", "Community manager", "Finance et administration", "Médical et secours", "Billetterie", "Bénévoles et staff", "Restauration et bars", "Régisseur général", "Live stream", "Relations presse", "Marketing", "Autre"];
const SEXES = ["Femme", "Homme", "Autre", "Ne souhaite pas préciser"];
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sans caractères ambigus (0/O, 1/I/L)

const adminEmail = () => process.env.ADMIN_EMAIL || "contact@madforbounce.xyz";
const pepper = () => process.env.SCAN_TOKEN || "";

const hashCode = (code) => crypto.createHmac("sha256", pepper()).update(String(code).trim().toUpperCase()).digest("hex");
const hashIp = (ip) => crypto.createHmac("sha256", pepper()).update(String(ip || "")).digest("hex").slice(0, 24);

function newCode() {
  let raw = "";
  for (let i = 0; i < 16; i += 1) raw += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  return raw.match(/.{4}/g).join("-"); // XXXX-XXXX-XXXX-XXXX (80 bits)
}

const clean = (value, max) => String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);

function bad(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

async function submitRequest(body, ip) {
  if (clean(body.hp_zz, 50)) return { ok: true }; // champ piège : on feint le succès
  const prenom = clean(body.prenom, 60);
  const nom = clean(body.nom, 60);
  const email = clean(body.email, 120).toLowerCase();
  const telephone = clean(body.telephone, 30);
  const age = Number.parseInt(body.age, 10);
  const sexe = SEXES.includes(body.sexe) ? body.sexe : null;
  const fonction = FONCTIONS.includes(body.fonction) ? body.fonction : null;
  const message = clean(body.message, 500);

  if (!prenom || !nom) throw bad("Indique ton nom et ton prénom.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw bad("Adresse e-mail invalide.");
  if (!Number.isInteger(age) || age < 18 || age > 99) throw bad("L'accès équipe est réservé aux personnes majeures (18 ans minimum).");
  if (telephone && !/^[+0-9 ().-]{6,30}$/.test(telephone)) throw bad("Numéro de téléphone invalide.");

  const ipHash = hashIp(ip);
  const recent = await query(
    `SELECT
       count(*) FILTER (WHERE lower(email) = $1 AND created_at > now() - interval '24 hours')::int AS par_email,
       count(*) FILTER (WHERE ip_hash = $2 AND created_at > now() - interval '1 hour')::int AS par_ip
     FROM staff_requests`,
    [email, ipHash]
  );
  if (recent.rows[0].par_email >= 3 || recent.rows[0].par_ip >= 8) {
    throw bad("Trop de demandes. Réessaie plus tard.", 429);
  }

  const id = crypto.randomUUID();
  await query(
    `INSERT INTO staff_requests (id, prenom, nom, email, telephone, age, sexe, fonction, message, ip_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [id, prenom, nom, email, telephone || null, age, sexe, fonction, message || null, ipHash]
  );
  let emailSent = true;
  try {
    await sendMail({
      to: adminEmail(),
      ...staffRequestMail({ prenom, nom, email, telephone, age, sexe, fonction, message }),
    });
    await query("UPDATE staff_requests SET notification_sent = true WHERE id = $1", [id]);
  } catch (error) {
    emailSent = false;
    console.error("[staff] e-mail à l'organisation non envoyé :", error.message);
  }
  return { ok: true, emailSent };
}

// Identifie un code : code maître (SCAN_TOKEN) ou code personnel actif. Renvoie null si invalide.
async function authenticate(token) {
  const given = String(token || "").trim();
  const master = process.env.SCAN_TOKEN || "";
  if (master.length >= 16 && given.length === master.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(master))) {
    return { role: "admin", id: "admin", name: "Organisation" };
  }
  if (master.length < 16 || !/^[A-Z0-9-]{10,40}$/i.test(given)) return null;
  const found = await query(
    "UPDATE staff_access SET last_used_at = now() WHERE code_hash = $1 AND active = true RETURNING id, prenom, nom",
    [hashCode(given)]
  );
  const row = found.rows[0];
  return row ? { role: "staff", id: row.id, name: `${row.prenom} ${row.nom}` } : null;
}

async function overview() {
  const [pending, team] = await Promise.all([
    query(
      `SELECT id, prenom, nom, email, telephone, age, sexe, fonction, message, created_at
       FROM staff_requests WHERE status = 'pending' ORDER BY created_at`
    ),
    query(
      `SELECT id, prenom, nom, email, fonction, active, email_sent, created_at, last_used_at
       FROM staff_access ORDER BY active DESC, created_at DESC`
    ),
  ]);
  return { requests: pending.rows, team: team.rows };
}

async function approve(requestId) {
  const found = await query("SELECT * FROM staff_requests WHERE id = $1 AND status = 'pending'", [requestId]);
  const request = found.rows[0];
  if (!request) throw bad("Demande introuvable ou déjà traitée.", 404);
  const code = newCode();
  const accessId = crypto.randomUUID();
  await query(
    `INSERT INTO staff_access (id, request_id, prenom, nom, email, fonction, code_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [accessId, request.id, request.prenom, request.nom, request.email, request.fonction, hashCode(code)]
  );
  await query("UPDATE staff_requests SET status = 'approved', decided_at = now() WHERE id = $1", [request.id]);
  let emailSent = true;
  try {
    await sendMail({ to: request.email, ...staffCodeMail({ prenom: request.prenom, code }) });
    await query("UPDATE staff_access SET email_sent = true WHERE id = $1", [accessId]);
    await query("UPDATE staff_requests SET decision_email_sent = true WHERE id = $1", [request.id]);
  } catch (error) {
    emailSent = false;
    console.error("[staff] e-mail du code non envoyé :", error.message);
  }
  // Si l'e-mail échoue, le code est montré une seule fois à l'organisation pour le transmettre à la main.
  return emailSent ? { ok: true, emailSent } : { ok: true, emailSent, code };
}

async function resendCode(staffId) {
  const found = await query("SELECT * FROM staff_access WHERE id = $1 AND active = true", [staffId]);
  const member = found.rows[0];
  if (!member) throw bad("Accès équipe introuvable ou révoqué.", 404);

  const code = newCode();
  await query("UPDATE staff_access SET code_hash = $2, email_sent = false WHERE id = $1", [
    member.id,
    hashCode(code),
  ]);
  try {
    await sendMail({ to: member.email, ...staffCodeMail({ prenom: member.prenom, code }) });
    await query("UPDATE staff_access SET email_sent = true WHERE id = $1", [member.id]);
    if (member.request_id) {
      await query("UPDATE staff_requests SET decision_email_sent = true WHERE id = $1", [member.request_id]);
    }
    return { ok: true, emailSent: true };
  } catch (error) {
    console.error("[staff] renvoi du code non envoyé :", error.message);
    return { ok: true, emailSent: false, code };
  }
}

async function refuse(requestId) {
  const done = await query(
    "UPDATE staff_requests SET status = 'refused', decided_at = now(), decision_email_sent = false WHERE id = $1 AND status = 'pending' RETURNING id, prenom, email",
    [requestId]
  );
  if (!done.rows[0]) throw bad("Demande introuvable ou déjà traitée.", 404);
  let emailSent = true;
  try {
    await sendMail({ to: done.rows[0].email, ...staffRefusedMail({ prenom: done.rows[0].prenom }) });
    await query("UPDATE staff_requests SET decision_email_sent = true WHERE id = $1", [done.rows[0].id]);
  } catch (error) {
    emailSent = false;
    console.error("[staff] e-mail de refus non envoyé :", error.message);
  }
  return { ok: true, emailSent };
}

async function revoke(staffId) {
  const done = await query("UPDATE staff_access SET active = false WHERE id = $1 RETURNING id", [staffId]);
  if (!done.rows[0]) throw bad("Accès introuvable.", 404);
  return { ok: true };
}

module.exports = { submitRequest, authenticate, overview, approve, resendCode, refuse, revoke, hashCode, newCode, FONCTIONS, SEXES };
