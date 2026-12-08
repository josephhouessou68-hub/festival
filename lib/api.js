const crypto = require("node:crypto");
const QRCode = require("qrcode");
const { query, getClient } = require("./db");
const {
  SESSION_TTL_MS,
  hmac,
  hashPassword,
  verifyPassword,
  normalizeEmail,
  isValidEmail,
  isValidPhone,
  publicUser,
  cookieHeader,
  getSession,
  createSession,
  destroySession,
  linkTickets,
} = require("./auth");

const pay = require("./pay");

const RESET_TTL_MINUTES = Number(process.env.RESET_TOKEN_TTL_MINUTES || 30);
const EXPOSE_RESET_LINK =
  String(
    process.env.EXPOSE_RESET_LINK ||
      (String(process.env.NODE_ENV || "development") !== "production" ? "true" : "false")
  ) === "true";
const MAX_BODY = 100 * 1024;

function sendJson(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(body);
}

function sendError(res, status, message, fields = null) {
  sendJson(res, status, fields ? { error: message, fields } : { error: message });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error("Payload trop volumineux."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(Object.assign(new Error("Requête invalide."), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function sameOrigin(req) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) {
    return true;
  }
  try {
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    return new URL(origin).host === host;
  } catch (error) {
    return false;
  }
}

async function validateRegister(input) {
  const fields = {};
  const prenom = String(input.prenom || "").trim();
  const nom = String(input.nom || "").trim();
  const email = normalizeEmail(input.email);
  const telephone = String(input.telephone || "").trim();
  const password = String(input.password || "");
  const passwordConfirm = String(input.passwordConfirm || "");

  if (prenom.length < 2) {
    fields.prenom = "Indique ton prénom (2 caractères minimum).";
  }
  if (nom.length < 2) {
    fields.nom = "Indique ton nom (2 caractères minimum).";
  }
  if (!isValidEmail(email)) {
    fields.email = "Saisis une adresse e-mail valide.";
  } else {
    const existing = await query("SELECT id FROM users WHERE email = $1 LIMIT 1", [email]);
    if (existing.rows[0]) {
      fields.email = "Un compte existe déjà avec cette adresse e-mail.";
    }
  }
  if (!isValidPhone(telephone)) {
    fields.telephone = "Saisis un numéro de téléphone valide.";
  }
  if (password.length < 8) {
    fields.password = "Le mot de passe doit contenir au moins 8 caractères.";
  } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    fields.password = "Ajoute au moins une lettre et un chiffre.";
  }
  if (password !== passwordConfirm) {
    fields.passwordConfirm = "Les mots de passe ne correspondent pas.";
  }

  return {
    fields,
    values: { prenom, nom, email, telephone, password },
    valid: Object.keys(fields).length === 0,
  };
}

function makeReference() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let index = 0; index < 7; index += 1) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return `MFB-${code}`;
}

function publicTicket(ticket) {
  return {
    id: ticket.id,
    reference: ticket.reference,
    type: ticket.type,
    price: ticket.price || null,
    quantite: ticket.quantite || 1,
    status: ticket.status,
    statusLabel: ticket.status_label || "Pré-réservé",
    date: ticket.date instanceof Date ? ticket.date.toISOString() : ticket.date,
  };
}

function insertTicket(values) {
  return query(
    `INSERT INTO tickets
       (id, reference, type, price, quantite, status, status_label, user_id, email, prenom, nom)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    values
  );
}

async function route(req, res, url) {
  const pathname = url.pathname;

  if (pathname === "/api/me" && req.method === "GET") {
    const session = await getSession(req);
    sendJson(res, 200, { user: session ? publicUser(session.user) : null });
    return;
  }

  if (pathname === "/api/auth/register" && req.method === "POST") {
    const body = await readJson(req);
    const { fields, values, valid } = await validateRegister(body);
    if (!valid) {
      sendError(res, 422, "Certains champs sont invalides.", fields);
      return;
    }

    let user;
    try {
      const result = await query(
        `INSERT INTO users (id, prenom, nom, email, telephone, password_hash)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, prenom, nom, email, telephone, created_at`,
        [
          crypto.randomUUID(),
          values.prenom,
          values.nom,
          values.email,
          values.telephone,
          hashPassword(values.password),
        ]
      );
      user = result.rows[0];
    } catch (error) {
      if (error.code === "23505") {
        sendError(res, 422, "Certains champs sont invalides.", {
          email: "Un compte existe déjà avec cette adresse e-mail.",
        });
        return;
      }
      throw error;
    }

    await linkTickets(user);
    sendJson(res, 201, { user: publicUser(user) });
    return;
  }

  if (pathname === "/api/auth/login" && req.method === "POST") {
    const body = await readJson(req);
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");
    const result = await query("SELECT * FROM users WHERE email = $1 LIMIT 1", [email]);
    const user = result.rows[0];

    if (!user || !verifyPassword(password, user.password_hash)) {
      sendError(res, 401, "E-mail ou mot de passe incorrect.");
      return;
    }

    await linkTickets(user);
    const token = await createSession(user.id);
    sendJson(
      res,
      200,
      { user: publicUser(user) },
      { "Set-Cookie": cookieHeader(req, token, Math.floor(SESSION_TTL_MS / 1000)) }
    );
    return;
  }

  if (pathname === "/api/auth/logout" && req.method === "POST") {
    await destroySession(req);
    sendJson(res, 200, { ok: true }, { "Set-Cookie": cookieHeader(req, "", 0) });
    return;
  }

  if (pathname.startsWith("/api/pay/")) {
    const handled = await pay.handle(req, res, url, { sendJson, sendError, readJson, makeReference });
    if (handled) {
      return;
    }
  }

  if (pathname === "/api/tickets" && req.method === "GET") {
    const session = await getSession(req);
    if (!session) {
      sendError(res, 401, "Connecte-toi pour consulter tes billets.");
      return;
    }
    await pay.reconcileUser(session.user.id);
    const result = await query(
      "SELECT * FROM tickets WHERE user_id = $1 ORDER BY date DESC",
      [session.user.id]
    );
    sendJson(res, 200, { tickets: result.rows.map(publicTicket) });
    return;
  }

  const qrMatch = pathname.match(/^\/api\/tickets\/([a-zA-Z0-9-]+)\/qr$/);
  if (qrMatch && req.method === "GET") {
    const session = await getSession(req);
    if (!session) {
      sendError(res, 401, "Connecte-toi pour accéder à ce billet.");
      return;
    }
    const result = await query(
      "SELECT * FROM tickets WHERE id = $1 AND user_id = $2 LIMIT 1",
      [qrMatch[1], session.user.id]
    );
    const ticket = result.rows[0];
    if (!ticket) {
      sendError(res, 404, "Billet introuvable.");
      return;
    }
    const buffer = await QRCode.toBuffer(
      JSON.stringify({ reference: ticket.reference, type: ticket.type, email: session.user.email }),
      {
        type: "png",
        width: 320,
        margin: 1,
        color: { dark: "#0a0810", light: "#f6efdc" },
        errorCorrectionLevel: "M",
      }
    );
    res.writeHead(200, {
      "Content-Type": "image/png",
      "Content-Length": buffer.length,
      "Cache-Control": "private, max-age=3600",
      "Content-Disposition": `inline; filename="${ticket.reference}.png"`,
    });
    res.end(buffer);
    return;
  }

  if (pathname === "/api/tickets/preinscription" && req.method === "POST") {
    const body = await readJson(req);
    const session = await getSession(req);
    const email = normalizeEmail(session ? session.user.email : body.email);
    const prenom = String((session ? session.user.prenom : body.prenom) || "").trim();
    const nom = String((session ? session.user.nom : body.nom) || "").trim();
    const pass = String(body.pass || "").trim().slice(0, 120);
    const price = String(body.price || "").trim().slice(0, 30);
    const quantite = Math.min(6, Math.max(1, Number(body.quantite) || 1));

    const fields = {};
    if (!isValidEmail(email)) {
      fields.email = "Saisis une adresse e-mail valide.";
    }
    if (!pass) {
      fields.pass = "Choisis un pass.";
    }
    if (Object.keys(fields).length) {
      sendError(res, 422, "Impossible d'enregistrer la pré-inscription.", fields);
      return;
    }

    if (email === normalizeEmail("demo@madforbounce.bj")) {
      sendError(res, 422, "Cette adresse e-mail ne peut pas être utilisée.", {
        email: "Utilise une autre adresse e-mail.",
      });
      return;
    }

    let user = session ? session.user : null;
    if (!user) {
      const result = await query(
        "SELECT id, email, prenom, nom FROM users WHERE email = $1 LIMIT 1",
        [email]
      );
      user = result.rows[0] || null;
    }
    const userId = user ? user.id : null;

    let ticket = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const result = await insertTicket([
          crypto.randomUUID(),
          makeReference(),
          pass,
          price || null,
          quantite,
          "preinscrit",
          "Pré-réservé",
          userId,
          email,
          prenom,
          nom,
        ]);
        ticket = result.rows[0];
        break;
      } catch (error) {
        if (error.code === "23505" && String(error.constraint || "").includes("reference")) {
          continue;
        }
        throw error;
      }
    }

    if (!ticket) {
      throw new Error("Impossible de générer une référence de billet unique.");
    }

    sendJson(res, 201, {
      ticket: publicTicket(ticket),
      attached: Boolean(userId),
      message: userId
        ? "Ta pré-inscription est rattachée à ton compte."
        : "Ta pré-inscription est enregistrée. Crée ton compte avec cet e-mail pour la retrouver.",
    });
    return;
  }

  if (pathname === "/api/auth/forgot" && req.method === "POST") {
    const body = await readJson(req);
    const email = normalizeEmail(body.email);
    if (!isValidEmail(email)) {
      sendError(res, 422, "Saisis une adresse e-mail valide.", {
        email: "Saisis une adresse e-mail valide.",
      });
      return;
    }

    const userResult = await query("SELECT id, email FROM users WHERE email = $1 LIMIT 1", [email]);
    const user = userResult.rows[0];
    const response = {
      message:
        "Si un compte existe avec cette adresse, un lien de réinitialisation vient d'être envoyé.",
    };

    if (user) {
      const token = crypto.randomBytes(32).toString("base64url");
      await query("DELETE FROM resets WHERE user_id = $1 OR expires_at < now()", [user.id]);
      await query(
        `INSERT INTO resets (id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [
          crypto.randomUUID(),
          user.id,
          hmac(token),
          new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000),
        ]
      );

      const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
      const host =
        req.headers["x-forwarded-host"] || req.headers.host || `localhost:${process.env.PORT || 3000}`;
      const baseUrl = (process.env.PUBLIC_URL || `${proto}://${host}`).replace(/\/+$/, "");
      const resetUrl = `${baseUrl}/mot-de-passe-oublie?token=${encodeURIComponent(token)}`;
      console.info(`[mot de passe] Lien de réinitialisation pour ${email} : ${resetUrl}`);
      if (EXPOSE_RESET_LINK) {
        response.resetUrl = resetUrl;
      }
    }

    sendJson(res, 200, response);
    return;
  }

  if (pathname === "/api/auth/reset" && req.method === "POST") {
    const body = await readJson(req);
    const token = String(body.token || "");
    const password = String(body.password || "");
    const passwordConfirm = String(body.passwordConfirm || "");
    const fields = {};

    if (password.length < 8) {
      fields.password = "Le mot de passe doit contenir au moins 8 caractères.";
    } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      fields.password = "Ajoute au moins une lettre et un chiffre.";
    }
    if (password !== passwordConfirm) {
      fields.passwordConfirm = "Les mots de passe ne correspondent pas.";
    }
    if (!token) {
      fields.token = "Le lien de réinitialisation est invalide.";
    }
    if (Object.keys(fields).length) {
      sendError(res, 422, "Impossible de réinitialiser le mot de passe.", fields);
      return;
    }

    const result = await query(
      `SELECT r.id AS reset_id, r.user_id
         FROM resets r
         JOIN users u ON u.id = r.user_id
        WHERE r.token_hash = $1
          AND r.used = false
          AND r.expires_at > now()
        LIMIT 1`,
      [hmac(token)]
    );
    const reset = result.rows[0];
    if (!reset) {
      sendError(res, 400, "Ce lien de réinitialisation est invalide ou expiré.");
      return;
    }

    const client = await getClient();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
        hashPassword(password),
        reset.user_id,
      ]);
      await client.query("UPDATE resets SET used = true WHERE id = $1", [reset.reset_id]);
      await client.query("DELETE FROM sessions WHERE user_id = $1", [reset.user_id]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    sendJson(res, 200, { message: "Ton mot de passe a bien été mis à jour." });
    return;
  }

  sendError(res, 404, "Ressource introuvable.");
}

async function handleApi(req, res, url) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  try {
    if (!sameOrigin(req)) {
      sendError(res, 403, "Origine de la requête refusée.");
      return;
    }
    await route(req, res, url);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      sendError(
        res,
        error.status || 500,
        error.status ? error.message : "Erreur interne du serveur."
      );
    } else {
      res.end();
    }
  }
}

module.exports = { handleApi };
