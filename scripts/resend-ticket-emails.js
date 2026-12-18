// Renvoie les confirmations des billets payés dont l'e-mail n'a pas été envoyé.
//   node scripts/resend-ticket-emails.js
const fs = require("node:fs");
const path = require("node:path");
const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { ensureSchema } = require("../lib/db");
const { resendPendingTicketEmails } = require("../lib/pay");

ensureSchema()
  .then(resendPendingTicketEmails)
  .then(({ sent, pending }) => {
    console.log(`${sent} e-mail(s) envoyé(s), ${pending} en attente.`);
    process.exit(pending ? 1 : 0);
  })
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
