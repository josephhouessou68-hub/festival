// Envoi d'e-mails via Resend (API HTTP, aucune dépendance).
// Variables requises : RESEND_API_KEY et MAIL_FROM (domaine vérifié dans Resend).

const RESEND_URL = "https://api.resend.com/emails";

function assertMailConfigured() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!apiKey || !from) {
    throw Object.assign(
      new Error("Envoi d'e-mail indisponible : configure RESEND_API_KEY et MAIL_FROM."),
      { status: 503, code: "MAIL_NOT_CONFIGURED" }
    );
  }
}

async function sendMail({ to, subject, html, text, attachments, replyTo }) {
  assertMailConfigured();
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;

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
      ...(replyTo ? { reply_to: replyTo } : {}),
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

// Diagnostic (organisation uniquement) : renvoie la réponse brute de Resend, sans jamais exposer la clé.
async function diagnose(to) {
  const apiKey = process.env.RESEND_API_KEY || "";
  const from = process.env.MAIL_FROM || "";
  const info = { from, cle_presente: Boolean(apiKey), cle_type: apiKey.startsWith("re_") ? "re_…" : apiKey ? "format inattendu" : "absente" };
  if (!apiKey || !from) return { ...info, ok: false, probleme: "RESEND_API_KEY ou MAIL_FROM manquante dans cet environnement Vercel." };
  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: "Test d'envoi Mad For Bounce", text: "Si tu lis ceci, l'envoi fonctionne." }),
      signal: AbortSignal.timeout(8000),
    });
    const detail = (await response.text().catch(() => "")).slice(0, 400);
    return { ...info, ok: response.ok, status: response.status, detail };
  } catch (error) {
    return { ...info, ok: false, probleme: `Resend injoignable : ${error.message}` };
  }
}

module.exports = { sendMail, assertMailConfigured, diagnose };
