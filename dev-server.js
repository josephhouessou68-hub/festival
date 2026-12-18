const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

if (fs.existsSync(path.join(__dirname, ".env"))) {
  process.loadEnvFile(path.join(__dirname, ".env"));
}

const { ensureSchema } = require("./lib/db");
const { getSession } = require("./lib/auth");
const { handleApi } = require("./lib/api");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const NODE_ENV = process.env.NODE_ENV || "development";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
};

const CLEAN_ROUTES = {
  "/": "index.html",
  "/index": "index.html",
  "/programme": "programme.html",
  "/billetterie": "billetterie.html",
  "/infos": "infos.html",
  "/mentions-legales": "mentions-legales.html",
  "/connexion": "connexion.html",
  "/inscription": "inscription.html",
  "/mon-compte": "mon-compte.html",
  "/admin": "admin.html",
  "/reseller": "reseller.html",
  "/mot-de-passe-oublie": "mot-de-passe-oublie.html",
};

const BLOCKED_PREFIXES = [
  "/data/",
  "/node_modules/",
  "/.git/",
  "/lib/",
  "/api/",
  "/scripts/",
  "/poster-ticket/",
];
const BLOCKED_FILES = [
  "/dev-server.js",
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/vercel.json",
  "/docker-compose.yml",
  "/Procfile",
  "/.env",
  "/.gitignore",
];

function isBlocked(pathname) {
  return (
    BLOCKED_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    BLOCKED_FILES.includes(pathname) ||
    pathname.split("/").some((part) => part.startsWith(".env"))
  );
}

const COMPRESSIBLE_EXTS = new Set([".html", ".css", ".js", ".json", ".svg", ".txt", ".xml", ".webmanifest"]);
const compressionCache = new Map();
const COMPRESSION_CACHE_LIMIT = 128;

function pickEncoding(header) {
  if (!header) {
    return null;
  }
  const accepted = String(header)
    .toLowerCase()
    .split(",")
    .map((part) => {
      const [name, ...params] = part.trim().split(";");
      let q = 1;
      for (const param of params) {
        const match = /^\s*q=([0-9.]+)\s*$/.exec(param);
        if (match) {
          q = Number(match[1]);
        }
      }
      return { name: name.trim(), q };
    })
    .filter((entry) => entry.name && entry.q > 0);
  if (accepted.some((entry) => entry.name === "br")) {
    return "br";
  }
  if (accepted.some((entry) => entry.name === "gzip" || entry.name === "*")) {
    return "gzip";
  }
  return null;
}

function compressedFile(filePath, stat, encoding) {
  const key = `${filePath}|${stat.mtimeMs}|${stat.size}|${encoding}`;
  const cached = compressionCache.get(key);
  if (cached) {
    return cached;
  }
  const source = fs.readFileSync(filePath);
  const buffer =
    encoding === "br"
      ? zlib.brotliCompressSync(source, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
      : zlib.gzipSync(source, { level: 6 });
  if (compressionCache.size >= COMPRESSION_CACHE_LIMIT) {
    compressionCache.delete(compressionCache.keys().next().value);
  }
  compressionCache.set(key, buffer);
  return buffer;
}

function serveFile(req, res, filePath, options = {}) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (error) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Page introuvable.");
    return;
  }

  if (!stat.isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Page introuvable.");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const type = MIME_TYPES[ext] || "application/octet-stream";
  const isHtml = ext === ".html";
  let cacheControl = "no-cache";
  if (NODE_ENV === "production" && !isHtml) {
    cacheControl = options.versioned
      ? "public, max-age=31536000, immutable"
      : "public, max-age=604800, stale-while-revalidate=86400";
  }
  const compressible = COMPRESSIBLE_EXTS.has(ext) && stat.size >= 1024;
  const headers = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
  };
  if (compressible) {
    headers.Vary = "Accept-Encoding";
  }

  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Number(match[2]) : stat.size - 1;
      if (start <= end && start < stat.size) {
        const safeEnd = Math.min(end, stat.size - 1);
        res.writeHead(206, {
          ...headers,
          "Content-Range": `bytes ${start}-${safeEnd}/${stat.size}`,
          "Content-Length": safeEnd - start + 1,
        });
        fs.createReadStream(filePath, { start, end: safeEnd }).pipe(res);
        return;
      }
      res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
      res.end();
      return;
    }
  }

  const encoding = compressible ? pickEncoding(req.headers["accept-encoding"]) : null;
  if (encoding) {
    const buffer = compressedFile(filePath, stat, encoding);
    res.writeHead(200, {
      ...headers,
      "Content-Encoding": encoding,
      "Content-Length": buffer.length,
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    res.end(buffer);
    return;
  }

  res.writeHead(200, { ...headers, "Content-Length": stat.size });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

const PAGE_FILES = { fr: { "": "index.html", lineup: "programme.html", tickets: "billetterie.html", info: "infos.html", legal: "mentions-legales.html" }, en: { "": "en/index.html", lineup: "en/lineup.html", tickets: "en/tickets.html", info: "en/info.html", legal: "en/legal.html" } };

function resolvePage(pathname) {
  const m = pathname.match(/^\/(fr|en)(?:\/(lineup|tickets|info|legal))?(?:\/[A-Za-z]{2})?\/?$/) || pathname.match(/^\/(fr|en)\/()[A-Za-z]{2}\/?$/);
  if (m) {
    return PAGE_FILES[m[1]][m[2] || ""];
  }
  if (CLEAN_ROUTES[pathname]) {
    return CLEAN_ROUTES[pathname];
  }
  if (pathname.endsWith(".html")) {
    return pathname.slice(1);
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = decodeURIComponent(url.pathname);

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; media-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'"
  );

  try {
    if (pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD" });
      res.end("Méthode non autorisée.");
      return;
    }

    const pageKey = pathname.replace(/\/+$/, "") || "/";
    const protectedPage = pageKey === "/mon-compte" || pathname === "/mon-compte.html";
    if (protectedPage && !(await getSession(req))) {
      const next = encodeURIComponent("/mon-compte");
      res.writeHead(302, { Location: `/connexion?next=${next}` });
      res.end();
      return;
    }

    const loggedInPage =
      pageKey === "/connexion" ||
      pageKey === "/inscription" ||
      pathname === "/connexion.html" ||
      pathname === "/inscription.html";
    if (loggedInPage && (await getSession(req))) {
      res.writeHead(302, { Location: "/mon-compte" });
      res.end();
      return;
    }

    const pageFile = resolvePage(pageKey) || (pathname.endsWith(".html") ? pathname.slice(1) : null);
    if (pageFile) {
      serveFile(req, res, path.join(ROOT, pageFile), { versioned: url.searchParams.has("v") });
      return;
    }

    if (isBlocked(pathname)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Page introuvable.");
      return;
    }

    const filePath = path.resolve(ROOT, `.${pathname}`);
    if (!filePath.startsWith(ROOT + path.sep)) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Accès refusé.");
      return;
    }
    serveFile(req, res, filePath, { versioned: url.searchParams.has("v") });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      res.writeHead(error.status || 500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(error.status ? error.message : "Erreur interne du serveur.");
    } else {
      res.end();
    }
  }
});

// La base peut être injoignable (hors ligne, DNS) : on démarre quand même pour que les pages statiques restent testables.
ensureSchema()
  .catch((error) => {
    console.error("⚠ PostgreSQL injoignable (compte, billets et paiement indisponibles) :", error.message);
  })
  .then(() => {
    server.listen(PORT, HOST, () => {
      console.log(`Mad for Bounce — espace festivalier : http://localhost:${PORT}`);
      console.log(`Environnement : ${NODE_ENV}`);
    });
  });
