# Spécification du lot 0 : corrections hors Cameroun (v2.3)

**Date :** 31/12/2026 · **Statut :** validé avec modifications le 31/12/2026
**Exigences :** REQ-1.4, 4.1, 4.3, 4.4, 5.4, 5.6, 7.2, 7.8 ([PRD v2.3](../PRD.md)) · **Tests :** [cahier, module 27](../cahier_de_test.md) · **Origine :** [discovery §6](04_discovery_voyage_dabord.md)

## 1. But

Un voyage à Barcelone ne montre ni vaccin, ni visa, ni FCFA. Le voyage au Cameroun ne change pas. Rien de visuel n'est refait : le design system v3 s'en charge.

## 2. Ce qui change

| # | Aujourd'hui | Après |
|---|---|---|
| 1 | Toutes les destinations reçoivent les 14 tâches du Cameroun | Liste propre à chaque pays (§3) |
| 2 | Alerte visa et vaccin dès qu'une tâche contient le mot | Alerte seulement si la destination l'exige, y compris pour les anciens voyages |
| 3 | FCFA ajouté d'office en zone euro ; six devises proposées partout | L'euro et la devise du pays, rien d'autre ; en zone euro, ni équivalent, ni taux, ni convertisseur |
| 4 | « Côte d'Ivoire » tapé au clavier (apostrophe droite) n'est pas reconnu : voyage en euros, sans fuseau | Reconnu quelle que soit la frappe |
| 5 | Étape « profil du voyage », jamais utilisée | Supprimée : 2 étapes au lieu de 3 |
| 6 | Deux boutons finaux pour la même action, dont un sort de l'écran | Un seul : « Créer mon voyage » |
| 7 | « pour le Espagne » ; montants FCFA d'exemple écrits dans la page | Phrases sans article devant le pays ; page neutre avant le calcul |

## 3. Règles par destination

**Principe validé :** libre circulation dans l'espace Schengen, visa à prévoir ailleurs. Le profil peut préciser un passeport français ou camerounais, ce qui affine la règle.

| Pays | Sans passeport indiqué | Passeport français | Fièvre jaune | Paludisme | Source (date de la page) |
|---|---|---|---|---|---|
| France | Rien | Rien | | | |
| 28 autres pays Schengen | Pièce d'identité | Pièce d'identité | | | Commission européenne |
| Cameroun | Visa | **Visa** (aucun avec un passeport camerounais) | **Exigée** | Voir un médecin | diplomatie.gouv.fr (05/11/2026) |
| Côte d'Ivoire | Visa | **Visa** | **Exigée** | Voir un médecin | diplomatie.gouv.fr (15/09/2026) |
| Sénégal | Visa | Rien jusqu'à 90 j | Conseillée | Voir un médecin | diplomatie.gouv.fr (25/11/2026) |
| Maroc | Visa | Rien jusqu'à 90 j ; passeport obligatoire | | | diplomatie.gouv.fr (18/11/2026) |
| Japon | Visa | Rien jusqu'à 90 j | | | diplomatie.gouv.fr (24/09/2026) |
| Chine | Visa | Rien jusqu'à 30 j, jusqu'au 31/12/2028 | | | diplomatie.gouv.fr (08/12/2026) |
| États-Unis | Visa | **ESTA** jusqu'à 90 j | | | service-public F14079 (20/10/2025) |
| Canada | Visa | **AVE**, en avion | | | canada.ca (07/12/2026) |
| Autre pays | Visa | À vérifier | | | lien diplomatie.gouv.fr |

« Rien » veut dire que l'application ne propose pas de tâche ; elle n'écrit jamais « aucun vaccin » ni « aucun visa ».

### Tâches proposées

- **France (3) :** billets, logement, chargeur.
- **Schengen (5) :** les mêmes, plus pièce d'identité et carte européenne d'assurance maladie.
- **Ailleurs :** passeport, formalité d'entrée, billets, logement, assurance, adaptateur et batterie, prévenir sa banque ; puis, selon la fiche, vaccin, paludisme, répulsif, espèces à changer.
- **Cameroun (13) :** ses titres actuels, moins la trousse de soins. Deux notes corrigées : le paludisme renvoie au médecin ; l'assurance n'est plus dite obligatoire pour le visa, ce que la page officielle ne dit pas.

## 4. Conception

- **Nouveau module `src/domain/DestinationRules.js`** : les fiches (données) et une fonction `getRules(pays, { days, passports })`. Seul endroit qui connaît les formalités. À ajouter au précache du Service Worker.
- **`TodoService.createDefaultTodos(pays, { days, passports })`** compose la liste depuis la fiche. Plus de valeur par défaut « Cameroun ». Chaque tâche proposée porte une `key` facultative.
- **`ReminderService`** : retrouve la tâche par sa `key`, sinon par son ancien titre exact, puis demande à la fiche s'il faut alerter. Une tâche dont le titre a été écrit par l'utilisateur garde son alerte.
- **`GeographyData.findCountry`** : apostrophes et espaces normalisés. Formalités et devise n'utilisent qu'une correspondance exacte (nom, code ou « Cameroon »).
- **`BudgetEngine.getLocalCurrency`** renvoie `null` sans seconde devise. Dans `calculateSummary`, `localCurrency`, `localSymbol`, `localRate`, `ratePair` et les montants `…Local` valent alors `null`. `setPairRate` refuse avec un message clair.
- **`BudgetEngine.getSelectableCurrencies`** donne les devises proposées dans les écrans. Dirham et yen ajoutés aux devises gérées.
- **`TripService.createTrip`** n'ajoute plus XAF d'office.
- **Passeports :** colonne `passports` ajoutée au compte (migration additive), routes `GET` et `PUT /api/user/profile`, copie locale pour le hors-ligne et la démo.
- **Interface** : masquer les trois équivalents, la parenthèse de la répartition et le bloc convertisseur ; assistant à deux étapes.

Le serveur et la démo passent par les mêmes modules : une seule correction couvre les deux.

## 5. Risques

| # | Risque | Gravité | Parade | Test |
|---|---|---|---|---|
| R1 | Une règle est fausse ou périme : l'utilisateur est refoulé | Forte | Source et date dans chaque fiche ; « à vérifier » en cas de doute ; la note renvoie au site officiel ; relecture des fiches à chaque lot qui y touche | TC-DEST-008 |
| R2 | L'utilisateur a un autre passeport | Forte | Rien n'est supposé : hors Schengen, visa à prévoir tant qu'aucun passeport n'est indiqué. Pas de question de plus dans l'assistant | TC-DEST-004 à 007 |
| R3 | Le Cameroun perd une tâche ou une alerte | Forte | Test qui compare les 13 titres un à un ; tests existants conservés | TC-DEST-001 |
| R4 | Une vraie alerte disparaît sur un ancien voyage | Forte | Reconnaissance par ancien titre exact ; tâche personnelle toujours alertée | TC-DEST-010, 011 |
| R5 | Un écran plante parce que la seconde devise est absente | Moyenne | Passage en revue de tous les usages (budget, taux, convertisseur, partage, en-tête) | TC-MONO-001 à 006 |
| R6 | Un ancien voyage à Barcelone garde XAF dans ses devises | Faible | XAF ignoré, pas effacé ; une dépense saisie en FCFA reste juste | TC-MONO-003 |
| R7 | Un téléphone resté sur l'ancienne version envoie `activityPurposes` ou une tâche sans `key` | Faible | Champ ignoré, `key` facultative | TC-CRE-004 |
| R8 | Nouveau module absent du précache : application cassée hors ligne | Forte | Test de précache existant | TC-UI-010 |
| R9 | Styles de l'étape 2 supprimés à tort | Moyenne | `.purpose-*` sert aussi à la fenêtre **Partager** : on les garde | TC-LAY |
| R11 | Le passeport est une donnée personnelle | Moyenne | Pays seulement, jamais le numéro ; route réservée au compte ; absent du partage | TC-PASS-002, 003 |
| R12 | Le taux du dirham n'est pas fourni par le service de taux | Faible | Taux de départ réaliste, modifiable à la main ; message exact après actualisation | TC-MONO-007 |
| R10 | Mélange avec les corrections du 14 décembre, non commitées | Moyenne | Elles sont commitées d'abord, seules, tests verts | Étape 0 |

**Retour arrière :** la seule migration ajoute une colonne, que l'ancienne version ignore. Revenir à la version précédente suffit ; elle ignore `key` et rajoute elle-même le FCFA.

## 6. Nettoyage prévu dans ce lot

- **Code :** étape 2 de l'assistant (HTML et JS), bouton « Passer sans contact », `activityPurposes` dans `TripService` et `app.js`, repli « XAF », condition `isCameroon`. Le champ déjà enregistré dans d'anciens voyages reste en place, sans effet.
- **Tests :** deux vérifications de `activityPurposes` (`onboarding`, `wizard_and_v2`), et le test « voyage en zone euro : une devise secondaire existe », qui **imposait le défaut** : il est inversé.
- **Outil :** `take_screenshots.js`, qui clique sur l'étape supprimée.
- **Documents :** le guide utilisateur, qui promet le yen alors que l'application ne le gère pas.

## 7. Hors de ce lot

| Sujet | Où |
|---|---|
| Grèce, Portugal et autres pays dans la liste (déjà acceptés en les tapant) ; livre, franc suisse et autres monnaies européennes. D'ici là, ces budgets sont en euros seulement | Lot 2 |
| Tâches datées, alertes plus tôt (20 jours, c'est court pour un visa), une alerte à la fois, lien cliquable | Lot 2 |
| Corriger le titre ou les dates, supprimer un voyage | Lot 3 |
| Retirer d'un coup les fausses tâches d'un ancien voyage : elles se suppriment une par une | Non prévu |

## 8. Ordre de construction, après validation

0. Commiter seules les corrections du 14 décembre, suites vertes.
1. Écrire les tests du module 27 et les voir échouer.
2. Fiches par pays, reconnaissance du pays, tâches, alertes.
3. Devise unique, domaine puis écran.
4. Assistant à deux étapes.
5. Nettoyage (§6), documents.
6. Suite complète, contrôle réel à 390 px sur Barcelone et sur le Cameroun. Déploiement seulement sur accord.

**Terminé quand :** le module 27 est vert, aucune régression sur le reste, et les scénarios 12 et 13 du PRD sont vérifiés à l'écran.

## 9. Décisions du 31/12/2026

| # | Décision |
|---|---|
| V1 | Pas de passeport supposé : Schengen libre, visa à prévoir ailleurs ; passeport français ou camerounais facultatif dans le profil |
| V2 | On ne touche pas aux listes existantes : l'utilisateur ajoute et supprime |
| V4 | Plus de trousse de soins ; la liste des pays proposés est gardée telle quelle |
| V5 | Seulement les devises du pays et l'euro |
| V3 | En zone euro : l'euro seul, sans convertisseur |
