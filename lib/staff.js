// Accès staff : demandes, validation par l'organisation, codes personnels (stockés hachés), révocation.
const crypto = require("node:crypto");
const { query } = require("./db");
const { sendMail } = require("./mailer");
const { staffRequestMail, staffCodeMail, staffRefusedMail } = require("./mail-templates");

const FONCTIONS = ["Contrôle d'accès", "Sécurité", "Accueil", "Autre"];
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
  if (clean(body.website, 50)) return { ok: true }; // champ piège : on feint le succès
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
  if (!Number.isInteger(age) || age < 18 || age > 99) throw bad("L'accès staff est réservé aux personnes majeures (18 ans minimum).");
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
  // L'organisation est prévenue ; un échec d'e-mail ne perd pas la demande (visible dans l'admin).
  await sendMail({
    to: adminEmail(),
    ...staffRequestMail({ prenom, nom, email, telephone, age, sexe, fonction, message }),
  }).catch((error) => console.error("[staff] e-mail à l'organisation non envoyé :", error.message));
  return { ok: true };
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
      `SELECT id, prenom, nom, email, fonction, active, created_at, last_used_at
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
  await query(
    `INSERT INTO staff_access (id, request_id, prenom, nom, email, fonction, code_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [crypto.randomUUID(), request.id, request.prenom, request.nom, request.email, request.fonction, hashCode(code)]
  );
  await query("UPDATE staff_requests SET status = 'approved', decided_at = now() WHERE id = $1", [request.id]);
  let emailSent = true;
  try {
    await sendMail({ to: request.email, ...staffCodeMail({ prenom: request.prenom, code }) });
  } catch (error) {
    emailSent = false;
    console.error("[staff] e-mail du code non envoyé :", error.message);
  }
  // Si l'e-mail échoue, le code est montré une seule fois à l'organisation pour le transmettre à la main.
  return emailSent ? { ok: true, emailSent } : { ok: true, emailSent, code };
}

async function refuse(requestId) {
  const done = await query(
    "UPDATE staff_requests SET status = 'refused', decided_at = now() WHERE id = $1 AND status = 'pending' RETURNING prenom, email",
    [requestId]
  );
  if (!done.rows[0]) throw bad("Demande introuvable ou déjà traitée.", 404);
  await sendMail({ to: done.rows[0].email, ...staffRefusedMail({ prenom: done.rows[0].prenom }) }).catch(() => {});
  return { ok: true };
}

async function revoke(staffId) {
  const done = await query("UPDATE staff_access SET active = false WHERE id = $1 RETURNING id", [staffId]);
  if (!done.rows[0]) throw bad("Accès introuvable.", 404);
  return { ok: true };
}

module.exports = { submitRequest, authenticate, overview, approve, refuse, revoke, hashCode, newCode, FONCTIONS, SEXES };
