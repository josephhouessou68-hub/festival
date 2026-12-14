// Envoie 2 e-mails de test (code de vérification + confirmation de billet avec reçu).
//   node scripts/test-mail.js ton-adresse@gmail.com
// Lit RESEND_API_KEY et MAIL_FROM dans .env
const fs = require("node:fs");
const path = require("node:path");
const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { sendMail } = require("../lib/mailer");
const { otpMail, ticketMail } = require("../lib/mail-templates");

(async () => {
  const to = process.argv[2];
  if (!to || !process.env.RESEND_API_KEY || !process.env.MAIL_FROM) {
    console.error("Usage : node scripts/test-mail.js adresse@mail.com  (RESEND_API_KEY et MAIL_FROM requis dans .env)");
    process.exit(1);
  }
  await sendMail({ to, ...otpMail({ prenom: "Joseph", code: "123456", purpose: "reset", minutes: 10 }) });
  console.log("1/2 code envoyé");
  await sendMail({
    to,
    ...ticketMail({
      prenom: "Joseph", tierName: "VIP", reference: "MDF-A9X2K", quantite: 2, hasImage: false,
      receipt: { unit: "50 000 FCFA", total: "100 000 FCFA", date: "15 décembre 2026" },
    }),
  });
  console.log("2/2 billet + reçu envoyé");
})().catch((e) => { console.error("Échec :", e.message); process.exit(1); });
