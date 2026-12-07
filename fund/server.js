const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const { handleApi, VERSION } = require("./lib/api");
const { authRequired, isAuthenticated, isPublicApi } = require("./lib/auth");
const { close: closeDb } = require("./lib/db");

const PORT = Number(process.env.PORT || 3100);
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'",
};

function sendText(res, status, body, contentType = "text/plain; charset=utf-8", headers = {}) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Content-Length": Buffer.byteLength(body),
    ...SECURITY_HEADERS,
    ...headers,
  });
  res.end(body);
}

function sendJsonError(res, status, message) {
  const body = JSON.stringify({ error: message });
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    ...SECURITY_HEADERS,
  });
  res.end(body);
}

function serveStatic(req, res, pathname) {
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");

  if (relative.split("/").some((part) => part.startsWith("."))) {
    sendText(res, 404, "Introuvable.");
    return;
  }

  const filePath = path.resolve(PUBLIC_DIR, relative);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`) && filePath !== path.join(PUBLIC_DIR, "index.html")) {
    sendText(res, 403, "Acces refuse.");
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      if (!path.extname(relative)) {
        const indexPath = path.join(PUBLIC_DIR, "index.html");
        const body = fs.readFileSync(indexPath);
        sendText(res, 200, body, MIME_TYPES[".html"], { "Cache-Control": "no-cache" });
        return;
      }
      sendText(res, 404, "Introuvable.");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[extension] || "application/octet-stream";
    const cacheControl = relative.startsWith("fonts/")
      ? "public, max-age=604800"
      : "no-cache";

    if (req.method === "HEAD") {
      res.writeHead(200, {
        "Content-Type": contentType,
        "Content-Length": stats.size,
        "Cache-Control": cacheControl,
        ...SECURITY_HEADERS,
      });
      res.end();
      return;
    }

    fs.readFile(filePath, (readError, body) => {
      if (readError) {
        sendText(res, 500, "Erreur de lecture du fichier.");
        return;
      }
      sendText(res, 200, body, contentType, { "Cache-Control": cacheControl });
    });
  });
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  } catch (error) {
    sendText(res, 400, "Requete invalide.");
    return;
  }

  res.setHeader("X-Powered-By", `mfb-fund-ops/${VERSION}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      Allow: "GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS",
      ...SECURITY_HEADERS,
    });
    res.end();
    return;
  }

  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    if (authRequired() && !isPublicApi(url.pathname) && !isAuthenticated(req)) {
      sendJsonError(res, 401, "Authentification requise.");
      return;
    }
    handleApi(req, res, url);
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    sendText(res, 405, "Methode non autorisee.");
    return;
  }

  serveStatic(req, res, url.pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`MFB Fund Ops ${VERSION}`);
  console.log(`http://${HOST}:${PORT}`);
  console.log(
    authRequired()
      ? "Protection par mot de passe active."
      : "Sans mot de passe (local uniquement recommande)."
  );
  if (process.env.BOT_WORKER === "1") {
    require("./lib/bot").startWorker();
  }
});

function shutdown(signal) {
  console.log(`\n${signal} recu, arret...`);
  try {
    require("./lib/bot").stopWorker();
  } catch (error) {
    // worker non demarre
  }
  server.close(() => {
    try {
      closeDb();
    } catch (error) {
      console.error("Erreur fermeture base :", error);
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
