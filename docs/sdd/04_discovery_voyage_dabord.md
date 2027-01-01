# SDD, phase 1 : Discovery (chantier « Le voyage d'abord », v3)

**Date :** 31/12/2026 · **Entrée :** retours après usage réel sur un séjour complet · **Statut :** ✅ direction validée le 31/12/2026, apparence à refaire (décisions §8)
**Prototype cliquable :** [`prototypes/D-voyage.html`](../../prototypes/D-voyage.html) · **Chantier précédent :** [`02`](02_discovery_retours_utilisateurs.md)

## 1. Conclusion

L'application est fiable, mais elle a été conçue pour **un seul voyage** : trois semaines au Cameroun, vues comme un agenda. Pour devenir l'outil de tous les voyages, trois choses changent :

1. **Le budget devient le cœur**, avec une dépense notée en deux touches plus le montant.
2. **Le type de voyage pilote le contenu** (tâches, devises, catégories), au lieu d'un modèle Cameroun appliqué partout.
3. **L'accueil devient la liste des voyages et le bilan de l'année**, pas une page de présentation.

Le programme est allégé, l'onglet Contacts disparaît, l'export calendrier sort.

## 2. Ce que l'audit a trouvé

Mesures faites le 31/12/2026 sur l'application locale, en 390 × 844 px. Les 226 tests passent : ils vérifient que l'application fonctionne, pas qu'elle est pertinente ou rapide à utiliser.

### 2.1 Hors du Cameroun, l'application se trompe

Test : week-end du 10 au 12 janvier 2027 à Barcelone.

| Constat | Cause |
|---|---|
| Alerte rouge « Vaccin Fièvre Jaune obligatoire », alerte « visa pour le Espagne » | `ReminderService` cherche les mots « visa » et « fièvre jaune » dans les tâches |
| Tâches : paludisme, « euros à changer en FCFA », « informer sa banque du voyage au Cameroun », SIM Orange ou MTN | `TodoService.createDefaultTodos` : une liste unique, seule une note varie selon le pays |
| Budget en euros doublé d'un montant en FCFA, convertisseur EUR vers XAF | `BudgetEngine.getLocalCurrency` retombe sur `XAF` quand base et destination sont en euros |
| Grèce et Portugal absents ; Japon et Maroc déclarés en euros ; ni livre, ni franc suisse, ni yen, ni dirham | `GeographyData` : 11 pays ; `SUPPORTED_CURRENCIES` : 6 devises |

C'est le constat le plus grave : une fausse alerte sanitaire détruit la confiance dans toutes les autres.

### 2.2 Les parcours sont trop longs

| Parcours | Aujourd'hui | Cible (atteinte dans le prototype) |
|---|---|---|
| Noter une dépense | 5 à 7 touches, **libellé obligatoire au clavier**, 2 listes déroulantes, 5 champs | 2 touches + les chiffres |
| Retrouver les dépenses d'une catégorie | Impossible | 1 touche |
| Créer un voyage | 10 touches au minimum, 3 écrans, premier écran de 1 558 px | 7 touches, 4 écrans sans défilement |
| Détailler une activité | 7 champs, 3 listes, 1 215 px de haut | Titre, puis un jour si on veut |
| Voir la première activité du jour | Elle démarre à 774 px, la barre basse à 776 px : **invisible sans défiler** | Visible à l'ouverture |
| Voir ses dépenses | Première ligne à 1 070 px, sous le convertisseur | Catégories à l'écran dès l'ouverture |

### 2.3 Défauts et impasses

- **L'étape 2 de l'assistant ne sert à rien** : les profils cochés (`activityPurposes`) sont enregistrés puis jamais lus.
- **Bouton final de l'assistant hors écran** : il finit à 592 px sur un écran de 390 px.
- **Impossible de corriger un voyage** : ni titre, ni dates, ni suppression. `extendTrip` et `reduceTrip` existent mais aucun écran ne les appelle.
- **Pas d'échéance dans les tâches** : `dueDate` existe dans le modèle, pas dans l'interface. Les alertes ne peuvent donc pas être bonnes.
- **Dépenses triées par ordre de saisie**, pas par date.
- **À l'ouverture de la dépense, le focus est sur la croix de fermeture**, pas sur le montant.
- **Aucune vue d'ensemble** du séjour ni des voyages : la liste est cachée dans ⋯ puis Profil.

### 2.4 Pourquoi ça ne paraît pas fluide

Chaque action appelle `renderAll()`, qui reconstruit dix zones de l'écran. Rien ne peut donc s'animer d'un état à l'autre. `app.js` fait 3 588 lignes dans un seul fichier. Un habillage CSS ne corrigera pas cela : il faut un rendu par écran.

## 3. Tes retours, confrontés

| Ton retour | Verdict | Position retenue |
|---|---|---|
| Pas un agenda de ministre | **D'accord, avec un trou** | Un city trip a **plus** d'horaires fermes qu'un séjour au pays : vol, train, musée réservé. Deux objets : ce qui est **calé** (jour, heure) et les **envies** (sans date). Les quatre blocs horaires disparaissent. Le jour devient un filtre |
| L'export ne sert pas | **D'accord** | Retiré, avec les alarmes et les tests associés |
| Contacts limite inutiles | **D'accord sur l'onglet** | Remplacé par « Avec qui », de simples prénoms. Ne pas supprimer la notion de personne : en couple ou en bande, elle servira à savoir **qui a payé** |
| Une question par page au lieu de formulaires | **Oui pour créer un voyage, non pour une dépense** | Créer est rare : quatre pages courtes conviennent. Une dépense se note plusieurs fois par jour : cinq pages seraient plus lentes que le formulaire actuel. Un seul écran, montant puis catégorie, et la catégorie enregistre |
| Choisir les catégories et les modules à la création | **Non** | Ce serait un nouveau formulaire. Le type de voyage choisit à ta place, tu ajustes ensuite. Aucun écran « modules » |
| Scanner les factures | **Plus tard, et autrement** | Voir §4 |
| Historique et synthèse de l'année | **Oui, avec un préalable** | Le total n'est juste que si vols et logement sont notés. D'où le lien entre Préparer et Budget : cocher « Logement réservé » propose de noter son prix |
| Budget à enrichir en priorité | **D'accord** | Premier chantier après les corrections |
| « Pas de bug » | **À nuancer** | Aucun plantage, mais voyager au Cameroun masquait les défauts du §2.1 : l'application est réglée pour ce pays |

**Limite à garder en tête :** tout repose sur un utilisateur et un voyage. Avant de figer le lot 5, faire essayer l'application à deux ou trois compagnons de voyage.

## 4. Scan des factures : ce qui est vrai

- **Le coût n'est pas un obstacle.** Avec un petit modèle de vision (Claude Haiku 5.5 : 0,10 $ par million de jetons en entrée, 0,50 $ en sortie), un ticket revient à environ **0,1 centime** (4 500 jetons lus, 1 000 produits).
- **Le gain de temps est incertain.** Cadrer, attendre, vérifier prend plus longtemps que taper « 18,50 » et toucher « Manger ».
- **La meilleure piste est la capture de l'application bancaire.** En Europe on paie par carte : une seule capture contient plusieurs dépenses. L'application propose la liste, tu valides.
- **Limites :** il faut du réseau et une clé d'API côté serveur. Une capture bancaire est une donnée sensible envoyée à un tiers : accord explicite, image non conservée. Sur Android, le téléphone retenu, une application web installée peut recevoir une image par le menu « Partager » : la capture bancaire arriverait directement dans CapVoyage. À prouver par un essai sur appareil avant de construire.

Décision proposée : ne le construire qu'après un voyage fait avec la nouvelle saisie, si noter les dépenses pèse encore.

## 5. Produit cible

- **Accueil :** prochain voyage en grand, bilan de l'année (total, jours, coût par jour, répartition), voyages passés.
- **Créer :** où, quel genre (ville, plage, nature, au pays, itinérant), quand, avec qui. Le budget est facultatif.
- **Un voyage, trois onglets :**
  - **Préparer** : pourcentage de préparation (conservé, tu l'as utilisé), une seule alerte à la fois, tâches datées selon la destination.
  - **Programme** : calé et envies, filtre par jour.
  - **Budget** : reste et reste par jour, catégories cliquables, dépenses modifiables.
- **Bouton « + » permanent = une dépense**, depuis n'importe quel onglet.
- **Conversion** dans le pavé de saisie, seulement si le voyage a deux devises.

**Ce qu'on ne touche pas :** hors-ligne, synchronisation, annulation, connexion par code, partage en lecture seule, moteur de budget, charte Soleil (couleurs et polices).

**Pas de réécriture native.** Une application web installée suffit pour ce périmètre. À rouvrir seulement si le partage depuis d'autres applications ou les notifications deviennent indispensables.

## 6. Axes de travail

> **Regroupement proposé le 31/12/2026, à valider.** Les écrans des lots 2, 3 et 4 forment un seul lot, « tout le front », en trois mises en ligne ([spécification](08_spec_lot2_front.md)). Les nouvelles monnaies et le taux figé deviennent le lot 3 ; les lots 5, 6 et 7 deviennent 4, 5 et 6. Le tableau ci-dessous garde le découpage d'origine.

| Lot | Contenu | Taille | Terminé quand |
|---|---|---|---|
| **0. Corriger** ([spécification](06_spec_lot0_corrections.md)) | Tâches et alertes selon la destination, plus de FCFA hors zone, bouton de l'assistant, étape 2 inutile retirée. Commiter et déployer d'abord la phase 18, encore en attente | S | Un voyage à Barcelone ne montre ni vaccin, ni visa, ni FCFA (test) |
| **1. Budget** | Pavé de saisie, libellé facultatif, catégories cliquables, tri par date, reste par jour. Premier écran sorti de `app.js` | M | Dépense en 2 touches + chiffres, hors ligne compris |
| **2. Créer et préparer** | Quatre questions, type de voyage, listes par zone et par type, échéances, lien tâche vers dépense, modifier et supprimer un voyage, catalogue de pays et de devises élargi | L | Voyage créé en moins de 30 s sans clavier |
| **3. Accueil et bilan** | Mes voyages, synthèse annuelle, reprise du voyage au Cameroun, aide « Installer sur iPhone » (voir §7) | M | Le bilan 2026 est exact à partir des données existantes |
| **4. Programme allégé** | Calé et envies, fin des blocs, fin de l'onglet Contacts et de l'export `.ics` | M | Première activité visible sans défiler ; aucun contact existant perdu |
| **5. Qui a payé** | Prénoms, payeur, parts égales, solde entre voyageurs | M | Un week-end à quatre se solde sans autre application |
| **6. Capture et ticket** (**abandonné** le 31/12/2026) | Partage d'une capture bancaire ou photo d'un ticket, liste proposée puis validée | M | À confirmer après un voyage avec la nouvelle saisie |
| **7. Voyager à plusieurs** | Inviter un autre compte dans un voyage (exemple : son conjoint), chacun sur son téléphone. Périmètre à arbitrer, voir ci-dessous | L | À définir avec les arbitrages |

**Avant le lot 1 : le design system v3**, dans une conversation dédiée ([brief](05_brief_design_system_v3.md)). Les lots 1 à 4 l'attendent ; le lot 0 non.

Ordre : le lot 0 part tout de suite, il ne dépend d'aucun choix. Le lot 1 passe avant l'accueil parce que c'est l'usage quotidien. À la fin du lot 3, l'application convient déjà à un voyage en Europe.

### Lot 7 : à arbitrer avant toute spécification

> **Spécifié avec le lot 5 le 31/12/2026** : [« Qui a payé » et « Voyager à plusieurs »](10_spec_a_plusieurs.md). Les questions ci-dessous y ont une réponse.

Demande du 31/12/2026, notée pour plus tard. Les comptes existent déjà (connexion par code) ; ce qui manque, c'est qu'un voyage puisse appartenir à plusieurs comptes. Le lien de partage actuel reste en lecture seule et sans compte.

| Question | Options |
|---|---|
| Qu'est-ce qui est commun ? | Tout ; ou programme et préparation communs, avec des dépenses communes ou personnelles |
| Que peut faire l'invité ? | Tout modifier comme le propriétaire ; ou modifier sans pouvoir supprimer le voyage ni inviter |
| Comment inviter ? | Par e-mail ; ou par un lien à accepter une fois connecté |
| Et quand quelqu'un quitte le voyage ? | Ses dépenses restent ou non ; il garde ou non une copie |
| Le bilan de l'année | Chacun compte le total du voyage, ou seulement sa part |

**À savoir avant de trancher :**

- **Synchronisation :** le voyage est enregistré en entier, et un conflit fait choisir entre deux versions complètes ([ADR-003](../adr/ADR-003-synchro-hors-ligne.md)). Acceptable seul, pas à deux qui notent des dépenses le même jour. L'ADR est à réviser : c'est le plus gros du travail.
- **Accès :** seul le propriétaire lit et écrit aujourd'hui (REQ-SEC-1, [ADR-002](../adr/ADR-002-autorisation-serveur.md)). Il faudra une notion de membre.
- **Lien avec le lot 5 :** un prénom de « Avec qui » doit pouvoir être rattaché plus tard à un compte. À prévoir dès que `trip.companions` est créé, avec un identifiant stable et pas seulement un prénom.

## 7. Conséquences à prévoir

- **Modèle :** ajout de `trip.type`, `trip.companions` ; usage réel de `todo.dueDate` ; `expense.label` facultatif. Les neuf catégories de dépense passent à huit (« Frais bancaires & Change » rejoint « Autre »).
- **Données existantes :** les contacts et leurs numéros restent dans le voyage, consultables depuis « Avec qui ». Les activités datées deviennent « calé », les idées deviennent « envies ».
- **Serveur :** `/api/user/trips` doit renvoyer les totaux par catégorie pour le bilan.
- **Tests :** les tests de domaine restent ; les parcours navigateur de l'assistant, du programme et des contacts sont à réécrire. Ajouter un test par type de destination.
- **Documents :** ADR-011 (design system v3), ADR-012 (type de voyage et listes), ADR-013 (retrait de l'agenda, des contacts et de l'export), PRD v3. `PRODUCT.md` est déjà à jour. À réviser aussi : REQ-2.x, 3.x, 7.4, 7.7.
- **Icône :** elle n'existe qu'en SVG ; prévoir des PNG, dont une version « maskable » pour Android et une de 180 × 180 pour l'iPhone (`apple-touch-icon` pointe aujourd'hui vers un SVG, qu'iOS ne prend pas en charge). À faire avec l'icône du design system v3.
- **Aide « Installer sur iPhone » (lot 3) :** iOS ne propose jamais l'installation. Un court rappel, visible seulement sur iPhone quand l'application n'est pas installée, et refermable pour de bon : Safari, Partager, « Sur l'écran d'accueil ». Prévenir qu'il faudra se reconnecter dans l'application installée. À essayer sur un vrai iPhone, au plus tard avant le lot 7.

## 8. Décisions du 31/12/2026

| # | Décision |
|---|---|
| Q1 | Parcours du prototype D retenus, **apparence rejetée** : il faut un design system au niveau des meilleures applications des stores |
| Q2 | Une dépense se saisit sur un seul écran : montant, puis catégorie |
| Q3 | L'onglet Contacts disparaît, les prénoms restent |
| Q4 | « Qui a payé » : oui, dans un lot à part (lot 5) |
| Q5 | Téléphone de référence : **Android** |
| Q6 | Scan : la capture bancaire d'abord, le ticket ensuite, au lot 6. **Abandonné le 31/12/2026** |

## 9. Règle de travail : aucun code avant la spécification

Chaque lot suit les mêmes étapes, et le suivant ne commence pas avant la fin du précédent :

1. **Spécifier** : PRD (exigences ajoutées, modifiées, **supprimées**), critères d'acceptation, ADR si une décision change.
2. **Prévoir les risques** : données existantes, hors ligne, conflit de synchronisation, partage, retour arrière. Un risque sans parade bloque le lot.
3. **Écrire les tests** dans le cahier de test : cas nominal, erreurs, limites, et au moins une destination par zone (France, Europe, Cameroun, reste du monde).
4. **Validation** de la spécification par l'utilisateur.
5. **Construire**, tests d'abord.
6. **Nettoyer** : retirer code, styles, tests et documents rendus inutiles par le lot. Rien de mort ne passe au lot suivant.
7. **Vérifier** : toutes les suites, puis un contrôle réel à 390 px. Déployer, puis essayer sur le téléphone.

### Risques déjà connus

| Risque | Lot | Parade |
|---|---|---|
| Un voyage créé avec l'ancienne version garde ses fausses tâches | 0 | Corriger les alertes à l'affichage ; ne jamais supprimer une tâche sans accord |
| Un téléphone resté sur l'ancienne version renvoie un voyage à l'ancien format | 1, 2, 4 | Champs ajoutés toujours facultatifs, lecture tolérante, test de compatibilité |
| Le voyage au Cameroun perd des données | 2, 4 | Sauvegarde avant déploiement, essai de la migration sur une copie |
| Règles de visa ou de santé fausses ou périmées | 0, 2 | Aucune obligation affirmée : « à vérifier » avec un lien officiel, sauf cas sourcé et daté |
| Total de l'année faussé par les taux | 3 | Montant converti figé avec le taux du voyage |
| Refonte visuelle et code neuf en même temps | 1 | Un écran à la fois, anciens et nouveaux jetons côte à côte le temps de la transition |

### Candidats au nettoyage

`activityPurposes` et l'étape 2 de l'assistant (lot 0) ; `IcsService`, alarmes et bouton d'export, blocs horaires, modèles d'activité, import de contacts, `getMorningBrief` (lot 4) ; styles d'avant Soleil encore présents dans `style.css` (au fil des écrans) ; prototypes A, B et C (après validation du design system). Chacun sera vérifié avant suppression.
