// Prix internationaux : FCFA -> devise (taux en direct, repli fixe) x coefficient de zone, arrondi propre.
// Le navigateur n'envoie jamais de montant : le serveur recalcule toujours.
const { TIERS, formatPrice } = require("./catalog");
const { countryOf, isFrAfrica, zoneOf, currencyOf } = require("./geo");

const FALLBACK = { USD: 600, EUR: 655.957, GBP: 760 }; // FCFA pour 1 unité de devise
const ZONE_FACTOR = { high: 1.3, mid: 1.1, low: 0.9 };
const SYMBOL = { USD: "$", EUR: "€", GBP: "£" };
let cache = { at: 0, rates: null };

async function rates() {
  if (cache.rates && Date.now() - cache.at < 6 * 3600 * 1000) return cache.rates;
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/XOF", { signal: AbortSignal.timeout(2500) });
    const data = await response.json();
    const r = data && data.rates;
    if (r && r.USD && r.EUR && r.GBP) {
      cache = { at: Date.now(), rates: { USD: 1 / r.USD, EUR: 1 / r.EUR, GBP: 1 / r.GBP } };
      return cache.rates;
    }
  } catch { /* repli */ }
  cache = { at: Date.now() - 5 * 3600 * 1000, rates: FALLBACK }; // on réessaie dans 1 h
  return FALLBACK;
}

const nice = (value) => (value < 100 ? Math.round(value) : value < 1000 ? Math.round(value / 5) * 5 : Math.round(value / 25) * 25);
const money = (units, currency) => `${SYMBOL[currency]}${units.toLocaleString("en-US")}`;

// Marché pour une requête : lang "en" hors Afrique francophone = international (carte), sinon FCFA.
function marketOf(req, lang) {
  const country = countryOf(req) || (lang === "en" ? "US" : "BJ");
  return { country, international: lang === "en" && !isFrAfrica(country) };
}

async function quote(tier, country) {
  const currency = currencyOf(country);
  const rate = (await rates())[currency];
  const units = nice((tier.price / rate) * ZONE_FACTOR[zoneOf(country)]);
  return { currency, units, minor: units * 100, label: money(units, currency) };
}

async function catalog(country) {
  const out = {};
  for (const tier of Object.values(TIERS)) out[tier.id] = await quote(tier, country);
  return out;
}

const fcfa = (tier) => ({ currency: "XOF", units: tier.price, minor: tier.price, label: formatPrice(tier.price) });

module.exports = { marketOf, quote, catalog, fcfa, money };
