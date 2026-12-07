# Mad For Bounce — Tracker opérationnel du sprint financement (J1 → J21)

Source : `plan-financement-mdf.md` (sections 2, 4, 5, 7, 8).
Usage : cocher au fur et à mesure, remplir les colonnes `Statut`, `Preuve`, `Note`. Un point bloqué reste ouvert et remonte au rituel quotidien.

- **J1 (date de lancement)** : mer. 18/11/2026
- **J21 (bilan)** : mar. 08/12/2026
- **Objectif du sprint (scénario base)** : ≥ **250 kUSD** d'entrées sécurisées/encaissées (DeFi + P2P + préventes + sponsors), traçables vers le Gnosis Safe.
- **Écart accepté** : tout gap à J21 déclenche le plan B (J19), pas une prolongation silencieuse.

## 0. Règles de pilotage

1. **Un seul tableau de vérité** : ce fichier + `journal-flux.csv` + `pipeline-contacts.csv`.
2. **Séparer 3 états** : `Pipeline` (contacté) → `Engagé` (termes acceptés par écrit) → `Encaissé` (USDC/USDT reçus sur le Safe). Ne jamais compter un « accord verbal » comme levé.
3. **Rituel quotidien (15 min)** : hier / aujourd'hui / blocages / prochaine action datée.
4. **Revue hebdomadaire (J7, J14, J21)** : KPI, gap vs objectif, réallocation, décision Go/No-Go.
5. **Traçabilité** : toute entrée/sortie on-chain dans `journal-flux.csv` avec `tx_hash` et adresse Safe.

## 1. Tableau de bord (à remplir chaque jour)

| Indicateur | Cible J21 (base) | Actuel | Statut |
|---|---:|---:|---|
| Contacts qualifiés (pipeline) | ≥ 20 / 30 | 0 | ☐ |
| Demandes formellement soumises | ≥ 8 | 0 | ☐ |
| Engagements écrits (termes acceptés) | ≥ 2 tranches | 0 | ☐ |
| **Montant sécurisé (engagé)** | ≥ 250 kUSD | 0 | ☐ |
| **Montant encaissé sur Safe** | ≥ 150 kUSD | 0 | ☐ |
| Préventes encaissées (USDC/USDT) | ≥ 80 kUSD | 0 | ☐ |
| Collatéral disponible identifié | ≥ 1 actif | 0 | ☐ |
| Data room à jour | Oui | Non | ☐ |
| Safe opérationnel (seuil, signataires) | Oui | Non | ☐ |

## 2. Portes de décision

| Porte | Date | Condition de passage | Décision |
|---|---|---|---|
| **G1 — fin S1** | J7 (24/11) | Safe + data room + one-pager prêts ; 15 contacts approchés ; ≥ 1 canal testé (DeFi ou P2P) | ☐ Go  ☐ Ajuster |
| **G2 — fin S2** | J14 (01/12) | ≥ 8 demandes soumises ; ≥ 100 kUSD engagés ; préventes ≥ 40 kUSD | ☐ Go  ☐ Réallouer |
| **G3 — J21** | J21 (08/12) | ≥ 250 kUSD sécurisés, sinon plan B activé (J19) | ☐ Atteint  ☐ Plan B |

## 3. Semaine 1 — Structuration, preuves, liquidité immédiate

| Jour | Date | Action | Livrable / preuve | Resp. | Statut | Note |
|---|---|---|---|---|---|---|
| J1 | mer. 18/11 | Inventaire des actifs mobilisables (crypto/BTC/stables/NFT), accès, clés | Liste chiffrée + localisation des clés | | ☐ | |
| J1 | mer. 18/11 | Déployer/vérifier le **Gnosis Safe** (réseau, seuil, signataires, politiques) | Adresse Safe + capture du seuil | | ☐ | |
| J1 | mer. 18/11 | Créer le **data room** (réservations, projections, budget, calendrier, équipe, traction) | Lien data room (lecture) | | ☐ | |
| J2 | jeu. 19/11 | Finaliser le **one-pager** (problème, 100 kUSD réservations, use of funds, calendrier, remboursement) | PDF one-pager v1 | | ☐ | |
| J2 | jeu. 19/11 | Définir la stratégie par poche : A DeFi sur-collat., B P2P BTC, C P2P réputation | Décision écrite + priorisation | | ☐ | |
| J3 | ven. 20/11 | Si collatéral : test petit sur Aave/Morpho/Compound (dépôt → emprunt → remboursement) depuis/vers Safe | Tx de test + notes LTV/oracles/gas | | ☐ | |
| J3 | ven. 20/11 | Si pas de collatéral : acter le blocage et basculer 100 % sur préventes + P2P réputation | Décision documentée | | ☐ | |
| J4 | sam. 21/11 | Ouvrir accès : Hodl Hodl (email), Telegram/Discord Unlloo & Union ; wallet réputation | Comptes créés | | ☐ | |
| J5 | dim. 22/11 | Publier la demande de liquidité : offres Hodl Hodl (si BTC), loan request Unlloo par tranches, contacts vouchers Union | Captures des publications | | ☐ | |
| J6 | lun. 23/11 | Lancer les **préventes/billetterie on-chain** (USDC/USDT → Safe) avec règles escrow/remboursement | Lien de paiement + règles publiées | | ☐ | |
| J7 | mar. 24/11 | **Revue S1** : sécurisé, pipeline, blocages ; ajuster tranches (25–100 k) et prioriser | Compte-rendu + décisions | | ☐ | |

**Objectif de sortie S1** : 100 % des fondations (Safe, data room, one-pager) + 15 contacts approchés + 1 canal testé. Encaissé indicatif : 27 k (prudent) / 80 k (base) / 160 k (optimiste).

## 4. Semaine 2 — Exécution parallèle et diversification

| Jour | Date | Action | Livrable / preuve | Resp. | Statut | Note |
|---|---|---|---|---|---|---|
| J8 | mer. 25/11 | Itérer les offres P2P (taux/LTV/durée) sur Hodl Hodl ; relancer les contreparties | Offres v2 + relances envoyées | | ☐ | |
| J9 | jeu. 26/11 | Si collatéral : augmenter prudemment les positions DeFi (HF buffer > marge) + alertes prix | Positions + alertes configurées | | ☐ | |
| J10 | ven. 27/11 | Pousser réservations → paiements (relances, early-bird) ; publier la preuve des flux vers Safe | Taux de conversion + post transparence | | ☐ | |
| J11 | sam. 28/11 | Approches revenue-based / event finance crypto (PACKT/TIX/OPEN/DaddyX) : qualifier KYC-seul et délais | Fiches de qualification | | ☐ | |
| J12 | dim. 29/11 | Approches investisseurs/angels Web3 & diaspora (petits tickets, on-chain, accord de remboursement) | Liste + messages envoyés | | ☐ | |
| J13 | lun. 30/11 | Consolider les engagements reçus ; formaliser les termes (montant, taux/frais, échéancier, wallet, défaut) | Term sheets / accords écrits | | ☐ | |
| J14 | mar. 01/12 | **Revue S2** : gap vs 750 k ; réallouer vers les canaux à plus forte probabilité de closing | Compte-rendu + réallocation | | ☐ | |

**Objectif de sortie S2** : ≥ 8 demandes soumises, ≥ 100 kUSD engagés, préventes ≥ 40 kUSD. Encaissé cumulé indicatif : 32 k / 251 k / 662 k (fin M2 du plan, référence).

## 5. Semaine 3 — Closing, sécurisation, remboursement

| Jour | Date | Action | Livrable / preuve | Resp. | Statut | Note |
|---|---|---|---|---|---|---|
| J15 | mer. 02/12 | Clore les meilleures offres (acceptation P2P, tirages DeFi) ; vérifier réception sur Safe (bon réseau) | Tx hash de réception | | ☐ | |
| J16 | jeu. 03/12 | Tableau de bord trésorerie (entrées, dettes, covenants, health factors) + alertes automatisées | Dashboard + alertes actives | | ☐ | |
| J17 | ven. 04/12 | Finaliser le calendrier de remboursement 3–6 mois et provisionner les premiers paiements | Échéancier + réserve constituée | | ☐ | |
| J18 | sam. 05/12 | Négocier extensions/rollovers si besoin ; éviter la concentration d'échéances | Avenants / décisions | | ☐ | |
| J19 | dim. 06/12 | Si gap persistant : **plan B** (réduction budget, phasage production, partenaires locaux, préventes additionnelles) | Plan B chiffré et validé | | ☐ | |
| J20 | lun. 07/12 | Audit interne des engagements (on-chain + off-chain), documentation signée/horodatée, accès multisig | Dossier d'audit | | ☐ | |
| J21 | mar. 08/12 | **Bilan final** : montant levé, coût du capital, risques résiduels, plan d'exécution et de remboursement | Rapport final + G3 | | ☐ | |

## 6. Suivi trésorerie (kUSD) — cibles de référence du plan

Ventilation indicative de M1 sur les 3 semaines (M1 = S1+S2+S3) :

| Scénario | Cible M1 | S1 | S2 | S3 | Réalisé S1 | Réalisé S2 | Réalisé S3 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Prudent | 80 | 27 | 27 | 26 | | | |
| Base | 250 | 80 | 90 | 80 | | | |
| Optimiste | 500 | 160 | 170 | 170 | | | |

Rappel du plan (M1 → M6, scénario base) : entrées 250 → 280 → 270 → 650 ; trésorerie fin M3 = 328 k ; remboursement principal cumulé 30 % à M3, 100 % à M6. Détail des sorties : voir section 4 du plan.

### 6.1 Réserve de service de la dette
- Réserve cible : **1 à 2 mois** d'intérêts + échéances (prélevée en priorité du waterfall).
- Waterfall : (1) frais/intérêts → (2) réserve minimale → (3) dettes garanties à risque de liquidation → (4) P2P court terme → (5) autres dettes.

## 7. Registre des engagements (à tenir à jour)

| # | Contrepartie | Type | Montant (USD) | Taux / frais | Durée | Échéance | Collatéral | Statut | Preuve (lien/tx) |
|---|---|---|---:|---|---|---|---|---|---|
| 1 | | | | | | | | Pipeline / Engagé / Encaissé | |
| 2 | | | | | | | | | |
| 3 | | | | | | | | | |

## 8. Risques et blocages du sprint

| Risque / blocage | Signal d'alerte | Action immédiate | Propriétaire | Statut |
|---|---|---|---|---|
| Absence de collatéral crypto | Aucun actif mobilisable à J1 | Basculer sur préventes + P2P réputation ; tranches 25 k | | ☐ |
| Non-financement P2P | < 1 offre à J10 | Élargir angels/diaspora ; ajuster taux/LTV | | ☐ |
| Liquidation collatéral | HF sous le seuil | Réduire LTV, ajouter du collatéral, rembourser partiellement | | ☐ |
| Échéances trop concentrées | > 50 % du principal sur 1 mois | Rollover / étalement (J18) | | ☐ |
| Compliance Bénin/UEMOA | Blocage paiement/compte | Conseil juridique local + traçabilité on-chain | | ☐ |
| Conversion réservations lente | < 40 k à J14 | Relances, incentive early-bird, préventes additionnelles | | ☐ |

## 9. Journal des décisions

| Date | Décision | Justification | Impact (budget / pipeline) |
|---|---|---|---|
| | | | |
| | | | |

## 10. Fichiers liés

- `pipeline-contacts.csv` — les 30 cibles du plan, statuts et prochaines actions.
- `journal-flux.csv` — toutes les entrées/sorties on-chain vers/depuis le Safe.
