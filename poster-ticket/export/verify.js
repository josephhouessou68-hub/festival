import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "export");
const PORT = 4188;
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".otf": "font/otf", ".ttf": "font/ttf"
};

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, `http://127.0.0.1:${PORT}`).pathname);
  const file = path.join(root, p === "/" ? "index.html" : p);
  if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end("Not found"); return;
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

const browser = await chromium.launch({ args: ["--font-render-hinting=none"] });
const url = `http://127.0.0.1:${PORT}/index.html`;
const cases = [
  { name: "mobile-390", width: 390, height: 844, dsf: 2 },
  { name: "desktop-1440", width: 1440, height: 900, dsf: 1 },
  { name: "tablet-768", width: 768, height: 1024, dsf: 1 },
  { name: "export-1080", width: 1080, height: 1350, dsf: 1 }
];

for (const c of cases) {
  const context = await browser.newContext({
    viewport: { width: c.width, height: c.height }, deviceScaleFactor: c.dsf
  });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 15000 });
  await page.waitForTimeout(500);

  const data = await page.evaluate(() => {
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), bottom: +r.bottom.toFixed(1) };
    };
    const overflow = [];
    document.querySelectorAll("body *").forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.position === "fixed" || cs.position === "absolute") return;
      if (cs.display === "none" || cs.visibility === "hidden") return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > innerWidth + 1 || r.left < -1) {
        overflow.push({ tag: el.tagName, cls: (el.className || "").toString().slice(0, 60), left: +r.left.toFixed(1), right: +r.right.toFixed(1) });
      }
    });
    const clipped = [];
    document.querySelectorAll(".title__line,.fact dd,.ticket__date,.prices li,.barcode p,.stub__foot,.topbar,.slogan,.micro").forEach((el) => {
      if (el.scrollWidth > el.clientWidth + 1) clipped.push({ cls: (el.className || "").toString().slice(0, 50), sw: el.scrollWidth, cw: el.clientWidth });
    });
    const overlap = (a, b) => {
      if (!a || !b) return false;
      return !(a.bottom <= b.y + 0.5 || b.bottom <= a.y + 0.5 || (a.x + a.w) <= b.x + 0.5 || (b.x + b.w) <= a.x + 0.5);
    };
    const intro = rect(".intro");
    const ticket = rect(".ticket");
    const title = rect(".title");
    const facts = rect(".facts");
    const actions = rect(".actions");
    const capt = rect(".ticket-caption");
    return {
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      innerW: innerWidth, innerH: innerHeight,
      rects: { intro, ticket, title, facts, actions, capt, topbar: rect(".topbar"), eyebrow: rect(".eyebrow"), slogan: rect(".slogan"), button: rect(".btn") },
      overlapTitleTopbar: overlap(title, rect(".topbar")),
      overlapFactsActions: overlap(facts, actions),
      overflow,
      clipped,
      fonts: {
        funnel: document.fonts.check("40px Funnel"),
        inter: document.fonts.check("16px Inter"),
        titleFamily: getComputedStyle(document.querySelector(".title")).fontFamily,
        bodyFamily: getComputedStyle(document.body).fontFamily
      },
      reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
      horizScroll: document.documentElement.scrollWidth > innerWidth
    };
  });

  console.log(`\n=== ${c.name} (${c.width}×${c.height}) ===`);
  console.log(JSON.stringify(data, null, 2));
  console.log("console errors:", errors.length ? errors : "none");
  await page.screenshot({ path: path.join(outDir, `preview-${c.name}.png`), fullPage: c.name.startsWith("mobile") });
  await context.close();
}

const rmContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
const rmPage = await rmContext.newPage();
await rmPage.goto(url, { waitUntil: "networkidle" });
await rmPage.waitForTimeout(700);
const rm = await rmPage.evaluate(() => {
  const els = [".title", ".eyebrow", ".fact", ".ticket", ".btn", ".ticket-caption"];
  return {
    ready: document.documentElement.dataset.ready,
    preload: document.body.classList.contains("preload"),
    opacity: Object.fromEntries(els.map((s) => [s, getComputedStyle(document.querySelector(s)).opacity])),
    longestAnim: Math.max(...Array.from(document.querySelectorAll("*")).map((el) => {
      const cs = getComputedStyle(el);
      return Math.max(parseFloat(cs.animationDuration) || 0, parseFloat(cs.transitionDuration) || 0);
    }))
  };
});
console.log("\n=== reduced motion ===");
console.log(JSON.stringify(rm, null, 2));
await rmContext.close();

await browser.close();
server.close();
