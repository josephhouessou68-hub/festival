// PDF du billet : une seule page courte (15 × 9 cm), fond noir, aux couleurs de l'e-mail.
// Texte et QR code sont dessinés en vectoriel : le fichier reste léger (quelques dizaines de Ko).
const fs = require("node:fs");
const path = require("node:path");
const QRCode = require("qrcode");
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");

const MM = 72 / 25.4; // points PDF par millimètre
const W = 150 * MM;
const H = 92 * MM;
const BANNER_FILE = path.join(__dirname, "..", "assets", "img", "mail-banner.png");

const GOLD = rgb(0.957, 0.776, 0.239);
const WHITE = rgb(1, 1, 1);
const GREY = rgb(0.663, 0.651, 0.722);
const LINE = rgb(0.176, 0.165, 0.231);

function fit(font, text, size, maxWidth) {
  let out = String(text);
  while (out.length > 1 && font.widthOfTextAtSize(out, size) > maxWidth) out = out.slice(0, -1);
  return out === String(text) ? out : `${out.trimEnd()}…`;
}

async function ticketPdf(_png, { reference, type, holder, qrText }) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Billet ${type} — Mad For Bounce ${reference}`);
  doc.setAuthor("Mad For Bounce");
  doc.setSubject("Billet du festival Mad For Bounce, 21 et 22 août 2027, Cotonou");
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const mono = await doc.embedFont(StandardFonts.CourierBold);
  const page = doc.addPage([W, H]);

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(0, 0, 0) });

  const banner = await doc.embedPng(fs.readFileSync(BANNER_FILE));
  const bannerH = W * (banner.height / banner.width);
  page.drawImage(banner, { x: 0, y: H - bannerH, width: W, height: bannerH });

  const bodyTop = H - bannerH;
  const pad = 10 * MM;

  // QR code blanc sur tuile arrondie, à droite
  const qr = QRCode.create(String(qrText || reference), { errorCorrectionLevel: "M" });
  const count = qr.modules.size;
  const tile = 32 * MM;
  const tileX = W - pad - tile;
  const tileY = 11 * MM + (bodyTop - 11 * MM - 4 * MM - tile) / 2;
  page.drawRectangle({ x: tileX, y: tileY, width: tile, height: tile, color: WHITE, borderRadius: 3 * MM });
  const inner = tile - 6 * MM;
  const cell = inner / count;
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.modules.data[row * count + col]) continue;
      page.drawRectangle({
        x: tileX + 3 * MM + col * cell,
        y: tileY + tile - 3 * MM - (row + 1) * cell,
        width: cell + 0.2,
        height: cell + 0.2,
        color: rgb(0, 0, 0),
      });
    }
  }

  // Texte à gauche
  const textW = tileX - pad - 6 * MM;
  let y = bodyTop - 10 * MM;
  page.drawText(`PASS ${String(type).toUpperCase()}  ·  2 JOURS`, { x: pad, y, size: 8, font: bold, color: GOLD });
  y -= 9 * MM;
  const name = holder ? fit(bold, holder, 17, textW) : "E-billet nominatif";
  page.drawText(name, { x: pad, y, size: 17, font: bold, color: WHITE });
  y -= 6.5 * MM;
  page.drawText("21 & 22 août 2027  ·  Cotonou, Bénin", { x: pad, y, size: 9, font: regular, color: GREY });
  y -= 4 * MM;
  page.drawLine({ start: { x: pad, y }, end: { x: pad + textW, y }, thickness: 0.5, color: LINE, dashArray: [2, 2] });
  y -= 6 * MM;
  page.drawText("RÉFÉRENCE", { x: pad, y, size: 6.5, font: bold, color: GREY });
  y -= 5.5 * MM;
  page.drawText(reference, { x: pad, y, size: 14, font: mono, color: WHITE });

  page.drawText("Billet nominatif : un seul scan par jour.", { x: pad, y: 6 * MM, size: 6.5, font: regular, color: GREY });
  page.drawText("madforbounce.xyz", { x: tileX + tile - regular.widthOfTextAtSize("madforbounce.xyz", 6.5), y: 6 * MM, size: 6.5, font: regular, color: GREY });

  return Buffer.from(await doc.save());
}

module.exports = { ticketPdf };
