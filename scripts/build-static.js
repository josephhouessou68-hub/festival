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

fs.cpSync(path.join(root, "assets"), path.join(out, "assets"), { recursive: true });

console.log(`Build statique : ${pages.length} pages et le dossier assets copiés dans dist/.`);
