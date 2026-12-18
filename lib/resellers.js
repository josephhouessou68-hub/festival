// Revendeurs agréés : demande publique, validation par l'organisation, code de vente (lien ?r=) et commission.
const crypto = require("node:crypto");
const { query } = require("./db");
const { sendMail } = require("./mailer");
const staff = require("./staff");
const { resellerRequestMail, resellerApprovedMail, resellerRefusedMail } = require("./mail-templates");

const ACTIVITES = ["Boutique / point de vente", "Agent / promoteur", "Association", "Agence / entreprise", "Autre"];
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const DEFAULT_PCT = 5;

const adminEmail = () => process.env.ADMIN_EMAIL || "contact@madforbounce.xyz";
const baseUrl = () => String(process.env.PUBLIC_URL || "https://madforbounce.xyz").replace(/\/$/, "");
const clean = (value, max) => String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const links = (code) => ({ fr: `${baseUrl()}/fr/tickets?r=${code}`, en: `${baseUrl()}/en/tickets?r=${code}` });

function publicCode() {
  let raw = "";
  for (let i = 0; i < 5; i += 1) raw += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  return `REV-${raw}`;
}

async function submitRequest(body, ip) {
  if (clean(body.hp_zz, 50)) return { ok: true }; // champ piège
  const nom = clean(body.nom, 100);
  const contact = clean(body.contact, 100);
  const email = clean(body.email, 120).toLowerCase();
  if (nom.length < 2 || contact.length < 2) throw bad("Indique le nom de ta structure et ton nom.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw bad("Adresse e-mail invalide.");
  if (!body.majeur) throw bad("Cette demande est réservée aux personnes majeures.");
  const activite = ACTIVITES.includes(body.activite) ? body.activite : "Autre";
  const ipHash = staff.hashCode(`ip:${ip}`).slice(0, 24);

  const rate = await query(
    `SELECT count(*) FILTER (WHERE lower(email) = $1 AND created_at > now() - interval '24 hours')::int AS par_email,
            count(*) FILTER (WHERE ip_hash = $2 AND created_at > now() - interval '1 hour')::int AS par_ip
       FROM resellers`,
    [email, ipHash]
  );
  if (rate.rows[0].par_email >= 3 || rate.rows[0].par_ip >= 8) throw bad("Trop de demandes. Réessaie plus tard.", 429);
  const exists = await query("SELECT 1 FROM resellers WHERE lower(email) = $1 AND status IN ('pending','active','suspended') LIMIT 1", [email]);
  if (exists.rows[0]) throw bad("Une demande ou un compte revendeur existe déjà avec cet e-mail.", 409);

  const row = {
    nom, contact, email,
    telephone: clean(body.telephone, 30), pays: clean(body.pays, 60), ville: clean(body.ville, 60),
    activite, message: clean(body.message, 600),
  };
  const id = crypto.randomUUID();
  await query(
    `INSERT INTO resellers (id, nom, contact, email, telephone, pays, ville, activite, message, commission_pct, ip_hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, row.nom, row.contact, row.email, row.telephone, row.pays, row.ville, row.activite, row.message, DEFAULT_PCT, ipHash]
  );
  let emailSent = true;
  try {
    await sendMail({ to: adminEmail(), ...resellerRequestMail(row) });
    await query("UPDATE resellers SET request_email_sent = true WHERE id = $1", [id]);
  } catch (error) {
    emailSent = false;
    console.error("reseller mail:", error.message); // la demande reste visible dans /reseller
  }
  return { ok: true, emailSent };
}

// Jeton maître = organisation ; code personnel d'un revendeur actif = revendeur.
async function authenticate(token) {
  const value = String(token || "").trim();
  if (!value) return null;
  const master = await staff.authenticate(value);
  if (master && master.role === "admin") return { role: "admin" };
  const found = await query("SELECT * FROM resellers WHERE access_hash = $1 AND status = 'active'", [staff.hashCode(value)]);
  return found.rows[0] ? { role: "reseller", reseller: found.rows[0] } : null;
}

async function totalsFor(ids) {
  const out = {};
  if (!ids.length) return out;
  const rows = (await query(
    `SELECT c.reseller_id, c.currency, c.status, count(*)::int AS ventes, sum(c.amount)::bigint AS montant, sum(t.quantite)::int AS billets
       FROM reseller_commissions c JOIN tickets t ON t.id = c.ticket_id
      WHERE c.reseller_id = ANY($1::uuid[]) GROUP BY 1,2,3`,
    [ids]
  )).rows;
  for (const r of rows) {
    const t = (out[r.reseller_id] ||= { ventes: 0, billets: 0, du: {}, paye: {} });
    t.ventes += r.ventes;
    t.billets += r.billets;
    (r.status === "paid" ? t.paye : t.du)[r.currency] = Number(r.montant);
  }
  return out;
}

const publicView = (r, totals) => ({
  id: r.id, nom: r.nom, contact: r.contact, email: r.email, telephone: r.telephone, pays: r.pays, ville: r.ville,
  activite: r.activite, message: r.message, status: r.status, commission_pct: Number(r.commission_pct), code: r.code,
  created_at: r.created_at, ...(totals || { ventes: 0, billets: 0, du: {}, paye: {} }),
});

async function overview() {
  const rows = (await query("SELECT * FROM resellers ORDER BY created_at DESC")).rows;
  const totals = await totalsFor(rows.filter((r) => r.status !== "pending" && r.status !== "refused").map((r) => r.id));
  return { resellers: rows.map((r) => publicView(r, totals[r.id])), activites: ACTIVITES };
}

async function mine(reseller) {
  const totals = (await totalsFor([reseller.id]))[reseller.id];
  const recent = (await query(
    `SELECT t.reference, t.type, t.quantite, c.amount, c.currency, c.status, c.created_at
       FROM reseller_commissions c JOIN tickets t ON t.id = c.ticket_id
      WHERE c.reseller_id = $1 ORDER BY c.created_at DESC LIMIT 25`,
    [reseller.id]
  )).rows.map((r) => ({ ...r, amount: Number(r.amount) }));
  return { ...publicView(reseller, totals), links: links(reseller.code), recent };
}

async function getRow(id) {
  const found = await query("SELECT * FROM resellers WHERE id = $1", [id]);
  if (!found.rows[0]) throw bad("Revendeur introuvable.", 404);
  return found.rows[0];
}

async function issueAccess(r) {
  const accessCode = staff.newCode();
  let code = r.code;
  for (let i = 0; !code && i < 8; i += 1) {
    const candidate = publicCode();
    const taken = await query("SELECT 1 FROM resellers WHERE code = $1", [candidate]);
    if (!taken.rows[0]) code = candidate;
  }
  if (!code) throw bad("Impossible de générer un code, réessaie.", 500);
  await query("UPDATE resellers SET status = 'active', code = $2, access_hash = $3, access_email_sent = false, decided_at = now() WHERE id = $1", [r.id, code, staff.hashCode(accessCode)]);
  const mail = resellerApprovedMail({ contact: r.contact, nom: r.nom, code, accessCode, pct: Number(r.commission_pct), links: links(code) });
  try {
    await sendMail({ to: r.email, ...mail });
    await query("UPDATE resellers SET access_email_sent = true WHERE id = $1", [r.id]);
    return { ok: true, emailSent: true };
  } catch (error) {
    console.error("reseller code mail:", error.message);
    return { ok: true, emailSent: false, accessCode }; // affiché une seule fois à l'organisation
  }
}

async function approve(id) {
  const r = await getRow(id);
  if (r.status !== "pending") throw bad("Cette demande a déjà été traitée.", 409);
  return issueAccess(r);
}

async function resetCode(id) {
  const r = await getRow(id);
  if (r.status !== "active") throw bad("Le revendeur doit être actif.", 409);
  return issueAccess(r);
}

async function refuse(id) {
  const r = await getRow(id);
  if (r.status !== "pending") throw bad("Cette demande a déjà été traitée.", 409);
  await query("UPDATE resellers SET status = 'refused', decision_email_sent = false, decided_at = now() WHERE id = $1", [id]);
  let emailSent = true;
  try {
    await sendMail({ to: r.email, ...resellerRefusedMail(r) });
    await query("UPDATE resellers SET decision_email_sent = true WHERE id = $1", [id]);
  } catch (error) {
    emailSent = false;
    console.error("reseller refus mail:", error.message);
  }
  return { ok: true, emailSent };
}

async function setStatus(id, status) {
  const r = await getRow(id);
  if (!["active", "suspended"].includes(r.status)) throw bad("Action impossible pour ce statut.", 409);
  await query("UPDATE resellers SET status = $2 WHERE id = $1", [id, status]);
  return { ok: true };
}

async function setPct(id, pct) {
  const value = Number(pct);
  if (!(value >= 0 && value <= 30)) throw bad("La commission doit être comprise entre 0 et 30 %.");
  await getRow(id);
  await query("UPDATE resellers SET commission_pct = $2 WHERE id = $1", [id, value]);
  return { ok: true };
}

// Marque toutes les commissions dues comme payées ; renvoie le total par devise.
async function payout(id) {
  await getRow(id);
  const rows = (await query("UPDATE reseller_commissions SET status = 'paid', paid_at = now() WHERE reseller_id = $1 AND status = 'due' RETURNING currency, amount", [id])).rows;
  const total = {};
  for (const r of rows) total[r.currency] = (total[r.currency] || 0) + Number(r.amount);
  return { ok: true, total };
}

// À l'achat : rattache le billet au revendeur actif dont le code est fourni (jamais bloquant).
async function attach(ticketId, code) {
  const value = String(code || "").trim().toUpperCase();
  if (!/^REV-[A-Z0-9]{5}$/.test(value)) return;
  const found = await query("SELECT id, commission_pct FROM resellers WHERE code = $1 AND status = 'active'", [value]);
  if (found.rows[0]) await query("UPDATE tickets SET reseller_id = $2, reseller_pct = $3 WHERE id = $1", [ticketId, found.rows[0].id, found.rows[0].commission_pct]);
}

// Au paiement confirmé : commission figée (une seule fois par billet).
async function recordCommission(ticketId) {
  await query(
    `INSERT INTO reseller_commissions (ticket_id, reseller_id, amount, currency, pct)
     SELECT t.id, t.reseller_id, floor(p.amount * t.reseller_pct / 100), p.currency, t.reseller_pct
       FROM tickets t JOIN sebpay_payments p ON p.ticket_id = t.id
      WHERE t.id = $1 AND t.reseller_id IS NOT NULL
     ON CONFLICT DO NOTHING`,
    [ticketId]
  );
}

module.exports = { submitRequest, authenticate, overview, mine, approve, refuse, resetCode, setStatus, setPct, payout, attach, recordCommission, ACTIVITES };
