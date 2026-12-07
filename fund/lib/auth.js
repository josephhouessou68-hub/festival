const crypto = require("node:crypto");

const PASSWORD = process.env.FUND_PASSWORD || "";
const SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const COOKIE_NAME = "mfb_fund_session";
const TTL_HOURS = Math.max(1, Number(process.env.SESSION_TTL_HOURS || 12));
const TTL_MS = TTL_HOURS * 60 * 60 * 1000;
const SECURE = String(process.env.COOKIE_SECURE || "false") === "true";

const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

function authRequired() {
  return PASSWORD.length > 0;
}

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

function sign(payload) {
  return crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) {
    crypto.timingSafeEqual(a, Buffer.alloc(a.length));
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function createToken() {
  const payload = base64url(JSON.stringify({ exp: Date.now() + TTL_MS }));
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token) {
  if (!token || typeof token !== "string") return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  if (!safeEqual(signature, sign(payload))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number(data.exp) > Date.now();
  } catch (error) {
    return false;
  }
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of String(header).split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

function isAuthenticated(req) {
  if (!authRequired()) return true;
  const cookies = parseCookies(req.headers.cookie);
  return verifyToken(cookies[COOKIE_NAME]);
}

function cookieHeader(token) {
  const attributes = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.floor(TTL_MS / 1000)}`,
  ];
  if (SECURE) attributes.push("Secure");
  return attributes.join("; ");
}

function loginCookie() {
  return cookieHeader(createToken());
}

function logoutCookie() {
  return [
    `${COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    SECURE ? "Secure" : null,
  ]
    .filter(Boolean)
    .join("; ");
}

function checkPassword(input) {
  return safeEqual(String(input || ""), PASSWORD);
}

function clientKey(req) {
  return (
    String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
    req.socket.remoteAddress ||
    "unknown"
  );
}

function canAttempt(req) {
  const key = clientKey(req);
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < Date.now()) {
    return true;
  }
  return entry.count < MAX_ATTEMPTS;
}

function registerFailure(req) {
  const key = clientKey(req);
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < Date.now()) {
    attempts.set(key, { count: 1, resetAt: Date.now() + WINDOW_MS });
    return;
  }
  entry.count += 1;
}

function resetAttempts(req) {
  attempts.delete(clientKey(req));
}

function isPublicApi(pathname) {
  return (
    pathname === "/api/health" ||
    pathname === "/api/auth/status" ||
    pathname === "/api/auth/login"
  );
}

module.exports = {
  authRequired,
  isAuthenticated,
  loginCookie,
  logoutCookie,
  checkPassword,
  canAttempt,
  registerFailure,
  resetAttempts,
  isPublicApi,
};
