// Propositions d'artistes du public : sans compte, une seule par appareil (cookie), envoyée par e-mail.
const crypto = require("node:crypto");
const { query } = require("./db");
const { sendMail } = require("./mailer");
const { lineupProposalMail } = require("./mail-templates");

const COOKIE = "mfb_dev";
const YEAR = 60 * 60 * 24 * 365;
const pepper = () => process.env.SCAN_TOKEN || "mfb";
const hmac = (value) => crypto.createHmac("sha256", pepper()).update(String(value)).digest("hex");
const bad = (message, status = 400) => Object.assign(new Error(message), { status });

function readDevice(req) {
  const match = String(req.headers.cookie || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_-]{20,64})`));
  return match ? match[1] : null;
}

function deviceCookie(req, id) {
  const secure = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
  return `${COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${YEAR}${secure ? "; Secure" : ""}`;
}

// body: { artiste, deviceId (stocké côté navigateur, second verrou), hp_zz (piège) }
async function propose(req, body, ip) {
  if (body.hp_zz) return { ok: true, headers: {} }; // robot : on fait semblant
  const artiste = String(body.artiste || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (artiste.length < 2) throw bad("Indique le nom d'un artiste.");

  let id = readDevice(req);
  const fresh = !id;
  if (!id) id = crypto.randomBytes(18).toString("base64url");
  const local = /^[A-Za-z0-9_-]{20,64}$/.test(String(body.deviceId || "")) ? String(body.deviceId) : null;
  const deviceHash = hmac(`dev:${id}`);
  const ipHash = hmac(`ip:${ip}`).slice(0, 24);

  const headers = { "Set-Cookie": deviceCookie(req, id) };
  const hashes = [deviceHash, ...(local ? [hmac(`dev:${local}`)] : [])];
  const already = await query("SELECT 1 FROM lineup_proposals WHERE device_hash = ANY($1::text[])", [hashes]);
  if (already.rows[0]) throw Object.assign(bad("Tu as déjà fait ta proposition depuis cet appareil. Merci !", 409), { headers });

  const perIp = await query("SELECT count(*)::int AS n FROM lineup_proposals WHERE ip_hash = $1 AND created_at > now() - interval '24 hours'", [ipHash]);
  if (perIp.rows[0].n >= 15) throw bad("Trop de propositions depuis ce réseau. Réessaie demain.", 429);

  const proposalId = crypto.randomUUID();
  try {
    await query("INSERT INTO lineup_proposals (id, device_hash, ip_hash, artiste) VALUES ($1, $2, $3, $4)", [proposalId, deviceHash, ipHash, artiste]);
  } catch (error) {
    if (error.code === "23505") throw bad("Tu as déjà fait ta proposition depuis cet appareil. Merci !", 409);
    throw error;
  }
  if (local) await query("INSERT INTO lineup_proposals (id, device_hash, ip_hash, artiste) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING", [crypto.randomUUID(), hmac(`dev:${local}`), ipHash, artiste + " (doublon appareil)"]).catch(() => {});

  try {
    await sendMail({ to: process.env.ADMIN_EMAIL || "contact@madforbounce.xyz", ...lineupProposalMail({ artiste }) });
    await query("UPDATE lineup_proposals SET mailed = true WHERE id = $1", [proposalId]);
  } catch (error) {
    console.error("lineup mail:", error.message); // enregistrée : renvoyée par scripts/resend-proposals.js
  }
  return { ok: true, headers };
}

// Renvoie par e-mail les propositions dont l'envoi a échoué.
async function resendPending() {
  const rows = (await query("SELECT id, artiste FROM lineup_proposals WHERE mailed = false AND artiste NOT LIKE '%(doublon appareil)' ORDER BY created_at")).rows;
  let sent = 0;
  for (const row of rows) {
    await sendMail({ to: process.env.ADMIN_EMAIL || "contact@madforbounce.xyz", ...lineupProposalMail({ artiste: row.artiste }) });
    await query("UPDATE lineup_proposals SET mailed = true WHERE id = $1", [row.id]);
    sent += 1;
  }
  return sent;
}

// Dernières propositions (pour l'organisation) : artiste, date, e-mail envoyé ou non.
async function list() {
  const rows = (await query("SELECT artiste, created_at, mailed FROM lineup_proposals WHERE artiste NOT LIKE '%(doublon appareil)' ORDER BY created_at DESC LIMIT 200")).rows;
  return { total: rows.length, non_envoyees: rows.filter((r) => !r.mailed).length, propositions: rows };
}

module.exports = { propose, resendPending, list };
