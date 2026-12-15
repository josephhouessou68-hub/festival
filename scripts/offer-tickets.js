// Offre des pass (tests, invités) à un compte existant : pas de paiement, statut « payé », NFT frappé si le Web3 est configuré.
//   node scripts/offer-tickets.js adresse@mail.com 5 Standard
// Le compte doit déjà exister (inscription sur le site). Lit .env (DATABASE_URL, Web3...).
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { query, ensureSchema } = require("../lib/db");
const web3 = require("../lib/web3");
const { TIERS, notifyPaid } = require("../lib/pay");

function reference() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 5; i += 1) code += alphabet[crypto.randomInt(0, alphabet.length)];
  return `MDF-${code}`;
}

(async () => {
  const [email, countArg, tierArg = "Standard"] = process.argv.slice(2);
  const count = Number(countArg);
  const tier = Object.values(TIERS).find((t) => t.name.toLowerCase() === tierArg.toLowerCase());
  if (!email || !Number.isInteger(count) || count < 1 || count > 50 || !tier) {
    console.error("Usage : node scripts/offer-tickets.js adresse@mail.com 5 Standard   (Standard|Premium|VIP|Pass Salon)");
    process.exit(1);
  }
  await ensureSchema();
  const user = (await query("SELECT id, prenom, nom, email FROM users WHERE lower(email) = lower($1)", [email])).rows[0];
  if (!user) {
    console.error(`Aucun compte pour ${email}. Crée d'abord le compte sur le site (inscription), puis relance.`);
    process.exit(1);
  }
  for (let i = 0; i < count; i += 1) {
    let ticket;
    for (let attempt = 0; attempt < 5 && !ticket; attempt += 1) {
      try {
        ticket = (
          await query(
            `INSERT INTO tickets (id, reference, type, price, quantite, status, status_label, user_id, email, prenom, nom)
             VALUES ($1, $2, $3, '0 FCFA (offert)', 1, 'paye', 'Payé', $4, $5, $6, $7) RETURNING *`,
            [crypto.randomUUID(), reference(), tier.name, user.id, user.email, user.prenom, user.nom]
          )
        ).rows[0];
      } catch (error) {
        if (error.code !== "23505") throw error;
      }
    }
    await notifyPaid(ticket);
    const nft = await web3.mintForTicket(ticket).catch((e) => `échec NFT (${e.message})`);
    console.log(`${ticket.reference}  ${tier.name}  ${typeof nft === "string" ? nft : web3.isConfigured() ? "NFT frappé" : "sans NFT (Web3 non configuré)"}`);
  }
  console.log(`\n${count} pass ${tier.name} offerts à ${user.email}. Ils apparaissent dans « Mon compte ».`);
  process.exit(0);
})().catch((e) => {
  console.error("Échec :", e.message);
  process.exit(1);
});
