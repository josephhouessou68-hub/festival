// Renvoie les e-mails de bienvenue et de contact restés en attente.
//   node scripts/resend-pending-emails.js
const fs = require("node:fs");
const path = require("node:path");
const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { ensureSchema } = require("../lib/db");
const { resendPendingEmails } = require("../lib/messaging");

ensureSchema()
  .then(resendPendingEmails)
  .then(({ sent, pending }) => {
    console.log(`${sent} e-mail(s) envoyé(s), ${pending} en attente.`);
    process.exit(pending ? 1 : 0);
  })
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
