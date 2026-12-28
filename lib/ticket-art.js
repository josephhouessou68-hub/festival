// Billet Mad For Bounce (modèle retenu : 15 x 5 cm, 4 versions) généré en SVG, puis converti en PNG.
// Repère : 1 em du modèle HTML = 30 unités (billet = 1500 x 500). Police : Acme. QR : modules vectoriels.

const fs = require("node:fs");
const path = require("node:path");
const QRCode = require("qrcode");

const W = 1500;
const H = 500;
const STUB_X = 1170; // largeur de la souche : 330

const EVENT = {
  name: "Mad For Bounce",
  subtitle: "Festival afro-urbain",
  year: "2027",
  dates: "21 & 22 août",
  access: "2 jours",
  place: "Cotonou · Bénin",
};

const THEMES = {
  standard: {
    label: "Standard", code: "STD", tag: "E-billet nominatif",
    decoA: "#ffe08a", decoB: "#05403f", accent: "#fff3c4",
    stops: [["0", "#ffb347"], ["0.38", "#ff7a2f"], ["0.76", "#16a79a"], ["1", "#0b6e6a"]],
  },
  premium: {
    label: "Premium", code: "PRM", tag: "E-billet nominatif",
    decoA: "#ffd0e6", decoB: "#2b1170", accent: "#ffe0f0",
    stops: [["0", "#ff8a5c"], ["0.4", "#ff4f9a"], ["0.8", "#8a3df0"], ["1", "#4b2bd6"]],
  },
  vip: {
    label: "VIP", code: "VIP", tag: "E-billet nominatif",
    decoA: "#f2c94c", decoB: "#050a2e", accent: "#f6d56a",
    stops: [["0", "#0a0f3d"], ["0.5", "#1b2a8f"], ["1", "#3a63e0"]],
  },
  salon: {
    label: "Salon", code: "SLN", tag: "Édition limitée",
    decoA: "#f2c94c", decoB: "#000000", accent: "#f6d56a",
    stops: [["0", "#050505"], ["0.45", "#1a1405"], ["0.8", "#7a5a12"], ["1", "#d4a72c"]],
  },
};

const FONT_FILE = path.join(__dirname, "..", "assets", "fonts", "Acme-Regular.ttf");
const LOGO_FILE = path.join(__dirname, "..", "assets", "img", "logo-ticket.png");

let logoDataUri = null;
function logoUri() {
  if (!logoDataUri) {
    logoDataUri = `data:image/png;base64,${fs.readFileSync(LOGO_FILE).toString("base64")}`;
  }
  return logoDataUri;
}

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function f(n) {
  return Number(n).toFixed(1);
}

function up(value) {
  return String(value == null ? "" : value).toLocaleUpperCase("fr-FR");
}

function qrPath(text, size, originX, originY) {
  const qr = QRCode.create(String(text), { errorCorrectionLevel: "M" });
  const count = qr.modules.size;
  const data = qr.modules.data;
  const cell = size / count;
  let d = "";
  for (let row = 0; row < count; row += 1) {
    let col = 0;
    while (col < count) {
      if (data[row * count + col]) {
        let end = col;
        while (end < count && data[row * count + end]) {
          end += 1;
        }
        d += `M${f(originX + col * cell)} ${f(originY + row * cell)}h${f((end - col) * cell)}v${f(cell)}h${f(-(end - col) * cell)}z`;
        col = end;
      } else {
        col += 1;
      }
    }
  }
  return d;
}

// Motif décoratif (notes de musique + cercles) du modèle.
const DECO_SYMBOL = `
  <g id="deco" stroke-linecap="round" stroke-miterlimit="10">
    <g fill="none" stroke-width="16">
      <circle cx="200" cy="200" r="180" stroke-dasharray="50 30 30 30 10 30"/>
      <circle cx="200" cy="200" r="155" stroke-dasharray="30 30 80 30"/>
    </g>
    <g stroke="none">
      <path d="M208.46,201.7l92.48-18.34v46.07c-17.68-12.89-46.22-1.07-48.89,21.25c-5.67,47.32,66.49,48.79,62.97,1.67v-0.09V133.67c0-5.02-4.59-8.79-9.51-7.81L200.8,146.61c-3.73,0.74-6.42,4.01-6.42,7.81V257.6c-18.87-13.62-48.26,0.4-49.21,24c-2.77,40.84,58.76,46.13,63.28,5.97 M178.58,301.45c-22.96,2.22-26.45-32.54-3.61-35.03C197.94,264.22,201.41,298.95,178.58,301.45z M285.19,273.27c-23.01,2.27-26.51-32.57-3.62-35.03C304.48,236.09,307.97,270.73,285.19,273.27z M300.94,169.01l-92.48,18.33v-27.89l92.48-18.33V169.01z"/>
      <path d="M160.85,129.1c-7.72-8.47-21.73-16.14-24.14-25.03c-0.84-3.06-3.61-5.19-6.78-5.19c-4.18-0.39-7.96,2.77-7.93,7.04c0,0,0,96.89,0,96.89c-18.87-13.64-48.29,0.42-49.21,24.03c-2.73,40.82,58.59,45.96,63.1,5.82h0.2V129.89c1.36-6.05,11.52,6.88,14.81,9.17c7.39,7.38,7.49,16.67,7.3,27.65c-0.07,3.93,3.1,7.16,7.04,7.16C179.69,173.51,170.55,136.05,160.85,129.1z M102.63,246.66c-22.85-2.44-19.44-37.23,3.55-35.03C129,214.1,125.57,248.82,102.63,246.66z"/>
    </g>
  </g>`;

function gradient(id, stops) {
  // CSS « 135deg » sur un rectangle 1500 x 500.
  const body = stops.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`).join("");
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="250" y1="-250" x2="1250" y2="750">${body}</linearGradient>`;
}

const SAND_FILTER = `
  <filter id="sand" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="4" stitchTiles="stitch"/>
    <feColorMatrix values="0 0 0 0 1  0 0 0 0 .95  0 0 0 0 .8  0 0 0 1.6 -.62"/>
  </filter>`;

// options : tier, holder, reference, number, total, qrText, bare (fond seul : dégradé et motifs, sans textes ni QR)
function renderTicketSvg(options = {}) {
  const tierId = THEMES[options.tier] ? options.tier : "standard";
  const t = THEMES[tierId];
  const reference = options.reference || "MDF-XXXXX";
  const holder = up(options.holder || "Prénom Nom").slice(0, 22);
  const qrText = options.qrText || `${reference}-${t.code}`;
  const tag =
    tierId === "salon"
      ? `Édition limitée · ${options.number ? `N° ${String(options.number).padStart(3, "0")} / ` : ""}${options.total || 100}${options.number ? "" : " exemplaires"}`
      : t.tag;

  const gx = 396; // début de la colonne d'informations
  const gw = 729; // largeur de la colonne d'informations
  const c1 = gw / 3.5; // 1fr
  const rowTop = 236;
  const rowH = 66;
  const label = (x, y, text) =>
    `<text x="${f(x)}" y="${f(y)}" font-size="15" letter-spacing="3.75" fill="${t.accent}">${esc(up(text))}</text>`;
  const value = (x, y, text, size = 28.5) =>
    `<text x="${f(x)}" y="${f(y)}" font-size="${size}" letter-spacing="0.6" fill="#fff">${esc(up(text))}</text>`;
  const line = (x1, y1, x2, y2) =>
    `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#fff" stroke-opacity=".55" stroke-width="1.8"/>`;

  const pillText = up(t.label);
  const pillW = Math.round(pillText.length * 19.5 + 50);
  const pillH = 48;
  const stubCx = STUB_X + 165;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Acme, sans-serif" role="img" aria-label="Billet ${esc(t.label)} ${esc(EVENT.name)}">
  <defs>
    ${gradient("bg", t.stops)}
    <linearGradient id="stub" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>
    <clipPath id="card"><rect width="${W}" height="${H}" rx="18"/></clipPath>
    ${SAND_FILTER}
    ${DECO_SYMBOL}
  </defs>

  <g clip-path="url(#card)">
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <rect width="${W}" height="${H}" filter="url(#sand)" opacity=".4"/>

    <g opacity=".15">
      <g transform="translate(0 -500) scale(3.75)" fill="${t.decoA}" stroke="${t.decoA}"><use xlink:href="#deco"/></g>
      <g transform="translate(750 -250) scale(3.75)" fill="${t.decoB}" stroke="${t.decoB}"><use xlink:href="#deco"/></g>
    </g>

    <!--details-->
    <image x="45" y="92.5" width="315" height="315" xlink:href="${logoUri()}"/>

    <text x="${gx}" y="112" font-size="18.6" letter-spacing="6.5" fill="${t.accent}">${esc(up(EVENT.subtitle))}</text>
    <text x="${gx}" y="180" font-size="69" letter-spacing="0.7" fill="#fff">${esc(up(EVENT.name))}</text>
    <text x="${gx}" y="214" font-size="28.5" letter-spacing="2.3" fill="#fff">${esc(up(`Accès ${t.label} · ${EVENT.year}`))}</text>

    <rect x="${gx}" y="${rowTop}" width="${gw}" height="${rowH * 2}" rx="12" fill="#000" fill-opacity=".14" stroke="#fff" stroke-opacity=".9" stroke-width="2.4"/>
    ${line(gx + c1, rowTop, gx + c1, rowTop + rowH)}
    ${line(gx + 2 * c1, rowTop, gx + 2 * c1, rowTop + 2 * rowH)}
    ${line(gx, rowTop + rowH, gx + gw, rowTop + rowH)}
    ${label(gx + 18, rowTop + 22, "Pass")}${value(gx + 18, rowTop + 52, t.label)}
    ${label(gx + c1 + 18, rowTop + 22, "Accès")}${value(gx + c1 + 18, rowTop + 52, EVENT.access)}
    ${label(gx + 2 * c1 + 18, rowTop + 22, "Dates")}${value(gx + 2 * c1 + 18, rowTop + 52, EVENT.dates)}
    ${label(gx + 18, rowTop + rowH + 22, "Titulaire")}${value(gx + 18, rowTop + rowH + 54, holder, 33)}
    ${label(gx + 2 * c1 + 18, rowTop + rowH + 22, "Référence")}${value(gx + 2 * c1 + 18, rowTop + rowH + 52, reference)}

    <text x="${gx}" y="399" font-size="18" letter-spacing="3.6" fill="${t.accent}">${esc(up(tag))}</text>
    <text x="${gx + gw}" y="399" font-size="18" letter-spacing="3.6" fill="#fff" text-anchor="end">${esc(up(EVENT.place))}</text>

    <rect x="${STUB_X}" y="0" width="${W - STUB_X}" height="${H}" fill="url(#stub)"/>
    <line x1="${STUB_X}" y1="0" x2="${STUB_X}" y2="${H}" stroke="#fff" stroke-opacity=".9" stroke-width="2.4" stroke-dasharray="9 7"/>
    <rect x="${stubCx - pillW / 2}" y="80" width="${pillW}" height="${pillH}" rx="24" fill="#fff"/>
    <text x="${stubCx}" y="113" font-size="31.5" letter-spacing="2.5" text-anchor="middle" fill="#111">${esc(pillText)}</text>
    <rect x="${stubCx - 106.5}" y="142" width="213" height="213" rx="9" fill="#fff"/>
    ${
      options.pending
        ? `<text x="${stubCx}" y="238" font-size="26" letter-spacing="1.5" text-anchor="middle" fill="#111">EN ATTENTE</text>
    <text x="${stubCx}" y="272" font-size="26" letter-spacing="1.5" text-anchor="middle" fill="#111">DE PAIEMENT</text>
    <text x="${stubCx}" y="306" font-size="14" letter-spacing="1.5" text-anchor="middle" fill="#666">QR APRÈS PAIEMENT</text>`
        : `<path d="${qrPath(qrText, 192, stubCx - 96, 152.5)}" fill="#000"/>`
    }
    <text x="${stubCx}" y="386" font-size="18.6" letter-spacing="2.2" text-anchor="middle" fill="#fff">${esc(reference)}</text>
    <text x="${stubCx}" y="418" font-size="15" letter-spacing="4.2" text-anchor="middle" fill="${t.accent}">${esc(up("Scanner à l'entrée"))}</text>
    <!--/details-->
  </g>
</svg>`;
  return options.bare ? svg.replace(/<!--details-->[\s\S]*<!--\/details-->/, "") : svg;
}

// Bandeau d'en-tête des e-mails (1200 x 300) : noir et bleu nuit avec accents or, distinct des couleurs des billets.
const BANNER_THEME = {
  decoA: "#f4c63d", decoB: "#1b2aa8", accent: "#f4c63d",
  stops: [["0", "#000000"], ["0.45", "#0b1038"], ["0.8", "#1b2aa8"], ["1", "#3550e8"]],
};

function renderBannerSvg() {
  const t = BANNER_THEME;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1200 300" width="1200" height="300" font-family="Acme, sans-serif">
  <defs>
    <linearGradient id="bg" gradientUnits="userSpaceOnUse" x1="450" y1="-150" x2="750" y2="450">${t.stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>
    ${SAND_FILTER}
    ${DECO_SYMBOL}
  </defs>
  <rect width="1200" height="300" fill="url(#bg)"/>
  <rect width="1200" height="300" filter="url(#sand)" opacity=".4"/>
  <g opacity=".15">
    <g transform="translate(-60 -300) scale(3)" fill="${t.decoA}" stroke="${t.decoA}"><use xlink:href="#deco"/></g>
    <g transform="translate(700 -160) scale(3)" fill="${t.decoB}" stroke="${t.decoB}"><use xlink:href="#deco"/></g>
  </g>
  <image x="60" y="30" width="240" height="240" xlink:href="${logoUri()}"/>
  <text x="340" y="112" font-size="26" letter-spacing="9" fill="${t.accent}">${esc(up(EVENT.subtitle))}</text>
  <text x="340" y="190" font-size="92" letter-spacing="1" fill="#fff">${esc(up(EVENT.name))}</text>
  <text x="340" y="238" font-size="28" letter-spacing="5" fill="#fff">${esc(up(`${EVENT.place} · ${EVENT.year}`))}</text>
</svg>`;
}

// Convertit en PNG (e-mails, téléchargement). Renvoie null si le module natif est absent.
function svgToPng(svg, width = 1500) {
  try {
    const { Resvg } = require("@resvg/resvg-js");
    const resvg = new Resvg(svg, {
      fitTo: { mode: "width", value: width },
      font: { fontFiles: [FONT_FILE], loadSystemFonts: false, defaultFontFamily: "Acme" },
    });
    return resvg.render().asPng();
  } catch (error) {
    console.error("[ticket] conversion PNG indisponible :", error.message);
    return null;
  }
}

module.exports = { EVENT, THEMES, renderTicketSvg, renderBannerSvg, svgToPng };
