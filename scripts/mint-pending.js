// Frappe les NFT de tous les pass payés qui n'en ont pas encore (ex. pass offerts avant la config Web3).
//   node scripts/mint-pending.js
// Lit .env : DATABASE_URL, WEB3_NETWORK, WEB3_RPC_URL, NFT_CONTRACT, MINTER_PRIVATE_KEY, WALLET_ENC_KEY.
const fs = require("node:fs");
const path = require("node:path");
const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { query, ensureSchema } = require("../lib/db");
const web3 = require("../lib/web3");

(async () => {
  if (!web3.isConfigured()) {
    console.error("Web3 non configuré : il manque NFT_CONTRACT, MINTER_PRIVATE_KEY ou WALLET_ENC_KEY dans .env.");
    process.exit(1);
  }
  await ensureSchema();
  const rows = (
    await query(
      "SELECT * FROM tickets WHERE status = 'paye' AND user_id IS NOT NULL AND (nft_token_id IS NULL OR nft_status IS DISTINCT FROM 'minted') ORDER BY date"
    )
  ).rows;
  console.log(`${rows.length} pass à traiter.`);
  for (const ticket of rows) {
    try {
      await web3.mintForTicket(ticket);
      const after = (await query("SELECT nft_status, nft_tx FROM tickets WHERE id = $1", [ticket.id])).rows[0];
      console.log(`${ticket.reference}  ${after.nft_status}  ${after.nft_tx || ""}`);
    } catch (error) {
      console.log(`${ticket.reference}  échec : ${error.shortMessage || error.message}`);
    }
  }
  process.exit(0);
})().catch((e) => {
  console.error("Échec :", e.message);
  process.exit(1);
});
