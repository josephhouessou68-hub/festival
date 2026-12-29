const crypto = require("node:crypto");
const QRCode = require("qrcode");
const { query, getClient } = require("./db");
const {
  SESSION_TTL_MS,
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
const { ssoSecret, isAllowedReturn, signToken } = require("./sso");

const pay = require("./pay");
const web3 = require("./web3");
const admin = require("./admin");
const staff = require("./staff");
const lineup = require("./lineup");
const resellers = require("./resellers");
const messaging = require("./messaging");
const { issueOtp, discardOtp, retirePreviousOtps, checkOtp, OTP_TTL_MINUTES } = require("./otp");
const { sendMail, diagnose } = require("./mailer");
const { otpMail } = require("./mail-templates");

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

// Numéro de billet : MDF-XXXXX (5 caractères alphanumériques), identique côté site et dans le NFT.
function makeReference() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let index = 0; index < 5; index += 1) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return `MDF-${code}`;
}

function publicTicket(ticket) {
  return {
    id: ticket.id,
    reference: ticket.reference,
    type: ticket.type,
    price: ticket.price || null,
    quantite: ticket.quantite || 1,
    status: ticket.status,
    statusLabel: ticket.status_label || "En attente de paiement",
    nftStatus: ticket.nft_status || null,
    nftTokenId: ticket.nft_token_id || null,
    nftTx: ticket.nft_tx || null,
    used: Boolean(ticket.used_at),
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

async function sendOtp(user, purpose) {
  const otp = await issueOtp(user.email, purpose);
  try {
    const mail = otpMail({ prenom: user.prenom, code: otp.code, purpose, minutes: OTP_TTL_MINUTES });
    await sendMail({ to: user.email, ...mail });
  } catch (error) {
    await discardOtp(otp.id).catch((cleanupError) => {
      console.error("[otp] nettoyage du code non envoyé impossible :", cleanupError.message);
    });
    throw error;
  }
  await retirePreviousOtps(user.email, purpose, otp.id).catch((error) => {
    console.error("[otp] anciens codes non invalidés :", error.message);
  });
}

function passwordFields(password, passwordConfirm) {
  const fields = {};
  if (password.length < 8) {
    fields.password = "Le mot de passe doit contenir au moins 8 caractères.";
  } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    fields.password = "Ajoute au moins une lettre et un chiffre.";
  }
  if (password !== passwordConfirm) {
    fields.passwordConfirm = "Les mots de passe ne correspondent pas.";
  }
  return fields;
}

async function route(req, res, url) {
  const pathname = url.pathname;

  if (pathname === "/api/me" && req.method === "GET") {
    const session = await getSession(req);
    sendJson(res, 200, { user: session ? publicUser(session.user) : null });
    return;
  }

  if (pathname === "/api/sso/authorize" && req.method === "GET") {
    const returnUrl = url.searchParams.get("return") || "";
    const state = String(url.searchParams.get("state") || "").slice(0, 100);
    if (!ssoSecret()) {
      sendError(res, 503, "Connexion boutique indisponible pour le moment.");
      return;
    }
    if (!isAllowedReturn(returnUrl) || !/^[A-Za-z0-9_-]{8,100}$/.test(state)) {
      sendError(res, 400, "Demande invalide.");
      return;
    }
    const session = await getSession(req);
    if (!session) {
      const next = `/api/sso/authorize?return=${encodeURIComponent(returnUrl)}&state=${encodeURIComponent(state)}`;
      res.writeHead(302, { Location: `/connexion?next=${encodeURIComponent(next)}`, "Cache-Control": "no-store" });
      res.end();
      return;
    }
    const target = new URL(returnUrl);
    target.searchParams.set("token", signToken(session.user, state));
    res.writeHead(302, { Location: target.toString(), "Cache-Control": "no-store" });
    res.end();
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
        `INSERT INTO users (id, prenom, nom, email, telephone, password_hash, email_verified)
         VALUES ($1, $2, $3, $4, $5, $6, false)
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

    // Les billets ne sont rattachés qu'après validation de l'e-mail (voir /api/auth/verify-email).
    let emailSent = true;
    try {
      await sendOtp(user, "verify");
    } catch (error) {
      console.error("[otp] envoi impossible :", error.message);
      emailSent = false;
    }
    sendJson(res, 201, { user: publicUser(user), verificationRequired: true, emailSent });
    return;
  }

  if (pathname === "/api/auth/verify-email" && req.method === "POST") {
    const body = await readJson(req);
    const email = normalizeEmail(body.email);
    const result = await query("SELECT * FROM users WHERE email = $1 LIMIT 1", [email]);
    const user = result.rows[0];
    const valid = user ? await checkOtp(email, "verify", body.code) : false;
    if (!user || !valid) {
      sendError(res, 422, "Code invalide ou expiré.", { code: "Code invalide ou expiré." });
      return;
    }
    await query("UPDATE users SET email_verified = true WHERE id = $1", [user.id]);
    await linkTickets(user);
    sendJson(res, 200, { verified: true });
    return;
  }

  if (pathname === "/api/auth/resend-code" && req.method === "POST") {
    const body = await readJson(req);
    const email = normalizeEmail(body.email);
    const result = await query("SELECT * FROM users WHERE email = $1 LIMIT 1", [email]);
    const user = result.rows[0];
    if (user && user.email_verified === false) {
      try {
        await sendOtp(user, "verify");
      } catch (error) {
        if (error.status === 429) {
          sendError(res, 429, error.message);
          return;
        }
        throw error;
      }
    }
    sendJson(res, 200, { message: "Si ton compte attend une validation, un nouveau code vient d'être envoyé." });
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

    if (user.email_verified === false) {
      let emailSent = true;
      try {
        await sendOtp(user, "verify");
      } catch (error) {
        emailSent = false;
        console.error("[otp] envoi impossible :", error.message);
      }
      sendJson(res, 403, {
        error: emailSent
          ? "Valide d'abord ton adresse e-mail avec le code envoyé."
          : "Ton adresse n'est pas encore validée et le code n'a pas pu être envoyé. Réessaie dans un instant.",
        code: "EMAIL_NOT_VERIFIED",
        emailSent,
      });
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

  if (pathname.startsWith("/api/pay/") || pathname === "/api/pricing") {
    const handled = await pay.handle(req, res, url, { sendJson, sendError, readJson, makeReference });
    if (handled) {
      return;
    }
  }

  if (pathname === "/api/lineup/propose" && req.method === "POST") {
    const body = await readJson(req);
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    try {
      const result = await lineup.propose(req, body, ip);
      sendJson(res, 201, { ok: true, mailSent: result.mailSent }, result.headers);
    } catch (error) {
      if (error.headers) {
        sendJson(res, error.status || 400, { error: error.message }, error.headers);
        return;
      }
      throw error;
    }
    return;
  }

  if (pathname === "/api/newsletter" && req.method === "POST") {
    const body = await readJson(req);
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    sendJson(res, 201, await messaging.submitNewsletter(body, ip));
    return;
  }

  if (pathname === "/api/contact" && req.method === "POST") {
    const body = await readJson(req);
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    sendJson(res, 201, await messaging.submitContact(body, ip));
    return;
  }

  if (pathname === "/api/reseller/request" && req.method === "POST") {
    const body = await readJson(req);
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    const result = await resellers.submitRequest(body, ip);
    sendJson(res, 201, result);
    return;
  }

  if (pathname.startsWith("/api/reseller/")) {
    const given = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const who = await resellers.authenticate(given);
    if (!who) {
      sendError(res, 401, "Accès refusé.");
      return;
    }
    if (pathname === "/api/reseller/me" && req.method === "GET") {
      sendJson(res, 200, who.role === "admin" ? { role: "admin", ...(await resellers.overview()) } : { role: "reseller", me: await resellers.mine(who.reseller) });
      return;
    }
    const m = pathname.match(/^\/api\/reseller\/([0-9a-f-]{36})\/(approve|refuse|suspend|reactivate|reset-code|payout|commission)$/);
    if (who.role === "admin" && m && req.method === "POST") {
      const [, id, action] = m;
      const body = action === "commission" ? await readJson(req) : {};
      const result =
        action === "approve" ? await resellers.approve(id)
        : action === "refuse" ? await resellers.refuse(id)
        : action === "suspend" ? await resellers.setStatus(id, "suspended")
        : action === "reactivate" ? await resellers.setStatus(id, "active")
        : action === "reset-code" ? await resellers.resetCode(id)
        : action === "payout" ? await resellers.payout(id)
        : await resellers.setPct(id, body.pct);
      sendJson(res, 200, result);
      return;
    }
    sendError(res, who.role === "admin" ? 404 : 403, "Action impossible.");
    return;
  }

  if (pathname === "/api/staff/request" && req.method === "POST") {
    const body = await readJson(req);
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    const result = await staff.submitRequest(body, ip);
    sendJson(res, 201, result);
    return;
  }

  if (pathname.startsWith("/api/admin/") || pathname === "/api/scan") {
    const given = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const who = await staff.authenticate(given);
    if (!who) {
      sendError(res, 401, "Accès refusé.");
      return;
    }
    const groupe = who.groupe || null;
    const isMaster = who.role === "admin";
    const isAdmin = isMaster || groupe === "direction";
    const canScan = isAdmin || groupe === "acces";
    if (pathname === "/api/admin/stats" && req.method === "GET") {
      const base = { role: who.role, groupe, name: who.name, groupes: staff.GROUPES };
      if (canScan) sendJson(res, 200, { ...(await admin.stats()), ...base, sales: isAdmin ? await admin.sales() : undefined });
      else if (groupe === "marketing") sendJson(res, 200, { ...base, today: admin.currentDay(), sales: await admin.sales() });
      else sendJson(res, 200, { ...base, today: admin.currentDay() });
      return;
    }
    if ((pathname === "/api/admin/scan" || pathname === "/api/scan" || pathname === "/api/admin/undo") && !canScan) {
      sendError(res, 403, "Ton groupe n'a pas accès au scanner.");
      return;
    }
    if ((pathname === "/api/admin/scan" || pathname === "/api/scan") && req.method === "POST") {
      const body = await readJson(req);
      const result = await admin.scan(body.code, who.name);
      sendJson(res, result.ok ? 200 : 409, result);
      return;
    }
    if (pathname === "/api/admin/undo" && req.method === "POST") {
      const body = await readJson(req);
      sendJson(res, 200, await admin.undo(body.code));
      return;
    }
    if (!isAdmin) {
      sendError(res, 403, "Réservé à l'organisation.");
      return;
    }
    if (pathname === "/api/admin/mail-test" && req.method === "POST") {
      if (!isMaster) {
        sendError(res, 403, "Réservé au fondateur.");
        return;
      }
      const body = await readJson(req);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(body.to || ""))) {
        sendError(res, 400, "Indique une adresse e-mail valide dans « to ».");
        return;
      }
      sendJson(res, 200, await diagnose(String(body.to)));
      return;
    }
    if (pathname === "/api/admin/requests" && req.method === "GET") {
      sendJson(res, 200, await staff.overview());
      return;
    }
    const m = pathname.match(/^\/api\/admin\/(requests|staff)\/([0-9a-f-]{36})\/(approve|refuse|revoke|resend-code)$/);
    if (m && req.method === "POST") {
      const fn = m[3] === "resend-code" && m[1] === "staff"
        ? staff.resendCode
        : { approve: staff.approve, refuse: staff.refuse, revoke: staff.revoke }[m[3]];
      if (!fn) {
        sendError(res, 404, "Action impossible.");
        return;
      }
      if (m[3] === "approve") {
        const body = await readJson(req).catch(() => ({}));
        sendJson(res, 200, await staff.approve(m[2], body.groupe, who));
        return;
      }
      sendJson(res, 200, await fn(m[2]));
      return;
    }
    const g = pathname.match(/^\/api\/admin\/staff\/([0-9a-f-]{36})\/group$/);
    if (g && req.method === "POST") {
      const body = await readJson(req);
      sendJson(res, 200, await staff.setGroupe(g[1], body.groupe, who));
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
    // Relance les NFT non frappés (max 6 s pour ne pas bloquer la page).
    await Promise.race([web3.mintPendingForUser(session.user.id), new Promise((resolve) => setTimeout(resolve, 6000))]).catch(() => {});
    const result = await query(
      "SELECT * FROM tickets WHERE user_id = $1 AND status IN ('paye', 'attente_paiement', 'paiement_refuse') ORDER BY date DESC",
      [session.user.id]
    );
    const wallet = await web3.walletAddressOf(session.user.id).catch(() => null);
    sendJson(res, 200, { tickets: result.rows.map(publicTicket), wallet, chain: web3.publicInfo() });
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

  const imageMatch = pathname.match(/^\/api\/tickets\/([a-zA-Z0-9-]+)\/image$/);
  if (imageMatch && req.method === "GET") {
    const session = await getSession(req);
    if (!session) {
      sendError(res, 401, "Connecte-toi pour accéder à ce billet.");
      return;
    }
    const result = await query(
      "SELECT * FROM tickets WHERE id = $1 AND user_id = $2 LIMIT 1",
      [imageMatch[1], session.user.id]
    );
    const ticket = result.rows[0];
    if (!ticket) {
      sendError(res, 404, "Billet introuvable.");
      return;
    }
    const { svg, png } = pay.ticketArtwork(ticket);
    const body = png || Buffer.from(svg);
    res.writeHead(200, {
      "Content-Type": png ? "image/png" : "image/svg+xml",
      "Content-Length": body.length,
      "Cache-Control": "private, max-age=3600",
      "Content-Disposition": `inline; filename="billet-${ticket.reference}.${png ? "png" : "svg"}"`,
    });
    res.end(body);
    return;
  }

  if (pathname === "/api/tickets/preinscription") {
    return send(res, 410, { error: "La pré-réservation n'existe plus : achète ton pass en ligne depuis la billetterie." });
  }

  if (false) {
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

    const userResult = await query("SELECT * FROM users WHERE email = $1 LIMIT 1", [email]);
    const user = userResult.rows[0];
    if (user) {
      try {
        await sendOtp(user, "reset");
      } catch (error) {
        // Même réponse que si le compte n'existait pas : on ne révèle rien.
        console.error("[otp] envoi impossible :", error.message);
      }
    }

    sendJson(res, 200, {
      message:
        "Si un compte existe avec cette adresse, un code pourra être envoyé. Vérifie aussi tes courriers indésirables.",
    });
    return;
  }

  if (pathname === "/api/auth/reset" && req.method === "POST") {
    const body = await readJson(req);
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");
    const passwordConfirm = String(body.passwordConfirm || "");
    const fields = passwordFields(password, passwordConfirm);

    if (!isValidEmail(email)) {
      fields.email = "Saisis une adresse e-mail valide.";
    }
    if (!/^[0-9]{6}$/.test(String(body.code || "").trim())) {
      fields.code = "Saisis le code à 6 chiffres reçu par e-mail.";
    }
    if (Object.keys(fields).length) {
      sendError(res, 422, "Impossible de réinitialiser le mot de passe.", fields);
      return;
    }

    const userResult = await query("SELECT id FROM users WHERE email = $1 LIMIT 1", [email]);
    const user = userResult.rows[0];
    const valid = user ? await checkOtp(email, "reset", body.code) : false;
    if (!user || !valid) {
      sendError(res, 422, "Code invalide ou expiré.", { code: "Code invalide ou expiré." });
      return;
    }

    const client = await getClient();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE users SET password_hash = $1, email_verified = true WHERE id = $2", [
        hashPassword(password),
        user.id,
      ]);
      await client.query("DELETE FROM sessions WHERE user_id = $1", [user.id]);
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
