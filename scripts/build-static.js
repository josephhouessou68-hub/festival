const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const out = path.join(root, "dist");

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const pages = fs
  .readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
  .map((entry) => entry.name);

pages.forEach((page) => {
  fs.copyFileSync(path.join(root, page), path.join(out, page));
});

const enDir = path.join(root, "en");
if (fs.existsSync(enDir)) {
  fs.cpSync(enDir, path.join(out, "en"), { recursive: true });
}

["robots.txt", "sitemap.xml"].forEach((file) => {
  if (fs.existsSync(path.join(root, file))) {
    fs.copyFileSync(path.join(root, file), path.join(out, file));
  }
});

fs.cpSync(path.join(root, "deck"), path.join(out, "deck"), { recursive: true });
fs.cpSync(path.join(root, "assets"), path.join(out, "assets"), { recursive: true });

console.log(`Build statique : ${pages.length} pages, SEO et assets copiés dans dist/.`);
