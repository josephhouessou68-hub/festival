// Codes à usage unique (6 chiffres) envoyés par e-mail : validation d'inscription et mot de passe oublié.
// Le code n'est jamais stocké en clair (HMAC), expire vite et se bloque après trop d'essais.

const crypto = require("node:crypto");
const { query } = require("./db");
const { hmac } = require("./auth");

const OTP_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const MAX_PER_HOUR = 5;

function hashCode(email, purpose, code) {
  return hmac(`otp:${purpose}:${email}:${code}`);
}

// Crée un code pour (email, purpose) et le renvoie. Limite : 1 par minute, 5 par heure.
async function issueOtp(email, purpose) {
  const recent = await query(
    `SELECT count(*)::int AS hour,
            (count(*) FILTER (WHERE created_at > now() - interval '60 seconds'))::int AS minute
       FROM otps
      WHERE email = $1 AND purpose = $2 AND created_at > now() - interval '1 hour'`,
    [email, purpose]
  );
  if (recent.rows[0].minute > 0) {
    throw Object.assign(new Error("Patiente une minute avant de demander un nouveau code."), {
      status: 429,
    });
  }
  if (recent.rows[0].hour >= MAX_PER_HOUR) {
    throw Object.assign(new Error("Trop de demandes de code. Réessaie dans une heure."), {
      status: 429,
    });
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  const id = crypto.randomUUID();
  await query(
    `INSERT INTO otps (id, email, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, now() + ($5 || ' minutes')::interval)`,
    [id, email, purpose, hashCode(email, purpose, code), String(OTP_TTL_MINUTES)]
  );
  return { id, code };
}

async function discardOtp(id) {
  await query("DELETE FROM otps WHERE id = $1 AND used = false", [id]);
}

async function retirePreviousOtps(email, purpose, currentId) {
  await query(
    "UPDATE otps SET used = true WHERE email = $1 AND purpose = $2 AND id <> $3 AND used = false",
    [email, purpose, currentId]
  );
}

// Vérifie un code. Renvoie true une seule fois par code valide.
async function checkOtp(email, purpose, code) {
  const submitted = String(code || "").trim();
  if (!/^[0-9]{6}$/.test(submitted)) {
    return false;
  }

  const result = await query(
    `SELECT id, code_hash, attempts FROM otps
      WHERE email = $1 AND purpose = $2 AND used = false AND expires_at > now()
      ORDER BY created_at DESC LIMIT 1`,
    [email, purpose]
  );
  const row = result.rows[0];
  if (!row || row.attempts >= MAX_ATTEMPTS) {
    return false;
  }

  const expected = Buffer.from(row.code_hash);
  const actual = Buffer.from(hashCode(email, purpose, submitted));
  const matches = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

  if (!matches) {
    await query("UPDATE otps SET attempts = attempts + 1 WHERE id = $1", [row.id]);
    return false;
  }

  const consumed = await query("UPDATE otps SET used = true WHERE id = $1 AND used = false RETURNING id", [
    row.id,
  ]);
  return consumed.rowCount === 1;
}

module.exports = { OTP_TTL_MINUTES, issueOtp, discardOtp, retirePreviousOtps, checkOtp };
