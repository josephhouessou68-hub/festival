// Catalogue des pass. Source unique des prix : le navigateur n'envoie jamais le montant.
// Prix en FCFA par pass. `cap` = nombre maximum d'exemplaires vendables (null = illimité).

const TIERS = {
  standard: { id: "standard", name: "Standard", price: 10000, cap: null },
  premium: { id: "premium", name: "Premium", price: 35000, cap: null },
  vip: { id: "vip", name: "VIP", price: 50000, cap: null },
  salon: { id: "salon", name: "Pass Salon", price: 750000, cap: 100 },
};

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
}

// Retrouve une catégorie depuis son nom (« Standard », « Pass Salon »…) ou son id.
function findTier(value) {
  const wanted = normalize(value);
  return (
    Object.values(TIERS).find(
      (tier) => normalize(tier.name) === wanted || tier.id === wanted
    ) || null
  );
}

function formatPrice(amount) {
  return `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
}

module.exports = { TIERS, findTier, formatPrice };
