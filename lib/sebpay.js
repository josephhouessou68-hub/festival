// Client minimal pour l'API SebPay (checkout hébergé).
// Les clés restent côté serveur : SEBPAY_PUBLIC_KEY et SEBPAY_SECRET_KEY.
// pk_test_/sk_test_ -> sandbox, pk_live_/sk_live_ -> production (ne jamais les mélanger).

const API_BASE = () =>
  (process.env.SEBPAY_API || "https://newapi.sebpay.bj/api/v1").replace(/\/+$/, "");

function keys() {
  const publicKey = process.env.SEBPAY_PUBLIC_KEY;
  const secretKey = process.env.SEBPAY_SECRET_KEY;
  if (!publicKey || !secretKey) {
    throw Object.assign(new Error("Paiement indisponible : clés SebPay manquantes."), {
      status: 503,
    });
  }
  return { publicKey, secretKey };
}

async function call(method, path, body) {
  const { publicKey, secretKey } = keys();
  const response = await fetch(`${API_BASE()}${path}`, {
    method,
    headers: {
      "X-Public-Key": publicKey,
      "X-Secret-Key": secretKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });

  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    // On journalise le détail côté serveur, jamais les clés.
    console.error("[sebpay]", method, path, response.status, JSON.stringify(json).slice(0, 500));
    throw Object.assign(new Error("Le service de paiement a refusé la requête."), {
      status: 502,
      sebpayStatus: response.status,
    });
  }
  // La réponse peut être enveloppée dans { data: {...} }.
  return json && typeof json.data === "object" && json.data !== null ? json.data : json;
}

// Crée une session de checkout hébergé et renvoie { checkoutUrl, sessionId }.
async function createCheckoutSession({
  amount,
  currency = "XOF",
  externalReference,
  redirectUrl,
  callbackUrl,
  metadata,
}) {
  const body = {
    amount,
    currency,
    redirect_url: redirectUrl,
    external_reference: externalReference,
    metadata,
  };
  // SebPay n'accepte qu'une callback_url en https : en local (http://localhost) on l'omet,
  // le statut est alors relu chez SebPay quand le client revient sur « Mon compte ».
  if (callbackUrl && /^https:\/\//i.test(callbackUrl)) {
    body.callback_url = callbackUrl;
  }
  const session = await call("POST", "/checkout/sessions", body);
  const checkoutUrl = session.checkout_url;
  if (!checkoutUrl) {
    console.error("[sebpay] réponse sans checkout_url", Object.keys(session));
    throw Object.assign(new Error("Réponse inattendue du service de paiement."), { status: 502 });
  }
  return {
    checkoutUrl,
    sessionId: session.id || session.checkout_session_id || null,
  };
}

// Relit une session chez SebPay (id ou external_reference).
// C'est la seule preuve de paiement : un retour client ou un webhook ne sont que des signaux.
async function retrieveCheckoutSession(idOrReference) {
  return call("GET", `/checkout/sessions/${encodeURIComponent(idOrReference)}`);
}

module.exports = { createCheckoutSession, retrieveCheckoutSession };
