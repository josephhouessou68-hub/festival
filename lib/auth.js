const crypto = require("node:crypto");
const { query } = require("./db");

const COOKIE_NAME = "mfb_session";
const SESSION_TTL_DAYS = Number(process.env.SESSION_TTL_DAYS || 30);
const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "SESSION_SECRET manquant. Ajoute une chaîne aléatoire longue dans les variables d'environnement."
      );
    }
    return "dev-secret-a-remplacer";
  }
  return secret;
}

function hmac(value) {
  return crypto.createHmac("sha256", sessionSecret()).update(value).digest("hex");
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64")}$${hash.toString("base64")}`;
}

function verifyPassword(password, stored) {
  try {
    const parts = String(stored || "").split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") {
      return false;
    }
    const [, n, r, p, saltB64, hashB64] = parts;
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    const actual = crypto.scryptSync(password, salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (error) {
    return false;
  }
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 180;
}

function isValidPhone(value) {
  return /^\+?[0-9\s().-]{8,20}$/.test(value);
}

function publicUser(user) {
  return {
    id: user.id,
    prenom: user.prenom,
    nom: user.nom,
    email: user.email,
    telephone: user.telephone,
    createdAt:
      user.created_at instanceof Date ? user.created_at.toISOString() : user.created_at,
  };
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const cookies = {};
  header.split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index > -1) {
      const key = part.slice(0, index).trim();
      try {
        cookies[key] = decodeURIComponent(part.slice(index + 1).trim());
      } catch (error) {
        cookies[key] = part.slice(index + 1).trim();
      }
    }
  });
  return cookies;
}

function cookieHeader(req, value, maxAgeSeconds) {
  const secure =
    String(process.env.COOKIE_SECURE || "").toLowerCase() === "true" ||
    String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

async function getSession(req) {
  const raw = parseCookies(req)[COOKIE_NAME];
  if (!raw) {
    return null;
  }

  const result = await query(
    `SELECT s.id AS session_id, s.expires_at, u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.expires_at > now()
      LIMIT 1`,
    [hmac(raw)]
  );

  if (!result.rows[0]) {
    return null;
  }

  return {
    sessionId: result.rows[0].session_id,
    user: result.rows[0],
  };
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await query("DELETE FROM sessions WHERE expires_at < now()");
  await query(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [crypto.randomUUID(), userId, hmac(token), expiresAt]
  );
  return token;
}

async function destroySession(req) {
  const raw = parseCookies(req)[COOKIE_NAME];
  if (!raw) {
    return;
  }
  await query("DELETE FROM sessions WHERE token_hash = $1", [hmac(raw)]);
}

async function linkTickets(user) {
  await query(
    `UPDATE tickets
        SET user_id = $1
      WHERE user_id IS NULL
        AND lower(email) = lower($2)`,
    [user.id, user.email]
  );
}

module.exports = {
  COOKIE_NAME,
  SESSION_TTL_MS,
  hmac,
  hashPassword,
  verifyPassword,
  normalizeEmail,
  isValidEmail,
  isValidPhone,
  publicUser,
  parseCookies,
  cookieHeader,
  getSession,
  createSession,
  destroySession,
  linkTickets,
};
