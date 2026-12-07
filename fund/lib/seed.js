const DEFAULT_SETTINGS = {
  target_amount: "250000",
  sprint_start: "2026-11-18",
  safe_address: "",
  network: "ethereum",
  currency: "USD",
  scenario: "base",
  organization: "Mad For Bounce",
};

const TASKS = [
  {
    day: 1,
    title: "Inventaire des actifs mobilisables (crypto/BTC/stables/NFT, acces, cles)",
    deliverable: "Liste chiffree + localisation des cles",
  },
  {
    day: 1,
    title: "Deployer/verifier le Gnosis Safe (reseau, seuil, signataires, politiques)",
    deliverable: "Adresse Safe + capture du seuil",
  },
  {
    day: 1,
    title: "Creer le data room (reservations, projections, budget, calendrier, equipe, traction)",
    deliverable: "Lien data room en lecture",
  },
  {
    day: 2,
    title: "Finaliser le one-pager (probleme, reservations, use of funds, calendrier, remboursement)",
    deliverable: "One-pager v1",
  },
  {
    day: 2,
    title: "Definir la strategie par poche : A DeFi sur-collateralise, B P2P BTC, C P2P reputation",
    deliverable: "Decision ecrite + priorisation",
  },
  {
    day: 3,
    title: "Si collateral : tester Aave/Morpho/Compound en petit (depot, emprunt, remboursement) vers/depuis le Safe",
    deliverable: "Transactions de test + notes LTV/oracles/gas",
  },
  {
    day: 3,
    title: "Si pas de collateral : acter le blocage et basculer sur preventes + P2P reputation",
    deliverable: "Decision documentee",
  },
  {
    day: 4,
    title: "Ouvrir les acces : Hodl Hodl, Telegram/Discord Unlloo et Union, wallet reputation",
    deliverable: "Comptes crees",
  },
  {
    day: 5,
    title: "Publier la demande de liquidite : offres Hodl Hodl, loan request Unlloo, contacts vouchers Union",
    deliverable: "Captures des publications",
  },
  {
    day: 6,
    title: "Lancer les preventes/billetterie on-chain (USDC/USDT vers le Safe) avec regles escrow/remboursement",
    deliverable: "Lien de paiement + regles publiees",
  },
  {
    day: 7,
    title: "Revue S1 : montants securises, pipeline, blocages ; ajuster les tranches et prioriser",
    deliverable: "Compte-rendu + decisions",
  },
  {
    day: 8,
    title: "Iterer les offres P2P (taux/LTV/duree) et relancer les contreparties",
    deliverable: "Offres v2 + relances envoyees",
  },
  {
    day: 9,
    title: "Si collateral : augmenter prudemment les positions DeFi et configurer les alertes",
    deliverable: "Positions + alertes actives",
  },
  {
    day: 10,
    title: "Pousser les reservations vers le paiement et publier la preuve des flux vers le Safe",
    deliverable: "Taux de conversion + post de transparence",
  },
  {
    day: 11,
    title: "Qualifier les acteurs revenue-based / event finance crypto (PACKT, TIX, OPEN, DaddyX)",
    deliverable: "Fiches de qualification",
  },
  {
    day: 12,
    title: "Approcher les investisseurs et angels Web3 ainsi que la diaspora",
    deliverable: "Liste + messages envoyes",
  },
  {
    day: 13,
    title: "Consolider les engagements recus et formaliser les termes par ecrit",
    deliverable: "Term sheets / accords",
  },
  {
    day: 14,
    title: "Revue S2 : ecart vs objectif et reallocation vers les canaux les plus probables",
    deliverable: "Compte-rendu + reallocation",
  },
  {
    day: 15,
    title: "Clore les meilleures offres et verifier la reception sur le Safe (bon reseau)",
    deliverable: "Tx hash de reception",
  },
  {
    day: 16,
    title: "Mettre en place le tableau de bord tresorerie et les alertes automatisees",
    deliverable: "Dashboard + alertes actives",
  },
  {
    day: 17,
    title: "Finaliser le calendrier de remboursement 3-6 mois et provisionner les premiers paiements",
    deliverable: "Echeancier + reserve constituee",
  },
  {
    day: 18,
    title: "Negocier les extensions/rollovers et eviter la concentration des echeances",
    deliverable: "Avenants / decisions",
  },
  {
    day: 19,
    title: "Si ecart persistant : activer le plan B (budget, phasage, partenaires, preventes)",
    deliverable: "Plan B chiffre et valide",
  },
  {
    day: 20,
    title: "Audit interne des engagements (on-chain et off-chain) et documentation horodatee",
    deliverable: "Dossier d'audit",
  },
  {
    day: 21,
    title: "Bilan final : montant leve, cout du capital, risques residuels, plan de remboursement",
    deliverable: "Rapport final + porte G3",
  },
];

const WEEKLY_TARGETS = [
  { week: 1, label: "S1 - Structuration", prudent: 27, base: 80, optimistic: 160 },
  { week: 2, label: "S2 - Execution", prudent: 27, base: 90, optimistic: 170 },
  { week: 3, label: "S3 - Closing", prudent: 26, base: 80, optimistic: 170 },
];

const SCENARIO_ROWS = [
  { key: "financing", label: "Entrees financement (DeFi/P2P)", type: "in" },
  { key: "presales", label: "Entrees preventes/billetterie", type: "in" },
  { key: "sponsors", label: "Entrees partenaires/sponsors", type: "in" },
  { key: "total_in", label: "Total entrees", type: "total" },
  { key: "production", label: "Sorties production & setup", type: "out" },
  { key: "marketing", label: "Sorties marketing & ventes", type: "out" },
  { key: "ops", label: "Sorties ops/admin/compliance", type: "out" },
  { key: "debt_service", label: "Service de la dette (interets/frais)", type: "out" },
  { key: "principal", label: "Remboursement principal", type: "out" },
  { key: "total_out", label: "Total sorties", type: "total" },
  { key: "net", label: "Flux net", type: "total" },
  { key: "cash", label: "Tresorerie fin de periode (cumul.)", type: "total" },
];

const SCENARIOS = {
  prudent: {
    label: "Prudent",
    columns: ["M1", "M2", "M3", "M4-M6"],
    values: {
      financing: [50, 50, 0, 0],
      presales: [30, 40, 50, 200],
      sponsors: [0, 0, 10, 40],
      total_in: [80, 90, 60, 240],
      production: [-30, -40, -30, -60],
      marketing: [-15, -20, -15, -30],
      ops: [-10, -10, -10, -20],
      debt_service: [-1, -2, -2, -10],
      principal: [0, -10, -20, -90],
      total_out: [-56, -82, -77, -210],
      net: [24, 8, -17, 30],
      cash: [24, 32, 15, 45],
    },
  },
  base: {
    label: "Base",
    columns: ["M1", "M2", "M3", "M4-M6"],
    values: {
      financing: [150, 150, 100, 0],
      presales: [80, 100, 120, 500],
      sponsors: [20, 30, 50, 150],
      total_in: [250, 280, 270, 650],
      production: [-60, -80, -80, -150],
      marketing: [-30, -40, -30, -80],
      ops: [-15, -15, -15, -40],
      debt_service: [-3, -6, -8, -30],
      principal: [0, -30, -60, -310],
      total_out: [-108, -171, -193, -610],
      net: [142, 109, 77, 40],
      cash: [142, 251, 328, 368],
    },
  },
  optimistic: {
    label: "Optimiste",
    columns: ["M1", "M2", "M3", "M4-M6"],
    values: {
      financing: [300, 300, 200, 0],
      presales: [150, 200, 250, 1200],
      sponsors: [50, 80, 120, 400],
      total_in: [500, 580, 570, 1600],
      production: [-80, -120, -120, -300],
      marketing: [-40, -60, -50, -150],
      ops: [-20, -20, -20, -60],
      debt_service: [-6, -12, -15, -60],
      principal: [0, -60, -120, -610],
      total_out: [-146, -272, -325, -1180],
      net: [354, 308, 245, 420],
      cash: [354, 662, 907, 1327],
    },
  },
};

const REPAYMENT_PLAN = [
  {
    month: "M1",
    source: "Debut des preventes encaissees",
    action: "Payer interets/frais ; peu ou pas de principal",
    share: "0-5 %",
    notes: "Constituer une reserve de tresorerie de 1-2 mois",
  },
  {
    month: "M2",
    source: "Preventes + partenaires",
    action: "Amortissement partiel des lignes les plus cheres / P2P court terme",
    share: "10-20 %",
    notes: "Reduire l'exposition aux taux variables et au risque de liquidation",
  },
  {
    month: "M3",
    source: "Montee des ventes",
    action: "Remboursements mensuels programmes (waterfall)",
    share: "30-40 %",
    notes: "Maintenir le health factor au-dessus du seuil sur DeFi",
  },
  {
    month: "M4",
    source: "Ventes soutenues",
    action: "Acceleration du principal ; refinancement si meilleures conditions",
    share: "55-70 %",
    notes: "Eviter un bullet final trop eleve",
  },
  {
    month: "M5",
    source: "Pic pre-evenement selon calendrier",
    action: "Remboursement majeur",
    share: "80-90 %",
    notes: "Securiser la marge operationnelle de l'evenement",
  },
  {
    month: "M6",
    source: "Encaissements finaux / post-cloture",
    action: "Solde principal + interets restants",
    share: "100 %",
    notes: "Cloturer les positions, retirer le collateral, reporting final",
  },
];

const WATERFALL = [
  "Frais et interets dus",
  "Reserve minimale de service de la dette",
  "Dettes garanties a risque de liquidation",
  "P2P court terme",
  "Autres dettes",
];

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function tasksFor(startDate) {
  const counters = {};
  return TASKS.map((task, index) => {
    counters[task.day] = (counters[task.day] || 0) + 1;
    return {
      day: task.day,
      week: Math.ceil(task.day / 7),
      due_date: addDays(startDate, task.day - 1),
      title: task.title,
      deliverable: task.deliverable,
      status: "todo",
      owner: "",
      proof: "",
      notes: "",
      sort_order: task.day * 10 + counters[task.day],
      seed_index: index,
    };
  });
}

module.exports = {
  DEFAULT_SETTINGS,
  TASKS,
  WEEKLY_TARGETS,
  SCENARIO_ROWS,
  SCENARIOS,
  REPAYMENT_PLAN,
  WATERFALL,
  addDays,
  tasksFor,
};
