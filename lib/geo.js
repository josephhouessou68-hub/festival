// Marché selon le pays du visiteur (en-tête Vercel x-vercel-ip-country).
// Afrique francophone : version de base en FCFA (SebPay). Autres pays : version internationale.
const FR_AFRICA = new Set(["BJ", "TG", "BF", "CI", "SN", "ML", "NE", "GN", "GW", "CM", "GA", "CG", "CD", "TD", "CF", "GQ", "DJ", "KM", "MG", "BI", "RW", "MR", "MA", "DZ", "TN", "CV", "SC", "MU"]);

// Niveau de vie / pouvoir d'achat : coefficient appliqué au prix converti.
const HIGH = new Set(["US", "CA", "GB", "IE", "FR", "DE", "NL", "BE", "LU", "CH", "AT", "DK", "SE", "NO", "FI", "IS", "AU", "NZ", "JP", "SG", "AE", "QA", "KW", "IL", "KR"]);
const MID = new Set(["ES", "IT", "PT", "GR", "CZ", "PL", "HU", "SK", "SI", "EE", "LV", "LT", "HR", "SA", "BH", "OM", "CL", "UY", "PA", "CR", "MY", "TR", "BR", "MX", "AR", "ZA", "CN", "CY", "MT"]);
const EURO = new Set(["FR", "DE", "NL", "BE", "LU", "AT", "FI", "IE", "ES", "IT", "PT", "GR", "SK", "SI", "EE", "LV", "LT", "HR", "CY", "MT"]);

function countryOf(req) {
  const header = String(req.headers["x-vercel-ip-country"] || req.headers["cf-ipcountry"] || "").toUpperCase();
  return /^[A-Z]{2}$/.test(header) ? header : "";
}

const isFrAfrica = (country) => FR_AFRICA.has(country);
const zoneOf = (country) => (HIGH.has(country) ? "high" : MID.has(country) ? "mid" : "low");
const currencyOf = (country) => (EURO.has(country) ? "EUR" : country === "GB" ? "GBP" : "USD");

module.exports = { countryOf, isFrAfrica, zoneOf, currencyOf };
