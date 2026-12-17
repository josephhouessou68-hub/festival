// Renvoie par e-mail les propositions d'artistes dont l'envoi a échoué :  node scripts/resend-proposals.js
const fs = require("node:fs");
const path = require("node:path");
const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { ensureSchema } = require("../lib/db");
const { resendPending } = require("../lib/lineup");

ensureSchema()
  .then(resendPending)
  .then((n) => { console.log(`${n} proposition(s) renvoyée(s).`); process.exit(0); })
  .catch((e) => { console.error(e.message); process.exit(1); });
