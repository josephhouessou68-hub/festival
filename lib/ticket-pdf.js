// PDF du billet : une page au format du billet (15 × 5 cm), prête à imprimer ou à présenter sur téléphone.
const { PDFDocument } = require("pdf-lib");

const CM = 28.3465; // points PDF par centimètre

async function ticketPdf(png, { reference, type }) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Billet ${type} — Mad For Bounce ${reference}`);
  doc.setAuthor("Mad For Bounce");
  doc.setSubject("Billet du festival Mad For Bounce, 21 et 22 août 2027, Cotonou");
  const image = await doc.embedPng(png);
  const page = doc.addPage([15 * CM, 5 * CM]);
  page.drawImage(image, { x: 0, y: 0, width: 15 * CM, height: 5 * CM });
  return Buffer.from(await doc.save());
}

module.exports = { ticketPdf };
