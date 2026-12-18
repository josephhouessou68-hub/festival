// Envoie des e-mails de test (OTP, billet, newsletter et formulaire de contact).
//   node scripts/test-mail.js ton-adresse@gmail.com
// Lit RESEND_API_KEY et MAIL_FROM dans .env
const fs = require("node:fs");
const path = require("node:path");
const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { sendMail } = require("../lib/mailer");
const {
  otpMail,
  ticketMail,
  newsletterWelcomeMail,
  contactAdminMail,
  contactConfirmationMail,
} = require("../lib/mail-templates");

(async () => {
  const to = process.argv[2];
  if (!to || !process.env.RESEND_API_KEY || !process.env.MAIL_FROM) {
    console.error("Usage : node scripts/test-mail.js adresse@mail.com  (RESEND_API_KEY et MAIL_FROM requis dans .env)");
    process.exit(1);
  }
  await sendMail({ to, ...otpMail({ prenom: "Joseph", code: "123456", purpose: "reset", minutes: 10 }) });
  console.log("1/5 e-mail OTP accepté");
  await sendMail({
    to,
    ...ticketMail({
      prenom: "Joseph", tierName: "VIP", reference: "MDF-A9X2K", quantite: 2, hasImage: false,
      receipt: { unit: "50 000 FCFA", total: "100 000 FCFA", date: "15 décembre 2026" },
    }),
  });
  console.log("2/5 e-mail billet accepté");
  await sendMail({ to, ...newsletterWelcomeMail({ lang: "fr" }) });
  console.log("3/5 e-mail newsletter accepté");
  await sendMail({
    to,
    replyTo: to,
    ...contactAdminMail({ nom: "Test", email: to, sujet: "Test d'envoi", message: "Message de vérification." }),
  });
  console.log("4/5 e-mail contact organisation accepté");
  await sendMail({ to, ...contactConfirmationMail({ nom: "Test", sujet: "Test d'envoi", lang: "fr" }) });
  console.log("5/5 accusé de réception contact accepté");
})().catch((e) => { console.error("Échec :", e.message); process.exit(1); });
