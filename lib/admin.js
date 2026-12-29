const { query } = require("./db");
const web3 = require("./web3");
const pay = require("./pay");

const FESTIVAL_DAYS = (process.env.FESTIVAL_DAYS || "2027-08-21,2027-08-22").split(",").map((d) => d.trim());

// Jour de festival : les entrées après minuit comptent encore pour la veille (la soirée finit vers 2 h).
function festivalDay(now = new Date()) {
  return new Date(now.getTime() - 6 * 3600 * 1000).toLocaleDateString("sv-SE", { timeZone: "Africa/Porto-Novo" });
}

function currentDay() {
  const day = festivalDay();
  if (FESTIVAL_DAYS.includes(day)) {
    return { day, number: FESTIVAL_DAYS.indexOf(day) + 1, open: true };
  }
  // Tests avant le festival : ADMIN_ALLOW_ANY_DAY=1 autorise n'importe quel jour.
  if (process.env.ADMIN_ALLOW_ANY_DAY === "1") {
    return { day, number: 0, open: true, test: true };
  }
  return { day, number: 0, open: false };
}

function cleanReference(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/-(STD|PRM|VIP|SLN)$/, "");
}

const person = (ticket) => ({
  type: ticket.type,
  reference: ticket.reference,
  prenom: ticket.prenom,
  nom: ticket.nom,
  quantite: ticket.quantite,
});

async function scan(code, scannedBy) {
  const today = currentDay();
  if (!today.open) {
    return { ok: false, reason: "hors_festival", jour: today.day };
  }
  const reference = cleanReference(code);
  if (!/^[A-Z0-9-]{4,20}$/.test(reference)) {
    return { ok: false, reason: "inconnu" };
  }
  let found = await query("SELECT * FROM tickets WHERE reference = $1", [reference]);
  let ticket = found.rows[0];
  if (!ticket) {
    return { ok: false, reason: "inconnu" };
  }
  if (ticket.status === "attente_paiement") {
    // Le webhook SebPay peut avoir du retard : on interroge le prestataire avant de refuser.
    await pay.reconcileUser(ticket.user_id).catch(() => {});
    found = await query("SELECT * FROM tickets WHERE reference = $1", [reference]);
    ticket = found.rows[0];
  }
  if (ticket.status !== "paye") {
    return { ok: false, reason: "non_paye", statut: ticket.status, ...person(ticket) };
  }
  const inserted = await query(
    "INSERT INTO ticket_scans (ticket_id, day, scanned_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING scanned_at",
    [ticket.id, today.day, scannedBy || null]
  );
  if (!inserted.rows[0]) {
    const earlier = await query("SELECT scanned_at FROM ticket_scans WHERE ticket_id = $1 AND day = $2", [ticket.id, today.day]);
    return { ok: false, reason: "deja_utilise", scannedAt: earlier.rows[0] && earlier.rows[0].scanned_at, jour: today.number, ...person(ticket) };
  }
  await query("UPDATE tickets SET used_at = COALESCE(used_at, now()) WHERE id = $1", [ticket.id]);
  await web3.chainScan(ticket, `JOUR${today.number || 0}`);
  return { ok: true, jour: today.number, scannedAt: inserted.rows[0].scanned_at, ...person(ticket) };
}

// Annule le scan du jour (erreur de manipulation).
async function undo(code) {
  const today = currentDay();
  const reference = cleanReference(code);
  const result = await query(
    "DELETE FROM ticket_scans WHERE day = $2 AND ticket_id = (SELECT id FROM tickets WHERE reference = $1) RETURNING ticket_id",
    [reference, today.day]
  );
  return { ok: Boolean(result.rows[0]) };
}

async function stats() {
  const today = currentDay();
  const [perDay, paid, recent] = await Promise.all([
    query(
      `SELECT s.day::text AS day, count(*)::int AS billets, COALESCE(sum(t.quantite), 0)::int AS personnes
       FROM ticket_scans s JOIN tickets t ON t.id = s.ticket_id GROUP BY s.day ORDER BY s.day`
    ),
    query("SELECT count(*)::int AS billets, COALESCE(sum(quantite), 0)::int AS personnes FROM tickets WHERE status = 'paye'"),
    query(
      `SELECT s.scanned_at, s.day::text AS day, t.reference, t.type, t.prenom, t.nom, t.quantite
       FROM ticket_scans s JOIN tickets t ON t.id = s.ticket_id ORDER BY s.scanned_at DESC LIMIT 15`
    ),
  ]);
  return {
    today,
    days: FESTIVAL_DAYS,
    paid: paid.rows[0],
    perDay: perDay.rows,
    recent: recent.rows,
  };
}

// Ventes par catégorie de pass : aucun nom, aucune adresse (vue marketing).
async function sales() {
  const rows = await query(
    `SELECT type, count(*)::int AS billets, COALESCE(sum(quantite), 0)::int AS personnes
     FROM tickets WHERE status = 'paye' GROUP BY type ORDER BY personnes DESC`
  );
  return rows.rows;
}

module.exports = { scan, undo, stats, sales, currentDay, festivalDay };
