const crypto = require("node:crypto");

// Pont de comptes avec la boutique (boutique.madforbounce.xyz).
// SSO_SECRET est partage avec la boutique : il signe un jeton d'identite a duree tres courte.
function ssoSecret() {
  const secret = process.env.SSO_SECRET;
  if (!secret || secret.length < 32) {
    return null;
  }
  return secret;
}

function allowedReturns() {
  const raw = process.env.SSO_RETURN_ALLOWED || "https://boutique.madforbounce.xyz/api/sso/callback";
  return raw.split(",").map((value) => value.trim()).filter(Boolean);
}

function isAllowedReturn(value) {
  return allowedReturns().includes(String(value || ""));
}

function signToken(user, state) {
  const secret = ssoSecret();
  const payload = Buffer.from(
    JSON.stringify({
      aud: "boutique",
      sub: String(user.id),
      email: String(user.email || "").toLowerCase(),
      prenom: user.prenom || "",
      nom: user.nom || "",
      tel: user.telephone || "",
      state,
      exp: Math.floor(Date.now() / 1000) + 120,
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`sso1.${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}

module.exports = { ssoSecret, isAllowedReturn, signToken };
