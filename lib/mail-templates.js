// Modèles d'e-mails aux couleurs du site (encre #0a0810, papier #f6efdc, jaune #f4c63d, bleu #1b2aa8, corail #ff5b37).
// Mise en page en tableaux + styles en ligne pour rester lisible dans Gmail, Outlook et les applications mobiles.

const INK = "#0a0810";
const PAPER = "#f6efdc";
const GOLD = "#f4c63d";
const BLUE = "#1b2aa8";
const CORAL = "#ff5b37";
const MUTED = "#6b5f4b";
const DISPLAY = "'Arial Black','Helvetica Neue',Impact,Arial,sans-serif";
const TEXT = "'Helvetica Neue',Helvetica,Arial,sans-serif";

function siteUrl() {
  return (process.env.PUBLIC_URL || "https://madforbounce.xyz").replace(/\/+$/, "");
}

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layout({ preheader, eyebrow, title, intro, blockHtml, footnote, lang }) {
  const base = siteUrl();
  return `<!DOCTYPE html>
<html lang="${lang === "en" ? "en" : "fr"}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light only">
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:${INK};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${INK};">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${INK};padding:24px 12px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:${PAPER};border-radius:18px;overflow:hidden;">
      <tr><td style="padding:0;line-height:0;">
        <img src="${base}/assets/img/mail-banner.png" width="600" alt="Mad For Bounce — Festival afro-urbain" style="display:block;width:100%;max-width:600px;height:auto;border:0;">
      </td></tr>
      <tr><td style="padding:34px 32px 8px 32px;font-family:${TEXT};color:${INK};">
        <p style="margin:0 0 8px 0;font-size:11px;font-weight:700;letter-spacing:3px;line-height:1.3;text-transform:uppercase;color:${BLUE};">${esc(eyebrow || "Mad For Bounce")}</p>
        <h1 style="margin:0 0 14px 0;font-family:${DISPLAY};font-size:30px;line-height:1.05;text-transform:uppercase;letter-spacing:0.5px;color:${INK};">${esc(title)}<span style="color:${BLUE};">.</span></h1>
        <p style="margin:0;font-size:16px;line-height:1.6;color:${INK};">${intro}</p>
      </td></tr>
      <tr><td style="padding:20px 32px 8px 32px;font-family:${TEXT};">${blockHtml}</td></tr>
      <tr><td style="padding:12px 32px 30px 32px;font-family:${TEXT};font-size:13px;line-height:1.6;color:${MUTED};">${footnote || ""}</td></tr>
      <tr><td style="background:${BLUE};padding:22px 32px 18px 32px;font-family:${TEXT};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${PAPER};text-align:center;">
        <a href="${base}" style="text-decoration:none;"><img src="${base}/assets/img/logo.png" width="64" height="64" alt="Mad For Bounce" style="display:block;margin:0 auto 12px auto;width:64px;height:64px;border:0;"></a>
        ${lang === "en" ? "21 &amp; 22 August 2027 · Cotonou" : "21 &amp; 22 août 2027 · Cotonou"} · <a href="${base}" style="color:${GOLD};text-decoration:none;">madforbounce.xyz</a>
      </td></tr>
      <tr><td align="center" style="padding:16px 32px 20px 32px;font-family:${TEXT};font-size:12px;line-height:1.9;color:${MUTED};">
        <a href="${base}${lang === "en" ? "/en/lineup" : "/fr/lineup"}" style="color:${INK};text-decoration:none;font-weight:700;">${lang === "en" ? "Line-up" : "Programme"}</a> &nbsp;·&nbsp;
        <a href="${base}${lang === "en" ? "/en/tickets" : "/fr/tickets"}" style="color:${INK};text-decoration:none;font-weight:700;">${lang === "en" ? "Tickets" : "Billetterie"}</a> &nbsp;·&nbsp;
        <a href="${base}${lang === "en" ? "/en/info" : "/fr/info"}" style="color:${INK};text-decoration:none;font-weight:700;">${lang === "en" ? "Info" : "Infos pratiques"}</a> &nbsp;·&nbsp;
        <a href="https://www.instagram.com/madforbounce" style="color:${INK};text-decoration:none;font-weight:700;">Instagram</a><br>
        <a href="mailto:contact@madforbounce.xyz" style="color:${MUTED};">contact@madforbounce.xyz</a>
      </td></tr>
    </table>
    <p style="margin:16px 0 0 0;font-family:${TEXT};font-size:11px;color:#8b8398;">${lang === "en" ? "© Mad For Bounce. This email was sent automatically, please do not reply." : "© Mad For Bounce. Cet e-mail a été envoyé automatiquement, merci de ne pas y répondre."}</p>
  </td></tr>
</table>
</body>
</html>`;
}

function codeBlock(code) {
  const digits = String(code)
    .split("")
    .map(
      (digit) =>
        `<td style="width:44px;height:58px;background:#ffffff;border:3px solid ${INK};border-radius:10px;text-align:center;font-family:${DISPLAY};font-size:30px;color:${INK};">${esc(digit)}</td><td style="width:6px;"></td>`
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:6px auto;"><tr>${digits}</tr></table>`;
}

const PURPOSES = {
  verify: {
    subject: "est ton code pour valider ton compte",
    title: "Valide ton e-mail",
    intro: (prenom) =>
      `Salut ${esc(prenom || "")}, bienvenue dans le bounce&nbsp;! Saisis ce code sur le site pour confirmer ton adresse e-mail et activer ton compte festivalier.`,
  },
  reset: {
    subject: "est ton code pour changer de mot de passe",
    title: "Nouveau mot de passe",
    intro: (prenom) =>
      `Salut ${esc(prenom || "")}, tu as demandé à réinitialiser ton mot de passe. Saisis ce code sur le site, puis choisis ton nouveau mot de passe.`,
  },
};

// E-mail avec code à 6 chiffres. purpose : "verify" | "reset".
function otpMail({ prenom, code, purpose, minutes }) {
  const copy = PURPOSES[purpose] || PURPOSES.verify;
  const html = layout({
    preheader: `${code} ${copy.subject}`,
    eyebrow: "Compte festivalier",
    title: copy.title,
    intro: copy.intro(prenom),
    blockHtml: `${codeBlock(code)}
      <p style="margin:14px 0 0 0;text-align:center;font-size:14px;color:${MUTED};">Ce code est valable <strong style="color:${INK};">${esc(minutes)} minutes</strong>.</p>`,
    footnote: `Tu n'es pas à l'origine de cette demande&nbsp;? Ignore simplement cet e-mail, personne ne peut accéder à ton compte sans ce code. Ne le communique jamais, même à quelqu'un qui dit venir du festival.`,
  });
  const text = `${copy.title}\n\nTon code : ${code}\nValable ${minutes} minutes.\n\nTu n'es pas à l'origine de cette demande ? Ignore cet e-mail.\n\nMad For Bounce · 21 & 22 août 2027 · Cotonou`;
  return { subject: `${code} ${copy.subject}`, html, text };
}

// E-mail de confirmation de paiement ; le billet (PNG) est joint et affiché en ligne (cid:ticket).
function receiptTable(rows) {
  const tr = rows
    .map(
      ([label, value], index) =>
        `<tr><td style="padding:9px 0;${index ? `border-top:1px solid ${INK}22;` : ""}font-size:13px;color:${MUTED};">${esc(label)}</td><td align="right" style="padding:9px 0;${index ? `border-top:1px solid ${INK}22;` : ""}font-size:14px;font-weight:700;color:${INK};">${esc(value)}</td></tr>`
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0 0;background:#ffffff;border:3px solid ${INK};border-radius:14px;"><tr><td style="padding:6px 18px;"><p style="margin:10px 0 2px 0;font-family:${DISPLAY};font-size:18px;letter-spacing:1px;text-transform:uppercase;color:${INK};">Reçu de paiement</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${tr}</table></td></tr></table>`;
}

function ticketMail({ prenom, tierName, reference, quantite, hasImage, receipt, lang }) {
  const base = siteUrl();
  const en = lang === "en";
  const rows = receipt
    ? [
        [en ? "Pass" : "Pass", `${tierName}${quantite > 1 ? ` ×${quantite}` : ""}`],
        [en ? "Unit price" : "Prix unitaire", receipt.unit],
        [en ? "Total paid" : "Total payé", receipt.total],
        ["Date", receipt.date],
        [en ? "Ticket / NFT" : "Billet / NFT", reference],
      ]
    : [];
  const html = layout({
    preheader: en ? `Payment confirmed — your ${tierName} pass is ready.` : `Paiement confirmé — ton pass ${tierName} est prêt.`,
    eyebrow: en ? "Tickets" : "Billetterie",
    title: en ? "Payment confirmed" : "Paiement confirmé",
    lang,
    intro: en ? `Thank you ${esc(prenom || "")}! Your <strong>${esc(tierName)}</strong> pass${quantite > 1 ? ` (×${esc(quantite)})` : ""} is confirmed. Show the QR code below at the festival entrance: your ticket is also attached to this email as a PDF.` : `Merci ${esc(prenom || "")}&nbsp;! Ton pass <strong>${esc(tierName)}</strong>${
      quantite > 1 ? ` (×${esc(quantite)})` : ""
    } est confirmé. Présente le QR code ci-dessous à l'entrée du festival : ton billet est aussi joint à cet e-mail en PDF.`,
    blockHtml: `${
      hasImage
        ? `<img src="cid:ticket" alt="Billet ${esc(tierName)} ${esc(reference)}" width="540" style="display:block;margin:4px auto 18px auto;width:100%;max-width:540px;height:auto;border-radius:18px;border:0;">`
        : ""
    }
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;"><tr>
        <td style="background:${GOLD};border:1px solid ${INK};border-radius:999px;">
          <a href="${en ? base + "/en/tickets" : base + "/mon-compte"}" style="display:inline-block;padding:14px 30px;font-family:${TEXT};font-size:15px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${INK};text-decoration:none;">${en ? "Buy more passes" : "Voir mes billets"}</a>
        </td>
      </tr></table>
      <p style="margin:16px 0 0 0;text-align:center;font-size:13px;color:${MUTED};">${en ? "Reference" : "Référence"} : <strong style="color:${INK};">${esc(reference)}</strong></p>${rows.length ? receiptTable(rows) : ""}`,
    footnote: en ? `Your ticket is named and can only be scanned once per day. Keep it to yourself: a copy would let someone else enter in your place.` : `Ton billet est nominatif et ne peut être scanné qu'une seule fois par jour. Garde ce billet pour toi : sa copie permettrait à quelqu'un d'autre d'entrer à ta place.`,
  });
  const text = en ? `Payment confirmed\n\nYour ${tierName} pass${quantite > 1 ? ` (x${quantite})` : ""} is confirmed.\nReference: ${reference}\n${receipt ? `Total paid: ${receipt.total} (${receipt.date})\n` : ""}Your ticket is attached as a PDF.\n\nMad For Bounce · 21 & 22 August 2027 · Cotonou` : `Paiement confirmé\n\nTon pass ${tierName}${quantite > 1 ? ` (x${quantite})` : ""} est confirmé.\nRéférence : ${reference}\n${receipt ? `Total payé : ${receipt.total} (${receipt.date})\n` : ""}Ton billet est joint en PDF. Retrouve-le aussi : ${base}/mon-compte\n\nMad For Bounce · 21 & 22 août 2027 · Cotonou`;
  return { subject: en ? `Your Mad For Bounce ${tierName} pass is confirmed` : `Ton pass ${tierName} Mad For Bounce est confirmé`, html, text };
}


function infoTable(rows) {
  return receiptTable(rows).replace("Reçu de paiement", "Détails");
}

// Notification à l'organisation : nouvelle demande d'accès staff.
function staffRequestMail({ prenom, nom, email, telephone, age, sexe, fonction, message }) {
  const base = siteUrl();
  const rows = [
    ["Nom", `${prenom} ${nom}`],
    ["E-mail", email],
    ["Téléphone", telephone || "—"],
    ["Âge", `${age} ans`],
    ["Sexe", sexe || "—"],
    ["Fonction souhaitée", fonction || "—"],
  ];
  const html = layout({
    preheader: `Demande d'accès staff de ${prenom} ${nom}`,
    eyebrow: "Espace staff",
    title: "Nouvelle demande d'accès",
    intro: `${esc(prenom)} ${esc(nom)} demande un code d'accès pour le contrôle des billets.`,
    blockHtml: `${infoTable(rows)}${
      message ? `<p style="margin:16px 0 0 0;font-size:14px;line-height:1.6;color:${INK};"><strong>Message :</strong> ${esc(message)}</p>` : ""
    }
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:22px auto 0 auto;"><tr>
        <td style="background:${GOLD};border:1px solid ${INK};border-radius:999px;">
          <a href="${base}/admin" style="display:inline-block;padding:14px 30px;font-family:${TEXT};font-size:15px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${INK};text-decoration:none;">Traiter la demande</a>
        </td>
      </tr></table>`,
    footnote: "Connecte-toi à l'espace staff avec le code organisation pour approuver ou refuser cette demande. Le code personnel n'est envoyé qu'après ton accord.",
  });
  const text = `Nouvelle demande d'accès staff\n\n${rows.map(([a, b]) => `${a} : ${b}`).join("\n")}${message ? `\nMessage : ${message}` : ""}\n\nTraiter la demande : ${base}/admin`;
  return { subject: `Demande d'accès staff : ${prenom} ${nom}`, html, text };
}

// Code personnel envoyé au staff après validation.
function staffCodeMail({ prenom, code }) {
  const base = siteUrl();
  const html = layout({
    preheader: "Ton code d'accès staff Mad For Bounce",
    eyebrow: "Espace staff",
    title: "Ton accès est validé",
    intro: `Bienvenue dans l'équipe, ${esc(prenom || "")}&nbsp;! Voici ton code d'accès personnel pour valider les billets à l'entrée du festival.`,
    blockHtml: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:#ffffff;border:3px solid ${INK};border-radius:14px;padding:18px 10px;font-family:'Courier New',Courier,monospace;font-size:24px;font-weight:700;letter-spacing:2px;color:${INK};">${esc(code)}</td></tr></table>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:22px auto 0 auto;"><tr>
        <td style="background:${GOLD};border:1px solid ${INK};border-radius:999px;">
          <a href="${base}/admin" style="display:inline-block;padding:14px 30px;font-family:${TEXT};font-size:15px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${INK};text-decoration:none;">Ouvrir l'espace staff</a>
        </td>
      </tr></table>`,
    footnote: "Ce code est personnel : ne le partage avec personne. Il peut être désactivé à tout moment par l'organisation. Autorise la caméra de ton téléphone quand le navigateur le demande, pour scanner les QR codes.",
  });
  const text = `Ton accès staff Mad For Bounce est validé.\n\nCode d'accès : ${code}\n\nOuvre ${base}/admin et saisis ce code. Il est personnel : ne le partage pas.`;
  return { subject: "Ton code d'accès staff Mad For Bounce", html, text };
}

function staffRefusedMail({ prenom }) {
  const html = layout({
    preheader: "Réponse à ta demande d'accès staff",
    eyebrow: "Espace staff",
    title: "Demande non retenue",
    intro: `Bonjour ${esc(prenom || "")}, nous n'avons pas pu donner suite à ta demande d'accès staff pour le moment. Merci de ton intérêt pour Mad For Bounce.`,
    blockHtml: "",
    footnote: "Une question&nbsp;? Écris-nous à contact@madforbounce.xyz.",
  });
  return { subject: "Ta demande d'accès staff Mad For Bounce", html, text: `Bonjour ${prenom || ""}, nous n'avons pas pu donner suite à ta demande d'accès staff pour le moment.` };
}

function lineupProposalMail({ artiste }) {
  const html = layout({
    preheader: `Proposition d'artiste : ${artiste}`,
    eyebrow: "Line-up",
    title: "Nouvelle proposition",
    intro: "Un festivalier propose un artiste pour le festival.",
    blockHtml: `<p style="margin:0;padding:18px 20px;background:#ffffff;border:3px solid ${INK};border-radius:12px;font-family:${DISPLAY};font-size:24px;line-height:1.2;text-transform:uppercase;color:${INK};text-align:center;">${esc(artiste)}</p>`,
    footnote: "Une proposition par appareil, sans compte.",
  });
  return { subject: `Proposition d'artiste : ${artiste}`, html, text: `Nouvelle proposition d'artiste : ${artiste}` };
}

function codeBlock(code) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:#ffffff;border:3px solid ${INK};border-radius:14px;padding:18px 10px;font-family:'Courier New',Courier,monospace;font-size:24px;font-weight:700;letter-spacing:2px;color:${INK};">${esc(code)}</td></tr></table>`;
}

// Notification à l'organisation : nouvelle demande de revendeur.
function resellerRequestMail({ nom, contact, email, telephone, pays, ville, activite, message }) {
  const base = siteUrl();
  const html = layout({
    preheader: `Demande de revendeur : ${nom}`,
    eyebrow: "Revendeurs",
    title: "Nouvelle demande",
    intro: `<strong>${esc(nom)}</strong> souhaite revendre des billets Mad For Bounce.`,
    blockHtml:
      infoTable([["Structure", nom], ["Contact", contact], ["E-mail", email], ["Téléphone", telephone || "—"], ["Pays / ville", [pays, ville].filter(Boolean).join(" · ") || "—"], ["Activité", activite || "—"], ["Message", message || "—"]]) +
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:22px auto 0 auto;"><tr><td style="background:${GOLD};border:1px solid ${INK};border-radius:999px;"><a href="${base}/reseller" style="display:inline-block;padding:14px 30px;font-family:${TEXT};font-size:15px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${INK};text-decoration:none;">Traiter la demande</a></td></tr></table>`,
    footnote: "Approuve ou refuse la demande depuis la page /reseller.",
  });
  return { subject: `Demande de revendeur : ${nom}`, html, text: `Nouvelle demande de revendeur : ${nom} (${contact}, ${email}). Traiter : ${base}/reseller` };
}

function resellerApprovedMail({ contact, nom, code, accessCode, pct, links }) {
  const base = siteUrl();
  const html = layout({
    preheader: "Ton accès revendeur Mad For Bounce",
    eyebrow: "Revendeurs",
    title: "Tu es revendeur officiel",
    intro: `Bienvenue, ${esc(contact || nom || "")}&nbsp;! <strong>${esc(nom)}</strong> peut désormais revendre des billets Mad For Bounce. Tu touches <strong>${esc(pct)}&nbsp;%</strong> du montant de chaque billet vendu avec ton lien.`,
    blockHtml: `<p style="margin:0 0 8px 0;font-size:13px;color:${MUTED};">Ton code d'accès personnel (pour suivre tes ventes) :</p>${codeBlock(accessCode)}
      <p style="margin:18px 0 6px 0;font-size:13px;color:${MUTED};">Ton lien de vente (français) :</p><p style="margin:0;font-size:14px;word-break:break-all;"><a href="${esc(links.fr)}" style="color:${INK};font-weight:700;">${esc(links.fr)}</a></p>
      <p style="margin:12px 0 6px 0;font-size:13px;color:${MUTED};">Lien international (anglais) :</p><p style="margin:0;font-size:14px;word-break:break-all;"><a href="${esc(links.en)}" style="color:${INK};font-weight:700;">${esc(links.en)}</a></p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:22px auto 0 auto;"><tr><td style="background:${GOLD};border:1px solid ${INK};border-radius:999px;"><a href="${base}/reseller" style="display:inline-block;padding:14px 30px;font-family:${TEXT};font-size:15px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${INK};text-decoration:none;">Ouvrir mon espace</a></td></tr></table>`,
    footnote: `Ton code de revendeur : ${esc(code)}. Le code d'accès est personnel : ne le partage pas. Les commissions comptent une fois le paiement du client confirmé.`,
  });
  const text = `Tu es revendeur officiel Mad For Bounce (${nom}). Commission : ${pct} %.\n\nCode d'accès : ${accessCode}\nLien FR : ${links.fr}\nLien EN : ${links.en}\nEspace : ${base}/reseller`;
  return { subject: "Ton accès revendeur Mad For Bounce", html, text };
}

function resellerRefusedMail({ contact, nom }) {
  const html = layout({
    preheader: "Réponse à ta demande de revendeur",
    eyebrow: "Revendeurs",
    title: "Demande non retenue",
    intro: `Bonjour ${esc(contact || "")}, nous n'avons pas pu donner suite à la demande de ${esc(nom || "ta structure")} pour le moment. Merci de ton intérêt pour Mad For Bounce.`,
    blockHtml: "",
    footnote: "Une question&nbsp;? Écris-nous à contact@madforbounce.xyz.",
  });
  return { subject: "Ta demande de revendeur Mad For Bounce", html, text: `Bonjour ${contact || ""}, nous n'avons pas pu donner suite à la demande de ${nom || "ta structure"} pour le moment.` };
}

function newsletterWelcomeMail({ lang }) {
  const en = lang === "en";
  const title = en ? "You're on the list" : "Tu es dans la liste";
  const intro = en
    ? "Thanks for subscribing to Mad For Bounce updates. We'll share festival news and important announcements by email."
    : "Merci de t'être inscrit à la newsletter Mad For Bounce. Nous t'enverrons les actualités du festival et les annonces importantes par e-mail.";
  const html = layout({
    preheader: en ? "Your Mad For Bounce subscription is confirmed." : "Ton inscription à Mad For Bounce est confirmée.",
    eyebrow: "Newsletter",
    title,
    intro,
    blockHtml: "",
    footnote: en ? "You can contact us at contact@madforbounce.xyz if you no longer want to receive these updates." : "Tu peux nous écrire à contact@madforbounce.xyz si tu ne souhaites plus recevoir ces actualités.",
    lang,
  });
  return { subject: en ? "Mad For Bounce newsletter subscription" : "Inscription à la newsletter Mad For Bounce", html, text: intro };
}

function contactAdminMail({ nom, email, sujet, message }) {
  const html = layout({
    preheader: `Nouveau message : ${sujet}`,
    eyebrow: "Contact",
    title: "Nouveau message",
    intro: `Message envoyé par <strong>${esc(nom)}</strong> (${esc(email)}).`,
    blockHtml: `<p style="margin:0 0 10px 0;font-weight:700;">${esc(sujet)}</p><p style="margin:0;white-space:pre-wrap;">${esc(message)}</p>`,
    footnote: "Tu peux répondre directement à l'adresse e-mail indiquée ci-dessus.",
  });
  return { subject: `Contact Mad For Bounce : ${sujet}`, html, text: `De : ${nom} (${email})\nSujet : ${sujet}\n\n${message}` };
}

function contactConfirmationMail({ nom, sujet, lang }) {
  const en = lang === "en";
  const intro = en
    ? `Hello ${esc(nom)}, your message about "${esc(sujet)}" has been received. Our team will get back to you as soon as possible.`
    : `Bonjour ${esc(nom)}, ton message au sujet de « ${esc(sujet)} » a bien été reçu. Notre équipe te répondra dès que possible.`;
  const html = layout({
    preheader: en ? "We received your message." : "Nous avons bien reçu ton message.",
    eyebrow: "Contact",
    title: en ? "Message received" : "Message reçu",
    intro,
    blockHtml: "",
    footnote: en ? "If you did not send this message, you can ignore this email." : "Si tu n'es pas à l'origine de ce message, tu peux ignorer cet e-mail.",
    lang,
  });
  return { subject: en ? "We received your message" : "Nous avons reçu ton message", html, text: intro };
}

module.exports = {
  resellerRequestMail, resellerApprovedMail, resellerRefusedMail, lineupProposalMail,
  otpMail, ticketMail, staffRequestMail, staffCodeMail, staffRefusedMail,
  newsletterWelcomeMail, contactAdminMail, contactConfirmationMail,
};
