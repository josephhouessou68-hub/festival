import { chromium } from "playwright";
import ffmpegPath from "ffmpeg-static";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "export");
const rawDir = path.join(outDir, "raw");

const PORT = 4187;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".otf": "font/otf",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".webm": "video/webm"
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(new URL(req.url, `http://127.0.0.1:${PORT}`).pathname);
      let filePath = path.join(root, urlPath === "/" ? "index.html" : urlPath);
      if (!filePath.startsWith(root)) {
        res.writeHead(403).end("Forbidden");
        return;
      }
      fs.stat(filePath, (err, stat) => {
        if (err || !stat.isFile()) {
          res.writeHead(404).end("Not found");
          return;
        }
        res.writeHead(200, {
          "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
          "Cache-Control": "no-store"
        });
        fs.createReadStream(filePath).pipe(res);
      });
    });
    server.listen(PORT, "127.0.0.1", () => resolve(server));
  });
}

function run(cmd, args) {
  execFileSync(cmd, args, { stdio: "inherit" });
}

function ffprobeDuration(file) {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1", file
  ]).toString().trim();
  return Number(out) || 0;
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  fs.rmSync(rawDir, { recursive: true, force: true });
  fs.mkdirSync(rawDir, { recursive: true });

  const server = await startServer();
  const browser = await chromium.launch({ args: ["--font-render-hinting=none"] });
  const url = `http://127.0.0.1:${PORT}/index.html`;

  console.log("→ Capture PNG 2160×2700 (4:5 @2x)");
  const pngContext = await browser.newContext({
    viewport: { width: 1080, height: 1350 },
    deviceScaleFactor: 2,
    reducedMotion: "no-preference"
  });
  const pngPage = await pngContext.newPage();
  await pngPage.goto(url, { waitUntil: "networkidle" });
  await pngPage.evaluate(() => document.fonts.ready);
  await pngPage.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 15000 });
  await pngPage.waitForTimeout(500);
  const dims = await pngPage.evaluate(() => ({
    scrollH: document.documentElement.scrollHeight,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    innerH: window.innerHeight
  }));
  console.log("   layout:", dims);
  await pngPage.screenshot({ path: path.join(outDir, "mad-for-bounce-ticket-4x5@2x.png"), fullPage: false });
  await pngContext.close();

  console.log("→ Enregistrement vidéo 1080×1350 (8 s)");
  const videoContext = await browser.newContext({
    viewport: { width: 1080, height: 1350 },
    deviceScaleFactor: 1,
    reducedMotion: "no-preference",
    recordVideo: { dir: rawDir, size: { width: 1080, height: 1350 } }
  });
  const videoPage = await videoContext.newPage();
  await videoPage.goto(url, { waitUntil: "networkidle" });
  await videoPage.evaluate(() => document.fonts.ready);
  await videoPage.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 15000 });
  await videoPage.waitForTimeout(400);
  await videoPage.evaluate(() => window.posterReplay());
  await videoPage.waitForTimeout(8200);
  const video = videoPage.video();
  await videoContext.close();

  const rawVideo = path.join(rawDir, fs.readdirSync(rawDir).find((f) => f.endsWith(".webm")));
  const duration = ffprobeDuration(rawVideo);
  const start = Math.max(0, duration - 8);
  console.log(`   brut: ${duration.toFixed(2)} s → extrait ${start.toFixed(2)} → 8 s`);

  console.log("→ Encodage MP4 + GIF");
  const mp4 = path.join(outDir, "mad-for-bounce-ticket-8s.mp4");
  run(ffmpegPath, [
    "-y", "-ss", String(start), "-i", rawVideo, "-t", "8",
    "-r", "30", "-c:v", "libx264", "-preset", "slow", "-crf", "19",
    "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart",
    "-an", mp4
  ]);
  const gif = path.join(outDir, "mad-for-bounce-ticket-8s.gif");
  run(ffmpegPath, [
    "-y", "-i", mp4, "-t", "8",
    "-vf", "fps=12,scale=540:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3",
    "-loop", "0", gif
  ]);

  await browser.close();
  server.close();

  const files = ["mad-for-bounce-ticket-4x5@2x.png", "mad-for-bounce-ticket-8s.mp4", "mad-for-bounce-ticket-8s.gif"];
  for (const f of files) {
    const p = path.join(outDir, f);
    console.log(`✓ ${f} — ${(fs.statSync(p).size / 1024 / 1024).toFixed(2)} Mo`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
