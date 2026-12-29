// Modèles d'e-mails aux couleurs du site (encre #0a0810, papier #f6efdc, jaune #f4c63d, bleu #1b2aa8, corail #ff5b37).
// Mise en page en tableaux + styles en ligne pour rester lisible dans Gmail, Outlook et les applications mobiles.

const INK = "#0a0810";
const PAPER = "#f6efdc";
const BLUE = "#1b2aa8";
const CORAL = "#ff5b37";
const MUTED = "#a9a6b8";
const PAGE = "#000000";
const CARD = "#0d0b14";
const FIELD = "#1a1724";
const LINE = "#2d2a3b";
const GOLD = "#f4c63d";
const TXT = "#ffffff";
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

function button(label, url) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:26px auto 0 auto;"><tr>
    <td align="center" bgcolor="${GOLD}" style="background:${GOLD};border-radius:10px;">
      <a href="${esc(url)}" style="display:block;min-width:230px;padding:15px 28px;font-family:${TEXT};font-size:15px;font-weight:700;line-height:1.2;color:#0a0810;text-decoration:none;text-align:center;">${esc(label)}</a>
    </td></tr></table>`;
}

// Structure commune à tous les e-mails : fond clair, carte blanche centrée, bandeau, titre, texte, bouton, aide.
function layout({ preheader, eyebrow, title, intro, blockHtml, footnote, lang, cta }) {
  const base = siteUrl();
  const en = lang === "en";
  return `<!DOCTYPE html>
<html lang="${en ? "en" : "fr"}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>${esc(title)}</title>
</head>
<body bgcolor="${PAGE}" style="margin:0;padding:0;background:${PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${PAGE};">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAGE}" style="background:${PAGE};">
  <tr><td align="center" style="padding:28px 14px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${CARD}" style="max-width:540px;margin:0 auto;background:${CARD};border:1px solid ${LINE};border-radius:22px;overflow:hidden;">
      <tr><td style="padding:0;line-height:0;font-size:0;">
        <img src="${base}/assets/img/mail-banner.png" width="540" alt="Mad For Bounce — Festival afro-urbain" style="display:block;width:100%;max-width:540px;height:auto;border:0;">
      </td></tr>
      <tr><td align="center" style="padding:34px 32px 0 32px;font-family:${TEXT};">
        ${eyebrow ? `<p style="margin:0 0 10px 0;font-size:11px;font-weight:700;letter-spacing:3px;line-height:1.3;text-transform:uppercase;color:${GOLD};">${esc(eyebrow)}</p>` : ""}
        <h1 style="margin:0 0 14px 0;font-size:24px;line-height:1.25;font-weight:700;color:${TXT};">${esc(title)}</h1>
        <p style="margin:0 auto;max-width:430px;font-size:15px;line-height:1.65;color:${MUTED};">${intro}</p>
      </td></tr>
      <tr><td align="center" style="padding:6px 32px 0 32px;font-family:${TEXT};">${blockHtml || ""}${cta ? button(cta.label, cta.url) : ""}</td></tr>
      <tr><td style="padding:30px 32px 0 32px;"><div style="border-top:1px dashed ${LINE};font-size:0;line-height:0;height:1px;">&nbsp;</div></td></tr>
      ${footnote ? `<tr><td align="center" style="padding:22px 32px 0 32px;font-family:${TEXT};font-size:13px;line-height:1.6;color:${MUTED};">${footnote}</td></tr>` : ""}
      <tr><td align="center" style="padding:22px 32px 6px 32px;font-family:${TEXT};font-size:14px;line-height:1.6;color:${MUTED};">
        ${en ? "Need help? Write to us at" : "Besoin d'aide&nbsp;? Écris-nous à"} <a href="mailto:contact@madforbounce.xyz" style="color:${TXT};font-weight:700;text-decoration:none;">contact@madforbounce.xyz</a>
      </td></tr>
      <tr><td align="center" style="padding:14px 32px 14px 32px;font-family:${TEXT};font-size:13px;color:${MUTED};">
        <a href="${base}" style="color:${MUTED};text-decoration:underline;">madforbounce.xyz</a>
      </td></tr>
      <tr><td align="center" style="padding:0 32px 28px 32px;font-family:${TEXT};font-size:12px;line-height:1.9;color:${MUTED};">
        <a href="${base}${en ? "/en/lineup" : "/fr/lineup"}" style="color:${MUTED};text-decoration:none;">${en ? "Line-up" : "Programme"}</a> &nbsp;·&nbsp;
        <a href="${base}${en ? "/en/tickets" : "/fr/tickets"}" style="color:${MUTED};text-decoration:none;">${en ? "Tickets" : "Billetterie"}</a> &nbsp;·&nbsp;
        <a href="${base}${en ? "/en/info" : "/fr/info"}" style="color:${MUTED};text-decoration:none;">${en ? "Info" : "Infos pratiques"}</a> &nbsp;·&nbsp;
        <a href="https://www.instagram.com/madforbounce" style="color:${MUTED};text-decoration:none;">Instagram</a>
      </td></tr>
    </table>
    <p style="margin:16px 0 0 0;font-family:${TEXT};font-size:11px;color:#6f6c80;">${en ? "© Mad For Bounce · 21 &amp; 22 August 2027 · Cotonou. Automatic email, please do not reply." : "© Mad For Bounce · 21 &amp; 22 août 2027 · Cotonou. E-mail automatique, merci de ne pas y répondre."}</p>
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
        `<td style="width:44px;height:58px;background:${FIELD};border:1px solid ${LINE};border-radius:10px;text-align:center;font-family:${TEXT};font-weight:700;font-size:28px;color:${TXT};">${esc(digit)}</td><td style="width:6px;"></td>`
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
      <p style="margin:14px 0 0 0;text-align:center;font-size:14px;color:${MUTED};">Ce code est valable <strong style="color:${TXT};">${esc(minutes)} minutes</strong>.</p>`,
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
        `<tr><td style="padding:9px 0;${index ? `border-top:1px solid ${LINE};` : ""}font-size:13px;color:${MUTED};">${esc(label)}</td><td align="right" style="padding:9px 0;${index ? `border-top:1px solid ${LINE};` : ""}font-size:14px;font-weight:700;color:${TXT};">${esc(value)}</td></tr>`
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0 0;background:${FIELD};border-radius:14px;text-align:left;"><tr><td style="padding:6px 20px;"><p style="margin:12px 0 2px 0;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${GOLD};">Reçu de paiement</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${tr}</table></td></tr></table>`;
}

function ticketMail({ prenom, tierName, reference, quantite, hasImage, receipt, lang, offered }) {
  const base = siteUrl();
  const en = lang === "en";
  const rows = receipt && !offered
    ? [
        [en ? "Pass" : "Pass", `${tierName}${quantite > 1 ? ` ×${quantite}` : ""}`],
        [en ? "Unit price" : "Prix unitaire", receipt.unit],
        [en ? "Total paid" : "Total payé", receipt.total],
        ["Date", receipt.date],
        [en ? "Ticket / NFT" : "Billet / NFT", reference],
      ]
    : [];
  const html = layout({
    preheader: offered ? (en ? `Your ${tierName} pass is ready.` : `Ton pass ${tierName} est prêt.`) : en ? `Payment confirmed — your ${tierName} pass is ready.` : `Paiement confirmé — ton pass ${tierName} est prêt.`,
    eyebrow: offered ? "FREE" : en ? "Tickets" : "Billetterie",
    title: offered ? (en ? "Your ticket is ready" : "Ton billet est prêt") : en ? "Payment confirmed" : "Paiement confirmé",
    lang,
    intro: en ? `Thank you ${esc(prenom || "")}! Your <strong>${esc(tierName)}</strong> pass${quantite > 1 ? ` (×${esc(quantite)})` : ""} is confirmed. Show the QR code below at the festival entrance: your ticket is also attached to this email as a PDF.` : `Merci ${esc(prenom || "")}&nbsp;! Ton pass <strong>${esc(tierName)}</strong>${
      quantite > 1 ? ` (×${esc(quantite)})` : ""
    } est confirmé. Présente le QR code ci-dessous à l'entrée du festival : ton billet est aussi joint à cet e-mail en PDF.`,
    blockHtml: `${
      hasImage
        ? `<img src="cid:ticket" alt="Billet ${esc(tierName)} ${esc(reference)}" width="476" style="display:block;margin:10px auto 6px auto;width:100%;max-width:476px;height:auto;border-radius:14px;border:0;">`
        : ""
    }
      <p style="margin:16px 0 0 0;text-align:center;font-size:13px;color:${MUTED};">${en ? "Reference" : "Référence"} : <strong style="color:${TXT};">${esc(reference)}</strong></p>${rows.length ? receiptTable(rows) : ""}`,
    cta: { label: en ? "Buy more passes" : "Voir mes billets", url: en ? base + "/en/tickets" : base + "/mon-compte" },
    footnote: en ? `Your ticket is named and can only be scanned once per day. Keep it to yourself: a copy would let someone else enter in your place.` : `Ton billet est nominatif et ne peut être scanné qu'une seule fois par jour. Garde ce billet pour toi : sa copie permettrait à quelqu'un d'autre d'entrer à ta place.`,
  });
  const text = en ? `Payment confirmed\n\nYour ${tierName} pass${quantite > 1 ? ` (x${quantite})` : ""} is confirmed.\nReference: ${reference}\n${receipt ? `Total paid: ${receipt.total} (${receipt.date})\n` : ""}Your ticket is attached as a PDF.\n\nMad For Bounce · 21 & 22 August 2027 · Cotonou` : `Paiement confirmé\n\nTon pass ${tierName}${quantite > 1 ? ` (x${quantite})` : ""} est confirmé.\nRéférence : ${reference}\n${receipt ? `Total payé : ${receipt.total} (${receipt.date})\n` : ""}Ton billet est joint en PDF. Retrouve-le aussi : ${base}/mon-compte\n\nMad For Bounce · 21 & 22 août 2027 · Cotonou`;
  return { subject: en ? `Your Mad For Bounce ${tierName} pass is confirmed` : `Ton pass ${tierName} Mad For Bounce est confirmé`, html, text };
}


function infoTable(rows) {
  return receiptTable(rows).replace("Reçu de paiement", "Détails");
}

// Notification à l'organisation : nouvelle demande d'accès équipe.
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
    preheader: `Demande d'accès équipe de ${prenom} ${nom}`,
    eyebrow: "Espace équipe",
    title: "Nouvelle demande d'accès",
    intro: `${esc(prenom)} ${esc(nom)} demande un code d'accès pour le contrôle des billets.`,
    blockHtml: `${infoTable(rows)}${
      message ? `<p style="margin:16px 0 0 0;font-size:14px;line-height:1.6;color:${TXT};"><strong>Message :</strong> ${esc(message)}</p>` : ""
    }
      ${button("Traiter la demande", `${base}/admin`)}`,
    footnote: "Connecte-toi à l'espace équipe avec le code organisation pour approuver ou refuser cette demande. Le code personnel n'est envoyé qu'après ton accord.",
  });
  const text = `Nouvelle demande d'accès équipe\n\n${rows.map(([a, b]) => `${a} : ${b}`).join("\n")}${message ? `\nMessage : ${message}` : ""}\n\nTraiter la demande : ${base}/admin`;
  return { subject: `Demande d'accès équipe : ${prenom} ${nom}`, html, text };
}

// Code personnel envoyé à l'équipe après validation.
function staffCodeMail({ prenom, code }) {
  const base = siteUrl();
  const html = layout({
    preheader: "Ton code d'accès équipe Mad For Bounce",
    eyebrow: "Espace équipe",
    title: "Ton accès est validé",
    intro: `Bienvenue dans l'équipe, ${esc(prenom || "")}&nbsp;! Voici ton code d'accès personnel pour valider les billets à l'entrée du festival.`,
    blockHtml: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:${FIELD};border:1px solid ${LINE};border-radius:12px;padding:16px 10px;font-family:'Courier New',Courier,monospace;font-size:24px;font-weight:700;letter-spacing:2px;color:${TXT};">${esc(code)}</td></tr></table>
      ${button("Ouvrir l'espace équipe", `${base}/admin`)}`,
    footnote: "Ce code est personnel : ne le partage avec personne. Il peut être désactivé à tout moment par l'organisation. Autorise la caméra de ton téléphone quand le navigateur le demande, pour scanner les QR codes.",
  });
  const text = `Ton accès équipe Mad For Bounce est validé.\n\nCode d'accès : ${code}\n\nOuvre ${base}/admin et saisis ce code. Il est personnel : ne le partage pas.`;
  return { subject: "Ton code d'accès équipe Mad For Bounce", html, text };
}

function staffRefusedMail({ prenom }) {
  const html = layout({
    preheader: "Réponse à ta demande d'accès équipe",
    eyebrow: "Espace équipe",
    title: "Demande non retenue",
    intro: `Bonjour ${esc(prenom || "")}, nous n'avons pas pu donner suite à ta demande d'accès équipe pour le moment. Merci de ton intérêt pour Mad For Bounce.`,
    blockHtml: "",
    footnote: "Une question&nbsp;? Écris-nous à contact@madforbounce.xyz.",
  });
  return { subject: "Ta demande d'accès équipe Mad For Bounce", html, text: `Bonjour ${prenom || ""}, nous n'avons pas pu donner suite à ta demande d'accès équipe pour le moment.` };
}

function lineupProposalMail({ artiste }) {
  const html = layout({
    preheader: `Proposition d'artiste : ${artiste}`,
    eyebrow: "Line-up",
    title: "Nouvelle proposition",
    intro: "Un festivalier propose un artiste pour le festival.",
    blockHtml: `<p style="margin:0;padding:16px 20px;background:${FIELD};border:1px solid ${LINE};border-radius:12px;font-family:${TEXT};font-weight:700;font-size:22px;line-height:1.2;color:${TXT};text-align:center;">${esc(artiste)}</p>`,
    footnote: "Une proposition par appareil, sans compte.",
  });
  return { subject: `Proposition d'artiste : ${artiste}`, html, text: `Nouvelle proposition d'artiste : ${artiste}` };
}

function codeBlock(code) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 4px 0;"><tr><td align="center" style="background:${FIELD};border:1px solid ${LINE};border-radius:12px;padding:16px 10px;font-family:'Courier New',Courier,monospace;font-size:24px;font-weight:700;letter-spacing:2px;color:${TXT};">${esc(code)}</td></tr></table>`;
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
      `${button("Traiter la demande", `${base}/reseller`)}`,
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
      <p style="margin:18px 0 6px 0;font-size:13px;color:${MUTED};">Ton lien de vente (français) :</p><p style="margin:0;font-size:14px;word-break:break-all;"><a href="${esc(links.fr)}" style="color:${TXT};font-weight:700;">${esc(links.fr)}</a></p>
      <p style="margin:12px 0 6px 0;font-size:13px;color:${MUTED};">Lien international (anglais) :</p><p style="margin:0;font-size:14px;word-break:break-all;"><a href="${esc(links.en)}" style="color:${TXT};font-weight:700;">${esc(links.en)}</a></p>
      ${button("Ouvrir mon espace", `${base}/reseller`)}`,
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
