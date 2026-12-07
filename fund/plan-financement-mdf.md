# Mad For Bounce — Plan de financement Web3 / on-chain (KYC seul, sans KYB)
**Contexte (rappel)** : festival urbain international, Cotonou (Bénin), 20–21 ou 27–28 août 2027 · stade pré-lancement/traction initiale · billetterie interne · 100 kUSD de réservations (non encaissées) · revenu estimé 15 MUSD · besoin 750 k–1,5 MUSD · délai 3 semaines · pas de société/KYB, KYC possible · règlement USDC/USDT on-chain vers Gnosis Safe multisig · backend Vue.

> **Avertissement de faisabilité (lecture experte)** : avec les contraintes « pas de société / pas de KYB », « KYC seul », « 3 semaines » et ticket 100 k–500 k par source, le financement **non dilutif type avance sur revenus/factoring/RWA institutionnel** est en pratique quasi inaccessible (la plupart exigent entité, contrats/factures vérifiables, underwriting). Les voies Web3 réalistes à court terme sont surtout : **(1) emprunt sur-collatéralisé DeFi** si vous disposez déjà de crypto-actifs, **(2) prêt P2P garanti par BTC** si vous disposez de BTC, **(3) micro-crédit/réputation on-chain** (montants très faibles/incertains). Ce document traite ces voies honnêtement et propose un plan d’exécution maximisant les chances, tout en signalant les écarts vs. contraintes.

---

## 1) Protocoles Web3 / P2P (KYC seul ou sans KYC) — analyse détaillée
Critères recherchés : accessible depuis le Bénin, sans KYB société, capable en théorie/pratique de contribuer 100 k–500 k USD (ou à défaut précisé). Données « délai/conditions » = meilleures informations publiques (peuvent évoluer) ; **à vérifier avant soumission**.

| Protocole | Lien exact | Type | Min / Max | Délai de réponse | Conditions (KYC, KYB, garantie, historique) | Méthode de remboursement | Risques | Compatibilité Bénin / Afrique de l’Ouest |
|---|---|---|---|---|---|---|---|---|
| **Aave V3** | https://app.aave.com/ | DeFi lending pool (prêt sur-collatéralisé) | Min faible (gas) / Max = liquidité pool & votre collatéral (100 k–500 k+ possible si collatéral suffisant) | **Instantané** (on-chain) | **Pas de KYC/KYB au niveau protocole** (wallet). Garantie = collatéral crypto > emprunt (ex. LTV variable selon actif). Pas d’historique requis, mais gestion du risque de liquidation. | Remboursement à tout moment (capital + intérêts variables) en USDC/USDT/actif emprunté depuis le wallet/Safe | Liquidation si prix collatéral baisse, risque smart-contract/oracle, taux variables, risque de bridge/réseau | **Oui** (accès permissionless via wallet). Frontends peuvent appliquer restrictions géo — utiliser interface compatible/self-custody |
| **Morpho** (vaults/markets) | https://app.morpho.org/ | DeFi lending (optimisation/marchés, sur-collatéralisé) | Selon marché/vault et collatéral (100 k–500 k+ possible) | **Instantané** | **Pas de KYC/KYB protocole**. Collatéral requis (souvent blue-chip). | Remboursement flexible selon marché (capital + intérêts) | Liquidation, smart-contract, risque curateur/vault, oracles | **Oui** (permissionless). Vérifier réseau (Ethereum/Base, etc.) |
| **Compound V3 (Comet)** | https://app.compound.finance/ | DeFi lending pool (sur-collatéralisé) | Selon marché/collatéral | **Instantané** | **Pas de KYC/KYB protocole**. Collatéral requis. | Remboursement à tout moment + intérêts | Liquidation, smart-contract, taux variables | **Oui** (permissionless) |
| **Spark (SparkLend)** | https://app.spark.fi/ | DeFi lending (sur-collatéralisé, écosystème Sky) | Selon marché/collatéral | **Instantané** | **Pas de KYC/KYB protocole**. Collatéral requis. | Remboursement à tout moment + intérêts | Liquidation, smart-contract, dépendance écosystème | **Oui** (permissionless) |
| **Hodl Hodl Lend** | https://lend.hodlhodl.com/ | P2P lending (prêt garanti BTC, escrow multisig) | **~50–50 000 USD par contrat** (selon offres ; agrégation possible via plusieurs contrats) | **Variable : heures à jours** (dépend des contreparties/offres) | **Pas de KYC** (email). **Garantie = BTC en escrow multisig** (pas de prêt non garanti). Pas de KYB. LTV/offres négociés. | Remboursement selon contrat (durée typ. 1–12 mois) + intérêts ; libération BTC à remboursement | Contrepartie/conditions de marché, risque prix BTC (margin calls/liquidation contractuelle), liquidité des offres, frais origine (~1,5% côté emprunteur) | **Oui, global** (pas de restriction géo annoncée). Nécessite détention de BTC |
| **Unlloo** | https://www.unlloo.com/ | P2P crowd-lending (sous-collatéralisé/réputation), on-chain | Demande libre (ex. viser 100 k–500 k) ; **financement effectif très incertain** | **Variable (fenêtre de financement)** ; levée 100 k+ improbable à court terme | **Pas de KYC au contrat**. Pas de collatéral aujourd’hui. Score réputation 0–1000 ; nouveaux wallets peu attractifs. Prêteurs décident au cas par cas. | Remboursement capital + intérêts convenus ; intérêts simples ; prêteurs réclament on-chain | **Risque élevé de non-financement**, protocole récent/sans historique de remboursement établi, risque smart-contract, perte prêteurs = pas de recours collatéral | **Oui** (Ethereum mainnet, accès wallet). Adéquation Benin non restreinte on-chain |
| **Union (Union Finance)** | https://union.finance/ | P2P credit/vouching (crédit basé sur cautions) | **Plafond = somme des vouches** (atteindre 100 k–500 k requiert cautions très importantes) | **Variable** (dépend du réseau de vouchers) | **Pas de KYC protocole explicite** ; nécessite membres qui « vouchent » en stakant. Pas de KYB. | Remboursement selon conditions du crédit/dao/protocole | Difficulté à obtenir vouches, risque smart-contract/gouvernance, liquidité limitée | **Oui** en principe (wallet). Dépend de la communauté de vouchers |
| **Avocado Fund (Borrow)** | https://avocado.fund/borrow | Crédit on-chain non collatéralisé (réputation/score) | **Max 10 000 USDC** (progressif par paliers/score) ; **< 100 k** | **Progressif** (construction score/remboursements) | **KYC (ID + selfie)** requis. Pas de collatéral, mais limites croissantes avec historique de remboursement à temps. | Remboursement à tout moment ; intérêts ~12% APR (indicatif) | Limite trop faible pour besoin unitaire, risque de défaut/pénalités de score, risque smart-contract, disponibilité selon juridiction/produit | **Potentiellement accessible** (wallet + KYC) ; à confirmer pour résidents Bénin lors du flux KYC |
| **Libre** | https://www.libre.org/ | Prêt/borrow contre BTC (pool, sur-collatéralisé) | Selon collatéral BTC et liquidité pool (100 k–500 k possible si BTC suffisant) | **Quasi instantané** (selon liquidité) | **Pas de KYC annoncé (permissionless)**. Garantie = BTC (sur-collatéralisation). | Taux variable ; remboursement flexible selon pool (vérifier modalités) | Risque prix BTC/liquidation, risque smart-contract, liquidité de retrait côté prêteurs | **Oui** (permissionless, wallet) |

**Constat clé (filtre strict « KYC seul, sans KYB, 100–500 k chacun, 3 semaines »)** : aucun protocole identifié ne combine de façon fiable *absence de KYB + non-garanti/adossé à revenus futurs + ticket 100–500 k + exécution < 3 semaines* pour un porteur sans société. Les seuls accès rapides à 100–500 k en KYC-seul/wallet sont **sur-collatéralisés** (Aave/Morpho/Compound/Spark/Libre/Hodl Hodl) et supposent un collatéral préexistant.

---

## 2) Plan d’action 3 semaines (jour par jour)
Objectif : maximiser les encaissements on-chain vers Gnosis Safe en parallèle (pistes collatéralisées + P2P + préventes) et préparer un dossier « investissable » même sans KYB.

### Semaine 1 — Structuration, preuves, canaux de liquidité immédiate
| Jour | Actions concrètes |
|---|---|
| J1 | Inventaire des actifs mobilisables (crypto/BTC/stables/NFTs, accès, clés). Déployer/vérifier **Gnosis Safe** (seuils, signataires, réseau, politiques). Créer un **data room** (réservations, projections, budget, calendrier, équipe, preuves de traction). |
| J2 | Finaliser **one-pager** (problème, traction 100 kUSD réservations, use of funds, calendrier, plan de remboursement). Définir stratégie par poche : A) DeFi sur-collatéralisé, B) P2P BTC, C) P2P réputation. |
| J3 | Si collatéral dispo : tester en petit sur **Aave/Morpho/Compound** (dépôt, emprunt, remboursement) vers/depuis Safe. Documenter limites LTV, oracles, frais gas. |
| J4 | Ouvrir comptes/accès : **Hodl Hodl** (email), canaux Telegram/Discord des protocoles P2P (Unlloo, Union). Préparer wallet réputation (Human Passport/Ethos si utile pour Unlloo) — sans attendre miracles. |
| J5 | Publier demandes/sonder liquidité : créer offres de prêt sur Hodl Hodl (si BTC) ; publier loan request Unlloo (montant réaliste par tranches). Contacter cautions potentielles pour **Union**. |
| J6 | Lancer **préventes/billetterie on-chain** (USDC/USDT) vers Safe avec règles d’escrow/remboursement claires (smart-contract/simple paiement tracé) pour convertir réservations en cash. |
| J7 | Revue S1 : montants sécurisés, pipeline, blocages. Ajuster tranches (ex. 50 k–100 k) et prioriser canaux les plus rapides. |

### Semaine 2 — Exécution parallèle & diversification
| Jour | Actions concrètes |
|---|---|
| J8 | Itérer offres P2P (taux/LTV/durée) sur Hodl Hodl ; relancer contreparties. |
| J9 | Si collatéral : augmenter positions DeFi prudemment (buffer de santé > marge de liquidation). Mettre alertes (prix, health factor). |
| J10 | Pousser conversions réservations→paiements (relances, incentives early-bird). Publier preuve de flux vers Safe (transparence). |
| J11 | Approches « revenue-based/event finance » crypto (PACKT/TIX/OPEN/DaddyX/partenaires) : qualifier éligibilité KYC-seul/sans entité et délais (souvent >3 sem.). |
| J12 | Approches investisseurs/angels Web3 & communauté diaspora (tickets plus petits, on-chain, accords de remboursement) — en parallèle des protocoles. |
| J13 | Consolider engagements reçus ; formaliser termes (montant, taux/frais, échéancier, wallet de remboursement, défaut). |
| J14 | Revue S2 : gap vs 750 k ; réallouer efforts vers canaux avec probabilité de closing la plus élevée. |

### Semaine 3 — Closing, sécurisation, mise en place du remboursement
| Jour | Actions concrètes |
|---|---|
| J15 | Clore meilleures offres (acceptation P2P, tirages DeFi). Vérifier réception USDC/USDT sur Safe (réseau correct). |
| J16 | Mettre en place tableau de bord trésorerie (entrées, dettes, covenants, health factors). Automatiser alertes. |
| J17 | Finaliser calendrier de remboursement (3–6 mois) et provisionner premiers paiements. |
| J18 | Négocier extensions/rollovers si besoin (durée, taux) sur positions ouvertes ; éviter concentration d’échéances. |
| J19 | Si gap persistant : activer plan B (réduction budget, phasage production, partenaires locaux, préventes additionnelles). |
| J20 | Audit interne des engagements (on-chain + off-chain), documentation signée/horodatée, accès multisig. |
| J21 | Bilan final : montant levé, coût du capital, risques résiduels, plan d’exécution événement et remboursements. |

---

## 3) Dossier type, message type et étapes exactes (par type de protocole)

### A. DeFi sur-collatéralisé (Aave / Morpho / Compound / Spark)
**Dossier (interne/checklist)**
- Adresse Gnosis Safe, réseau, signataires & seuil.
- Inventaire collatéral (actif, montant, chaîne) et preuve de propriété.
- Politique de risque : LTV cible, health factor min, buffer, plan de liquidation.
- Plan d’usage des fonds et calendrier de remboursement (source = ventes/partenariats).

**Message type (support/communauté, si besoin)**
> Objet : Confirmation d’usage Aave/Morpho via Gnosis Safe (emprunt USDC)  
> Bonjour l’équipe,  
> Nous exploitons un Gnosis Safe (réseau : [X], adresse : [0x…]) et souhaitons déposer [actif] en collatéral puis emprunter [montant] USDC pour financer des dépenses opérationnelles d’un événement à Cotonou (remboursement prévu sur [3–6 mois] via revenus de billetterie). Pouvez-vous confirmer la compatibilité Safe/interface, les paramètres de risque (LTV, liquidation) et les bonnes pratiques recommandées ?  
> Merci, [Nom, rôle, contact].

**Étapes exactes**
1. Connecter le Safe (app/interface compatible) sur le bon réseau.
2. Approuver le collatéral → `Supply/Deposit`.
3. Activer comme collatéral (si requis) → `Borrow` USDC/USDT (LTV conservateur).
4. Vérifier réception dans le Safe ; configurer alertes health factor.
5. Rembourser : `Repay` (intérêts + capital) → `Withdraw` collatéral.

### B. P2P garanti BTC (Hodl Hodl)
**Dossier (pour contreparties)**
- Preuve de capacité BTC (adresse/txid si pertinent), montant et LTV souhaités.
- Montant en stablecoin demandé, durée, taux max, réseau de réception (ERC20/TRON/etc. supporté par offre).
- Plan de remboursement et sources ; identité de contact (KYC léger côté plateforme = email).

**Message type (à un prêteur/offre)**
> Bonjour,  
> Nous cherchons à emprunter [montant] USDC contre [X] BTC en escrow multisig (durée [N] jours/ mois, LTV [..]%, taux max [..]%). Les fonds serviront au financement opérationnel d’un festival (traction : 100 kUSD de réservations). Remboursement prévu le [date] via revenus événementiels. Pouvez-vous confirmer vos conditions (taux, LTV, frais, réseau de versement, procédure de margin call/liquidation) ?  
> Cordialement, [Nom, contact].

**Étapes exactes**
1. Créer un compte sur https://lend.hodlhodl.com/ (email/mot de passe).
2. Parcourir les offres ou créer une demande (montant, actif, LTV, durée, taux).
3. Négocier/accepter les termes ; générer le contrat multisig.
4. Déposer le BTC en escrow depuis votre wallet → le prêteur envoie les stables.
5. Rembourser capital+intérêts avant échéance → libération du BTC (suivre les étapes du contrat).

### C. P2P réputation/sans collatéral (Unlloo / Union)
**Dossier**
- Adresse wallet, historique on-chain, preuves de réputation (attestations) si disponibles.
- Pitch court, besoin, tranches, taux max, durée, plan de remboursement.
- Pour Union : identification de vouchers et montants de vouch.

**Message type (Unlloo communauté / prêteurs potentiels)**
> Objet : Demande de prêt USDC — événement Mad For Bounce (Cotonou)  
> Bonjour,  
> Nous publions une demande de [montant] USDC (durée [N] jours, taux max [..]%) pour financer la production d’un festival (20–21 ou 27–28 août 2027). Traction : 100 kUSD de réservations ; remboursement prévu sur [3–6 mois]. Wallet : [0x…], réseau Ethereum. Nous pouvons partager un data room (budget, prévisions, calendrier). Merci de considérer notre demande ou d’indiquer les informations supplémentaires requises.  
> [Nom, liens].

**Étapes exactes (Unlloo)**
1. Connecter wallet sur https://www.unlloo.com/ (Ethereum).
2. Publier une loan request (montant, max APR, fenêtre de financement, durée de remboursement).
3. Partager la demande pour attirer des prêteurs ; suivre les offres.
4. Si ≥80% financé : sélectionner les offres → recevoir les fonds.
5. Rembourser on-chain (intérêts puis capital) dans les délais.

**Étapes exactes (Union, principe)**
1. Connecter wallet sur https://union.finance/ / app.
2. Obtenir des vouches (membres qui stakent pour vous).
3. Emprunter dans la limite des vouches ; rembourser selon modalités du protocole.

### D. Crédit progressif KYC (Avocado — micro, non unitaire 100 k)
**Dossier** : ID valide + selfie, wallet, plan d’usage/remboursement.
**Message type** : demande support in-app/email — « demande d’accès/limite de crédit pour besoins événementiels, confirmation éligibilité Bénin ».
**Étapes** : 1) Connecter wallet sur https://avocado.fund/borrow 2) Compléter KYC (ID+selfie) 3) Obtenir score/limite 4) Emprunter dans la limite 5) Rembourser à temps pour augmenter la limite (processus long).

### E. Approche RWA/factoring/institutionnelle (générique, souvent bloquée sans KYB)
**Dossier type** : présentation société (N/A ici), KYB, états financiers, contrats/factures/ventes vérifiables, bénéficiaires effectifs, wallet de réception, politique AML.
**Message type** : « Nous explorons un financement adossé à des revenus de billetterie/contrats B2B ; actuellement sans entité constituée (KYC fondateurs possible). Quelles options pré-KYB ou via structure partenaire existent pour un ticket de [..] USDC ? »
**Étapes** : prise de contact → NDA/onboarding → KYC/KYB → due diligence → term sheet → signature → tirage on-chain. **À prévoir >3 semaines dans la majorité des cas.**

---

## 4) Tableau de cash-flow (scénarios prudent / base / optimiste)
Hypothèses (à ajuster) : horizon 6 mois, besoin cible 1,0 MUSD (milieu de fourchette), mix dette on-chain + préventes converties, coûts événement concentrés avant août 2027 mais avec sorties initiales de production/marketing sur 3 mois. Montants en kUSD.

| Poste (kUSD) | M1 Prudent | M1 Base | M1 Optimiste | M2 Prudent | M2 Base | M2 Optimiste | M3 Prudent | M3 Base | M3 Optimiste | M4-M6 (cumul) Prudent | M4-M6 Base | M4-M6 Optimiste |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Entrées financement (DeFi/P2P)** | 50 | 150 | 300 | 50 | 150 | 300 | 0 | 100 | 200 | 0 | 0 | 0 |
| **Entrées préventes/billetterie (encaissées)** | 30 | 80 | 150 | 40 | 100 | 200 | 50 | 120 | 250 | 200 | 500 | 1 200 |
| **Entrées partenaires/sponsors (on-chain)** | 0 | 20 | 50 | 0 | 30 | 80 | 10 | 50 | 120 | 40 | 150 | 400 |
| **Total entrées** | **80** | **250** | **500** | **90** | **280** | **580** | **60** | **270** | **570** | **240** | **650** | **1 600** |
| **Sorties production & setup** | -30 | -60 | -80 | -40 | -80 | -120 | -30 | -80 | -120 | -60 | -150 | -300 |
| **Sorties marketing & ventes** | -15 | -30 | -40 | -20 | -40 | -60 | -15 | -30 | -50 | -30 | -80 | -150 |
| **Sorties ops/admin/compliance** | -10 | -15 | -20 | -10 | -15 | -20 | -10 | -15 | -20 | -20 | -40 | -60 |
| **Service de la dette (intérêts/frais)** | -1 | -3 | -6 | -2 | -6 | -12 | -2 | -8 | -15 | -10 | -30 | -60 |
| **Remboursement principal** | 0 | 0 | 0 | -10 | -30 | -60 | -20 | -60 | -120 | -90 | -310 | -610 |
| **Total sorties** | **-56** | **-108** | **-146** | **-82** | **-171** | **-272** | **-77** | **-193** | **-325** | **-210** | **-610** | **-1 180** |
| **Flux net** | **24** | **142** | **354** | **8** | **109** | **308** | **-17** | **77** | **245** | **30** | **40** | **420** |
| **Trésorerie fin de période (cumul.)** | **24** | **142** | **354** | **32** | **251** | **662** | **15** | **328** | **907** | **45** | **368** | **1 327** |

**Lecture** : scénario prudent = levée faible & ventes lentes → trésorerie tendue M3 (risque de défaut) ; base/optimiste supposent conversion rapide des réservations en paiements et accès partiel à dette.

---

## 5) Plan de remboursement (3–6 mois)
Principe : **adosser le remboursement aux encaissements réels** (billetterie/partenaires) reçus sur le Safe, avec priorité aux dettes à coût/risque élevé.

| Mois | Source principale | Action de remboursement | Part du principal ciblée (cumul) | Notes |
|---|---|---|---:|---|
| **M1** | Début préventes encaissées | Payer intérêts/frais ; pas/peu de principal (sauf cash excédentaire) | 0–5% | Constituer réserve de trésorerie (1–2 mois de service de dette) |
| **M2** | Préventes + partenaires | Amortissement partiel des lignes les plus chères / P2P court terme | 10–20% | Réduire exposition taux variables & risques liquidation |
| **M3** | Montée des ventes | Remboursements mensuels programmés (waterfall) | 30–40% | Maintenir health factor > seuil sur DeFi |
| **M4** | Ventes soutenues | Accélération du principal ; refinancement si conditions meilleures | 55–70% | Éviter bullet final trop élevé |
| **M5** | Pic pré-événement (selon calendrier) | Remboursement majeur | 80–90% | Sécuriser marge opérationnelle événement |
| **M6** | Encaissements finaux / post-clôture | Solde principal + intérêts restants | 100% | Clôturer positions, retirer collatéral, reporting final |

**Waterfall recommandé** : (1) frais/intérêts dus → (2) réserve minimale → (3) dettes garanties à risque de liquidation → (4) P2P court terme → (5) autres dettes.

---

## 6) Risques et mitigations

| Risque | Impact | Probabilité (contexte) | Mitigation |
|---|---|---|---|
| **Inéligibilité (pas de KYB/société)** | Blocage RWA/factoring/institutionnel | Élevée | Se concentrer sur voies permissionless/collatéralisées ; envisager structure partenaire/entité dès que possible (moyen terme) |
| **Absence de collatéral crypto** | Impossible d’emprunter 100–500 k sur DeFi/BTC-P2P | Élevée si pas d’actifs | Prioriser conversion réservations→cash, préventes on-chain, sponsors ; trancher en petits montants |
| **Non-financement P2P (réputation/Union/Unlloo)** | Levée nulle ou très partielle | Élevée | Tranches réalistes, taux attractifs mais soutenables, data room solide, preuves on-chain |
| **Liquidation / volatilité collatéral** | Perte de collatéral, appel de marge | Moyenne | LTV conservateur, buffer, alertes automatiques, diversification collatéral |
| **Risque smart-contract/oracle/bridge** | Perte de fonds | Moyenne | Protocoles éprouvés, montants test, limiter bridges, signer via Safe, revues d’adresses |
| **Risque de contrepartie P2P** | Litige, retard, conditions défavorables | Moyenne | Contrats/escrow reconnus (multisig), conditions écrites, montants fractionnés |
| **Risque de change/stablecoin** | Depeg, gel, réseau congestionné | Faible–Moyenne | Préférer USDC/USDT liquides, diversifier réseaux, garder marge gas |
| **Exécution opérationnelle événement** | Revenus < prévisions → défaut | Moyenne | Budget prudent, jalons de dépenses conditionnés aux encaissements, plan B (downsizing) |
| **Réglementaire/compliance (Bénin/UEMOA)** | Blocage paiements/compte, obligations locales | Moyenne | Conseil juridique local, KYC propre, traçabilité on-chain, transparence avec partenaires |
| **Concentration des échéances** | Crunch de trésorerie | Moyenne | Étalement des maturités, waterfall, réserve de service de la dette |

---

## 7) Stratégie de négociation (maximiser l’acceptation)
- **Segmenter l’ask** : demander en **tranches 25 k–100 k** plutôt qu’un bloc 500 k ; multiplie les chances de closing P2P.
- **Montrer la traction vérifiable** : exporter preuves de réservations (anonymisées), calendrier, budget détaillé, pipeline sponsors ; publier adresse Safe (lecture seule) pour transparence des flux.
- **Réduire le risque perçu** : proposer remboursement prioritaire (waterfall), taux/frais compétitifs mais réalistes, durée courte avec option de rollover, reporting hebdo.
- **Sur-collatéraliser quand possible** : offrir LTV plus bas que le marché sur P2P BTC pour attirer les prêteurs rapidement.
- **Flexibilité des termes** : accepter réseau stablecoin préféré du prêteur, calendrier d’intérêts clair, remboursement anticipé autorisé.
- **Preuves sociales & engagement** : équipe identifiée (KYC), partenaires médias/lieu (LOI si disponibles), milestones publics.
- **Plan B explicite** : expliquer comment le remboursement est assuré même en scénario prudent (coupe budgétaire, préventes additionnelles).
- **Rapidité & professionnalisme** : réponses <24h, data room à jour, termes proposés par écrit (message/contrat), exécution on-chain propre.

---

## 8) Liste de 30 protocoles / investisseurs / prêteurs à contacter (liens & éligibilité)
*Éligibilité indiquée au regard des contraintes (KYC seul, sans KYB/société, Bénin, 3 semaines). « Possible » = techniquement accessible ; « peu probable » = écart majeur de critères.*

| # | Nom | Lien | Type | Éligibilité (KYC seul / sans KYB / Bénin / ticket) | Notes rapides |
|---|---|---|---|---|---|
| 1 | Aave V3 | https://app.aave.com/ | DeFi lending pool (sur-collat.) | **KYC/KYB non requis** ; Bénin OK ; 100–500 k si collatéral | Instantané, risque liquidation |
| 2 | Morpho | https://app.morpho.org/ | DeFi lending/vaults (sur-collat.) | **Sans KYC/KYB** ; Bénin OK ; 100–500 k si collatéral | Marchés/vaults à sélectionner |
| 3 | Compound V3 | https://app.compound.finance/ | DeFi lending pool (sur-collat.) | **Sans KYC/KYB** ; Bénin OK ; selon collatéral | Liquidité par marché |
| 4 | Spark (SparkLend) | https://app.spark.fi/ | DeFi lending (sur-collat.) | **Sans KYC/KYB** ; Bénin OK ; selon collatéral | Écosystème Sky |
| 5 | Fluid Lending | https://fluid.instadapp.io/ | DeFi lending (sur-collat.) | **Sans KYC/KYB** ; Bénin OK ; selon collatéral | Efficacité capital selon marchés |
| 6 | Venus Protocol | https://app.venus.io/ | DeFi lending (BSC etc., sur-collat.) | **Sans KYC/KYB** ; Bénin OK ; selon collatéral | Multichaîne (vérifier réseau) |
| 7 | Radiant Capital | https://app.radiant.capital/ | DeFi lending (sur-collat.) | **Sans KYC/KYB** ; Bénin OK ; selon collatéral | Vérifier risques/sécurité récents |
| 8 | Dolomite | https://app.dolomite.io/ | DeFi lending/margin (sur-collat.) | **Sans KYC/KYB** ; Bénin OK ; selon collatéral | Marchés supportés variables |
| 9 | Silo Finance | https://app.silo.finance/ | DeFi lending isolé (sur-collat.) | **Sans KYC/KYB** ; Bénin OK ; selon collatéral | Risque isolé par marché |
| 10 | Hodl Hodl Lend | https://lend.hodlhodl.com/ | P2P BTC-collatéralisé | **Sans KYC** ; Bénin OK ; 100–500 k via plusieurs contrats si BTC | Négociation avec prêteurs |
| 11 | Libre | https://www.libre.org/ | Prêt contre BTC (pool) | **Sans KYC** ; Bénin OK ; selon collatéral BTC | Taux variable, sur-collat. |
| 12 | Unlloo | https://www.unlloo.com/ | P2P sous-collat./réputation | **Sans KYC contrat** ; Bénin OK ; ticket possible mais **financement incertain** | Nouveau protocole, dépend prêteurs |
| 13 | Union Finance | https://union.finance/ | Crédit par vouching | **Sans KYC protocole** ; Bénin OK ; **dépend des vouches** | Atteindre 100 k+ difficile |
| 14 | Avocado Fund | https://avocado.fund/borrow | Crédit réputation (KYC) | **KYC requis, pas de KYB** ; Bénin à confirmer ; **max 10 k** progressif | Trop petit à court terme |
| 15 | LendPal | https://lendpal.io/ | P2P lending (offres/pawn) | **Annoncé sans KYC** ; Bénin probable ; conditions selon offre/collatéral | Vérifier modalités réelles on-chain |
| 16 | Wildcat Finance | https://wildcat.finance/ | Marchés de crédit undercollat. (B2B) | **Orienté entités/institutions** ; KYB/KYC probable ; Bénin incertain | Peu adapté sans société |
| 17 | Clearpool | https://clearpool.finance/ | Crédit institutionnel (permissioned/whitelists) | **KYC/KYB/institutionnel** requis ; 100–500 k possible si éligible | Non adapté contrainte actuelle |
| 18 | Maple Finance | https://maple.finance/ | Crédit institutionnel (souvent sur-collat./KYC) | **KYC/KYB & critères élevés** ; Bénin peu probable | Hors cible court terme |
| 19 | Goldfinch (héritage) | https://goldfinch.finance/ | RWA/private credit | **En mode maintenance/wind-down** ; exigences élevées | Peu exploitable |
| 20 | TrueFi / Brila | https://truefi.io/ | Crédit on-chain (restructuré) | **Institutionnel/KYC** ; changements récents | À qualifier, délai >3 sem. probable |
| 21 | Centrifuge | https://centrifuge.io/ | Tokenisation RWA / pools | **KYC/KYB selon pool** ; actif/structure requis | Non adapté sans société/actif éligible |
| 22 | Credix | https://credix.finance/ | Crédit privé/RWA (marchés émergents) | **KYC/KYB, entités/partenaires** ; focus LatAm/ailleurs | Éligibilité Bénin/individu très faible |
| 23 | Atlendis | https://atlendis.io/ | Prêt institutionnel sans collatéral (pools) | **Entités vérifiées/KYC** ; réseau/accès limité | Non adapté sans société |
| 24 | Huma (Institutional) | https://huma.finance/ | Financement paiements/recevables (permissioned) | **KYC/KYB/accréditation** requis | Emprunteur = institution/entité qualifiée |
| 25 | Jia | https://www.jia.xyz/ | Financement PME/factures (marchés émergents) | **KYB/partenaires locaux** requis ; montants/tickets variables | Pas KYC-seul, pas Bénin |
| 26 | 3Jane | https://3jane.xyz/ | Credit pool/lignes (US, données/crédit) | **Ciblé US / critères stricts** ; non accessible Bénin | Hors zone |
| 27 | Pareto (Credit) | https://pareto.credit/ | Vaults de crédit curatés | **Institutions/whitelist/curation** | Non adapté |
| 28 | Untangled Finance | https://untangled.finance/ | RWA private credit tokenisé | **KYC/KYB & actifs éligibles** | Délai/structure incompatibles |
| 29 | OPEN Event Financing (concept) | https://onopen.xyz/ | Financement événement adossé billetterie (Web3) | **À qualifier** (organisateur, intégration ticketing, KYC/structure) | Potentiellement pertinent thématiquement, maturité/incertitude |
| 30 | TIX / KYD Labs | https://tix.xyz/ | Rails financement/settlement billetterie (RWA tickets) | **À qualifier** (partenariats, géo, KYC/entité) | Pertinent si billetterie intégrée ; pas immédiat |

> **Note** : certains acteurs (Goldfinch, TrueFi) sont en transition/maintenance ; toujours vérifier statut, géo et exigences avant outreach.

---

## 9) Architecture backend-only pour automatiser les demandes (API, smart contracts, wallets, indexers)
Objectif : automatiser préparation, soumission, suivi et remboursement des demandes/positions on-chain **sans frontend** (CLI, workers, cron, webhooks).

### 9.1 Composants
- **Wallet & custody**
  - **Gnosis Safe** (multisig) comme trésorerie et point de réception USDC/USDT.
  - **Safe{Core} SDK / Safe Transaction Service API** pour proposer, signer et exécuter des transactions par backend (services signataires contrôlés, politiques de seuil).
  - Keystore/HSM (ou KMS) pour clés des signers de service ; séparation des rôles (proposer vs signer).
- **Intégrations protocoles**
  - **DeFi (Aave/Morpho/Compound/Spark)** : appels directs aux smart contracts via RPC (ethers.js/viem/web3.py) + encodage transactions ; soumission via Safe.
  - **P2P/on-chain (ex. Unlloo)** : interactions contrat (create request, repay, claim) + suivi événements.
  - **APIs off-chain** (quand dispo : formulaires, support, plateformes) : clients HTTP pour pré-remplir/soumettre dossiers, statuts, notifications (email/Telegram/Discord bots si pertinent).
- **Indexation & données**
  - **Indexers/subgraphs** (The Graph, protocol subgraphs) + **RPC logs** pour positions, health factor, dettes, taux, événements de prêt/remboursement.
  - Oracle de prix (Chainlink/on-chain) pour surveiller LTV/liquidation.
  - Base de données (Postgres) : demandes, contreparties, termes, échéances, statuts, preuves (hash docs).
- **Orchestration**
  - Workers/queues (BullMQ/Celery) : tâches « préparer demande », « soumettre tx », « vérifier réception », « relancer », « rembourser ».
  - Scheduler (cron) : checks santé (health factor), intérêts dus, rappels d’échéance, rapports.
  - Moteur de règles : seuils d’alerte (HF, buffer trésorerie), stratégie de remboursement (waterfall).
- **Sécurité & conformité ops**
  - Limites de montant par tx/jour, allowlists d’adresses/contrats, simulation (Tenderly/eth_call) avant exécution.
  - Journalisation immuable (hash on-chain des rapports), gestion des secrets, rotation clés.
  - Runbooks incident (depeg, congestion, liquidation imminente).

### 9.2 Flux (exemples)
1. **Demande DeFi** : `risk-check` → construire tx `supply/borrow` → simuler → proposer tx Safe → collecter signatures → exécuter → indexer position → démarrer monitoring HF.
2. **Demande P2P** : générer payload dossier + message → publier via API/canal → suivre statut offres → à acceptation, enregistrer termes → planifier remboursements.
3. **Remboursement** : calcul intérêts/principal dus (indexer) → vérifier solde Safe → construire tx `repay`/transfert → seuil Safe → exécution → preuve de paiement stockée.

### 9.3 Stack suggérée (sobre, backend-only)
- **Runtime** : Node.js/TypeScript (cohérent backend Vue écosystème) ou Python.
- **Libs** : viem/ethers, @safe-global/protocol-kit & api-kit, axios, pg/prisma.
- **Infra** : RPC fiables (multi-provider + fallback), Postgres, Redis (queue), conteneurisation, secrets manager.
- **Observabilité** : Prometheus/Grafana + alerting (Slack/Telegram/email) sur HF, échéances, échecs tx.

### 9.4 Schéma logique (texte)
`Data room/Terms DB` → `Request Orchestrator` → (`Protocol Adapters`: DeFi contracts / P2P APIs / Comms) → `Safe Tx Builder` → `Simulation & Policy Engine` → `Safe Service (propose/sign/exec)` → `Chain`  
`Chain/Indexers/Oracles` → `Position & Risk Monitor` → `Repayment Scheduler` → `Safe Tx Builder` → `Alerts/Reports`

---
**Priorité opérationnelle (résumé)** : (1) sécuriser toute liquidité immédiate possible via collatéral existant (DeFi/P2P BTC), (2) convertir réservations en USDC/USDT encaissés vers Safe, (3) multiplier tranches P2P, (4) documenter et automatiser suivi/remboursement pour crédibilité et réduction du risque.
