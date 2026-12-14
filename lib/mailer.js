// Envoi d'e-mails via Resend (API HTTP, aucune dépendance).
// Variables : RESEND_API_KEY (clé secrète) et MAIL_FROM, par ex. "Mad For Bounce <billetterie@ton-domaine.com>".
// Sans clé : en développement le message est affiché dans la console ; en production l'envoi échoue.

const RESEND_URL = "https://api.resend.com/emails";

async function sendMail({ to, subject, html, text, attachments }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;

  if (!apiKey || !from) {
    if (String(process.env.NODE_ENV || "development") === "production") {
      throw Object.assign(new Error("Envoi d'e-mail indisponible pour le moment."), { status: 503 });
    }
    console.info(`[mail non envoyé — RESEND_API_KEY/MAIL_FROM absents]\nÀ : ${to}\nObjet : ${subject}\n${text || ""}\n`);
    return { skipped: true };
  }

  const response = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      text,
      attachments: (attachments || []).map((item) => ({
        filename: item.filename,
        content: Buffer.from(item.content).toString("base64"),
        ...(item.contentId ? { content_id: item.contentId } : {}),
      })),
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[mail] Resend", response.status, detail.slice(0, 300));
    throw Object.assign(new Error("L'e-mail n'a pas pu être envoyé. Réessaie dans un instant."), {
      status: 502,
    });
  }
  return response.json().catch(() => ({}));
}

module.exports = { sendMail };
