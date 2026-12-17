// Client minimal Stripe Checkout (sans SDK). Clé secrète : STRIPE_SECRET_KEY (sk_test_… pour les essais).
function key() {
  if (!process.env.STRIPE_SECRET_KEY) throw Object.assign(new Error("Paiement par carte indisponible."), { status: 503 });
  return process.env.STRIPE_SECRET_KEY;
}

async function call(method, path, params) {
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${key()}`, ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: params ? new URLSearchParams(params).toString() : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("[stripe]", response.status, data && data.error && data.error.message);
    throw Object.assign(new Error("Le paiement par carte est momentanément indisponible."), { status: 502 });
  }
  return data;
}

const createSession = ({ reference, email, name, minor, currency, successUrl, cancelUrl }) =>
  call("POST", "/checkout/sessions", {
    mode: "payment",
    client_reference_id: reference,
    customer_email: email,
    success_url: successUrl,
    cancel_url: cancelUrl,
    "metadata[reference]": reference,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": currency.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(minor),
    "line_items[0][price_data][product_data][name]": name,
  });

const retrieveSession = (id) => call("GET", `/checkout/sessions/${encodeURIComponent(id)}`);

module.exports = { createSession, retrieveSession };
