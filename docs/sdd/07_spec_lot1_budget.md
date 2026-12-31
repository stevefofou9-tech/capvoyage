# Spécification du lot 1 : budget (v2.4)

**Date :** 31/12/2026 · **Statut :** validée, construite et testée le 31/12/2026 ; en ligne depuis le 31/12/2026, à essayer sur Android
**Exigences :** REQ-5.2, 5.3, 5.4 révisées, REQ-5.7 à 5.10, REQ-UX-1 révisée, REQ-UX-7 ([PRD v2.4](../PRD.md)) · **Tests :** [cahier, module 28](../cahier_de_test.md) · **Origine :** [discovery §6](04_discovery_voyage_dabord.md) · **Apparence :** [ADR-011 « Cap »](../adr/ADR-011-design-system-v3.md)

## 1. But

Noter une dépense en 2 touches plus les chiffres, d'une main, avec ou sans réseau. Savoir d'un coup d'œil ce qu'il reste, et combien par jour.

Ce document décrit le **fonctionnement**. L'apparence vient de « Cap » (`DESIGN.md`), accepté le 31/12/2026 et installé dans l'application par ce lot.

## 2. Ce qui change

| # | Aujourd'hui | Après |
|---|---|---|
| 1 | 5 à 7 touches, libellé obligatoire au clavier, 2 listes déroulantes | « + », les chiffres, la catégorie : elle enregistre |
| 2 | « Dépense » seulement dans l'onglet Budget | « + » présent sur les quatre onglets |
| 3 | Trois montants de même importance | Un seul chiffre domine : ce qu'il reste. Dessous, le reste par jour |
| 4 | Catégories affichées, pas cliquables | Toucher une catégorie montre ses dépenses |
| 5 | Dépenses dans l'ordre de saisie | Par date, la plus récente en haut, regroupées par jour |
| 6 | Deux petits boutons par dépense (modifier, supprimer) | Toucher la ligne ouvre la dépense ; la suppression est dedans |
| 7 | Bloc convertisseur au milieu de l'écran | L'équivalent s'affiche pendant la saisie. Le taux tient sur une ligne, modifiable |
| 8 | Sans budget, le voyage est « dépassé » dès la première dépense | Sans budget, l'écran montre ce qui est dépensé et propose d'en fixer un |
| 9 | Neuf catégories | Huit : « Frais bancaires & Change » s'affiche dans « Autre » |
| 10 | Le geste retour d'Android quitte l'application | Il ferme d'abord la saisie ou la liste ouverte |

## 3. Règles de fonctionnement

### 3.1 Noter une dépense

1. « + » ouvre la saisie : date, montant, pavé de chiffres, huit catégories. Rien d'autre.
2. Toucher une catégorie **enregistre et ferme**. Sans montant, rien n'est enregistré et « Tape d'abord le montant » s'affiche.
3. Un message confirme (« 18,50 €, manger ») pendant 6 secondes avec **Préciser** et **Annuler**. Si la date n'est pas aujourd'hui, le message la répète.
4. **Préciser** ouvre la dépense en modification, seul endroit où l'on peut taper un libellé. Sans libellé, la dépense porte le nom de sa catégorie.

| Sujet | Règle |
|---|---|
| **Voyage** | La saisie rappelle la ville (« Combien, pour Barcelone ? ») : on ne note pas dans le mauvais voyage |
| **Date proposée** | Aujourd'hui, à l'heure de la destination. Voyage terminé : son dernier jour |
| **Autre date** | La puce de date ouvre un calendrier. Futur bloqué, dates d'avant le départ acceptées (billets, logement) |
| **Devise proposée** | Avant le départ, celle du budget ; à partir du départ, celle du pays. Jamais « la dernière utilisée » : 5 000 FCFA noté en euros fausserait tout le budget |
| **Changer de devise** | Une puce, visible seulement s'il y a deux devises. Les chiffres tapés restent, sans conversion ; les centimes disparaissent si la devise n'en a pas |
| **Équivalent** | Affiché sous le montant quand la devise n'est pas celle du budget |
| **Limites** | 9 chiffres avant la virgule, 2 après. Pas de virgule en FCFA ni en yen |
| **Double appui** | Une seule dépense enregistrée |
| **Fermer sans enregistrer** | Le montant est retrouvé à la réouverture, tant que l'application reste ouverte |
| **Ordinateur** | Le clavier physique fonctionne (chiffres, virgule ou point, retour arrière, Échap) |

### 3.2 Modifier et supprimer

- Même écran, avec en plus le libellé, un bouton « Enregistrer » et une corbeille. Ici, toucher une catégorie la sélectionne sans enregistrer.
- Le premier chiffre tapé remplace l'ancien montant ; retour arrière le corrige.
- Ce que l'utilisateur ne touche pas ne change pas : une ancienne dépense « Frais bancaires & Change » ou en dollars garde sa catégorie et sa devise.
- Modifier et supprimer sont annulables.

### 3.3 L'écran Budget

| Moment | Chiffre principal | Dessous |
|---|---|---|
| Avant le départ | « Il te reste » budget moins dépensé | reste ÷ nombre de jours du voyage, « sur place » |
| Pendant | « Il te reste » | reste ÷ jours restants, **aujourd'hui compris**, « jusqu'à samedi » |
| Budget dépassé | « Tu as dépassé de » | le budget prévu ; pas de montant par jour |
| Après | « Il est resté » | le budget prévu |
| Sans budget | « Tu as dépensé » | pendant : proposer 300, 600, 1 000, 2 000 ou « Autre » ; après : la moyenne par jour |

- Le montant par jour est arrondi **vers le bas** : il ne promet jamais plus que le reste. Sous 10 €, il garde ses centimes.
- Dessous : la barre de répartition, les catégories (les quatre premières, puis « autres catégories »), les quatre dernières dépenses, et « Voir les N dépenses ».
- Toucher une catégorie ouvre la liste filtrée : total, nombre, part du voyage, dépenses par jour. On change de catégorie par des puces.
- Fixer ou changer le budget utilise le même pavé, avec le choix de la devise s'il y en a deux. Les montants proposés d'avance ne le sont qu'en euros. Valider sans montant retire le budget.
- Une ancienne dépense datée dans le futur reste en tête de liste ; sans date, elle va à la fin, sous « Sans date ».
- Voyage à deux devises : l'équivalent du chiffre principal, et une ligne « 1 € = 655,957 FCFA » qui ouvre le réglage du taux. « Actualiser les taux » y est rangé.
- **Lien de partage :** même écran en lecture seule, sans « + », sans modification, sans réglage du taux.

### 3.4 Les huit catégories

| Affichée | Enregistrée (inchangée) |
|---|---|
| Manger | `Nourriture/Resto` |
| Transport | `Transport` |
| Logement | `Hébergement` |
| Sorties | `Activités/Sorties` |
| Achats | `Achats/Cadeaux` |
| Santé | `Santé/Formalités` |
| Internet | `Connexion internet` |
| Autre | `Autre`, plus `Frais bancaires & Change` et toute valeur inconnue |

Seul l'affichage change. Aucune donnée n'est réécrite : le voyage au Cameroun garde ses dépenses à l'identique, et un téléphone resté en v2.3 continue de les lire.

## 4. Conception

- **`src/domain/BudgetView.js`** (nouveau, sans écran) : les huit groupes, le tri et le regroupement par jour, le reste par jour, la date et la devise proposées.
- **`src/domain/AmountInput.js`** (nouveau, sans écran) : ce que devient le montant à chaque touche. Testable sans navigateur.
- **`src/ui/budget.js`** (nouveau) : l'écran Budget, la liste et la saisie, sortis de `app.js`. Il reçoit ce dont il a besoin (voyage, enregistrement, message) et ne connaît pas le reste de l'application.
  - **Placé directement dans `src/ui/`** : le numéro de version de l'application ne tient compte que de ce niveau. Dans un sous-dossier, une correction ne serait jamais proposée aux téléphones.
- **Rendu :** enregistrer une dépense met à jour le Budget et l'en-tête, plus `renderAll()`. Les autres onglets ne sont pas reconstruits.
- **`BudgetEngine` :** libellé facultatif (`''`) ; montant arrondi aux décimales de la devise et refusé s'il vaut zéro ; `setBudget` accepte 0, qui signifie « pas de budget » ; `isOverBudget` toujours faux sans budget ; une dépense non convertible compte pour 0 au lieu de rendre le total illisible.
- **Fenêtres :** la saisie et la liste sont des `<dialog>` ouverts par `showModal()`. Chrome sur Android les ferme de lui-même au geste retour ([documentation Chrome](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/platform-controls-dismiss-dialog.md.txt)). Aucun historique à gérer. Le calendrier est une fenêtre à part, ouverte par-dessus : le retour ramène au montant. À confirmer sur ton téléphone.
- **« + » :** bouton rond au-dessus de la barre basse, à droite. « Cap » le place dans la barre, mais elle porte encore quatre onglets et déborderait à 320 px. Il la rejoindra au lot 4, quand l'onglet Contacts partira.
- **Modèle :** aucun champ ajouté, aucune migration.

**Écart assumé avec le prototype :** pas de mention « à envoyer » sur chaque dépense. La synchronisation porte sur le voyage entier ; l'indicateur de l'en-tête dit déjà la vérité.

## 5. Risques

| # | Risque | Gravité | Parade | Test |
|---|---|---|---|---|
| B1 | Une dépense est perdue ou enregistrée deux fois | Forte | Enregistrement sur l'appareil avant l'animation ; double appui ignoré ; hors ligne identique | TC-DEP-012, 013, 017 |
| B2 | Mauvaise devise : 5 000 € au lieu de 5 000 FCFA | Forte | Devise proposée selon le moment, symbole à côté du montant, équivalent en dessous, « Annuler » | TC-DEP-005, 014 |
| B3 | Le voyage au Cameroun change de chiffres | Forte | Aucune donnée réécrite ; total, reste et liste comparés avant et après sur un voyage complet | TC-DEP-001, 002 |
| B4 | Enregistrement par erreur, puisque la catégorie valide | Moyenne | Message de 6 s avec « Annuler » et « Préciser » ; ligne modifiable ensuite | TC-DEP-011 |
| B5 | Dépense notée dans le mauvais voyage | Moyenne | Ville rappelée dans la saisie. Le choix automatique du voyage en cours viendra au lot 3 | TC-DEP-011 |
| B6 | Mauvais jour : décalage horaire, minuit | Moyenne | Date de la destination, toujours visible dans la saisie | TC-DEP-006 |
| B7 | Le reste par jour trompe | Moyenne | Règle écrite (§3.3), arrondi vers le bas, rien d'affiché si dépassé | TC-DEP-003, 004 |
| B8 | Le geste retour quitte l'application au lieu de fermer la saisie | Moyenne | `<dialog>` natif, montant conservé. Si l'essai échoue sur le téléphone : ajouter une entrée d'historique | TC-DEP-016, REC-34 |
| B9 | Nouveaux fichiers absents hors ligne, ou mise à jour non détectée | Forte | Fichiers à plat, ajoutés au précache, cache `v12` ; test du numéro de version | TC-UI-013 étendu, TC-DEP-018 |
| B10 | Deux apparences mélangées pendant plusieurs lots | Moyenne | Couleurs et police « Cap » appliquées à toute l'application dès ce lot (décision D1) | TC-UX-009, TC-LAY |
| B11 | `--surface` change de sens entre « Soleil » et « Cap » | Moyenne | Renommer l'ancien d'abord, dans un commit séparé, sans changement visible | TC-UX-009 |
| B12 | « Cap » est retouché pendant la construction | Faible | Règles et calculs d'abord, ils n'en dépendent pas ; écran ensuite ; `DESIGN.md` fait foi | Ordre du §8 |
| B14 | Un lecteur du lien de partage peut agir sur le budget | Moyenne | Écran en lecture seule ; le serveur refuse déjà toute écriture (REQ-SEC-2) | TC-DEP-020 |
| B13 | Un téléphone resté en v2.3 reçoit une dépense sans libellé | Faible | Titre vide à l'écran, montant et total justes ; la mise à jour est proposée d'elle-même | TC-DEP-007 |

**Retour arrière :** remettre la v2.3 suffit. Deux défauts d'affichage resteraient : une ligne sans titre pour une dépense sans libellé, et « dépassé » pour un voyage sans budget. Aucun montant perdu.

## 6. Nettoyage prévu dans ce lot

- **Écran :** ancienne fenêtre de dépense (cinq champs), trois cartes de montants, bloc convertisseur, fenêtre du budget, et leurs styles.
- **`app.js` :** `renderBudget`, `openExpenseDialog`, `EXPENSE_ICONS`, les gestionnaires du convertisseur et leurs références.
- **Styles « Soleil » :** seulement ceux que plus aucun écran n'utilise.
- **Documents :** guide utilisateur (étapes 2 et 5), licences des polices.
- **Non touchés :** `take_screenshots.js` et `test_all_screens.js`, scripts personnels hors du dépôt. Le second ouvre encore l'ancienne fenêtre de dépense : il n'est plus utilisable tel quel, le module 28 le remplace pour le budget.

## 7. Hors de ce lot

| Sujet | Où |
|---|---|
| **Figer le taux du jour de chaque dépense.** Aujourd'hui, changer un taux recalcule aussi le passé : 17 200 yens notés 100 € passent à 114,67 € si le taux va de 172 à 150. Sans effet en euros ni en FCFA | Lot 2, avec les nouvelles devises |
| Budget facultatif à la création, « Logement réservé » qui propose de noter son prix | Lot 2 |
| Choix automatique du voyage en cours, bilan de l'année | Lot 3 |
| Qui a payé | Lot 5 |
| Capture bancaire, photo d'un ticket | Lot 6 |
| Thème sombre : prêt dans « Cap », activé quand tous les écrans seront passés | Lot 4 |
| Budget par catégorie, dépenses récurrentes, recherche dans les dépenses | Non prévu |

## 8. Ordre de construction, après validation

1. Écrire les tests du module 28 et les voir échouer.
2. Règles et calculs : `BudgetView`, `AmountInput`, `BudgetEngine`. Aucun changement visible.
3. Jetons, police et icônes de « Cap », selon D1.
4. La saisie et le « + ».
5. L'écran Budget et la liste.
6. Nettoyage (§6), documents.
7. Suite complète, contrôle à l'écran sur Barcelone et sur le Cameroun, puis essai sur ton Android. Mise en ligne seulement sur accord.

**Terminé quand :** une dépense se note en 2 touches plus les chiffres, réseau coupé compris ; le module 28 est vert ; le voyage au Cameroun affiche le même total et le même reste qu'avant.

## 9. Décisions

Retenues le 31/12/2026 : les trois recommandations.

| # | Question | Réponse retenue |
|---|---|---|
| D1 | « Cap » : toute l'application change de couleurs et de police dès ce lot, ou seulement l'écran Budget ? | **Toute l'application**, en thème clair. Sinon tu passes du cuivre au bleu d'un onglet à l'autre jusqu'au lot 4. Les écrans gardent leur organisation ; seule celle du Budget change. L'ADR-011 prévoit une migration écran par écran : ce lot s'en écarte pour les couleurs, la police et les icônes. Les écrans non refaits lisent les jetons « Cap » par des noms de passage, à retirer au fil des lots 4 et 5 |
| D2 | Ton budget comprend-il les billets et le logement ? | **Oui, tout compris.** Une fois notés, ils sont déduits, et le reste par jour devient ce que tu peux vraiment dépenser sur place |
| D3 | Après une dépense notée depuis Programme : aller au Budget ou rester où tu étais ? | **Aller au Budget**, comme dans le prototype : tu vois tout de suite ce qu'il reste. À confirmer en l'essayant |

## 10. Trouvé en construisant

| Constat | Suite |
|---|---|
| Un FCFA n'a pas de centimes : 65 595,7 FCFA devient 65 596 | Un test existant attendait la décimale : valeur corrigée. Les dépenses déjà enregistrées gardent leur montant exact |
| La police « Cap » est plus large : « Côte d'I… », « États-U… » et « Program… » coupés | Corrigé, et vérifié par `TC-LAY` à toutes les largeurs |
| Deux messages « Annuler » empilés après deux dépenses rapprochées | Un seul message à la fois : le plus récent |
| Le message « Annuler » passait sous la liste ouverte | Il s'affiche dans la fenêtre du dessus |
| À l'ouverture de Programme, le « + » peut mordre sur un bouton de la page | Il est détaché par un filet blanc, et ne recouvre plus rien une fois en bas de page (`TC-LAY`, quatre onglets) |
