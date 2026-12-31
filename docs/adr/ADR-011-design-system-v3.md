# ADR-011 : Design system v3 « Cap »

**Statut :** Accepté le 31/12/2026, intégration dans `src/` à faire · **Date :** 31/12/2026 · **Remplace :** ADR-010 (« Soleil »)

## Contexte
Les retours du voyage réel ont recentré le produit sur le budget, avec un agenda et des contacts allégés. « Soleil » a rendu l'interface cohérente, mais son apparence (fond crème, accent cuivre, cartes blanches partout) ne tient pas le niveau visé : une application premium de 2026, utilisée d'une main sur Android. Le brief (`docs/sdd/05_brief_design_system_v3.md`) demande un remplacement, pas un raffinement.

Trois directions ont été montrées avec les mêmes contenus (`prototypes/E-directions.html`). La direction A, « Cap », a été retenue avec trois corrections : dater une dépense d'un autre jour qu'aujourd'hui ou hier, écarter tout bleu qui tire au violet sur fond sombre, donner une icône à « Nouveau voyage ».

## Décision
1. **Un chiffre domine l'écran.** Le reste à dépenser est la signature. Les listes n'ont ni carte ni filet : l'espace sépare.
2. **Une seule couleur pour agir**, un bleu franc : `#0a4ed1` en clair, `#7ab8ff` en sombre. Le noir marque une sélection, les teintes de catégorie ne servent qu'aux catégories.
3. **L'identité d'un voyage est calculée** : un fond profond parmi sept, tiré du nom, et un cadran dont l'aiguille montre le cap réel depuis la ville de départ. Ville inconnue : cadran sans aiguille.
4. **Jetons à deux niveaux** (valeurs, puis rôles). Le sombre ne redéfinit que les rôles. Tailles de texte en `rem` : le réglage du téléphone est respecté jusqu'à 200 %.
5. **Une seule police**, Onest (SIL OFL, 34 Ko, woff2 latin, hébergée).
6. **La date d'une dépense est toujours visible** dans la saisie. La puce ouvre un calendrier : le séjour est teinté, le futur bloqué, une date d'avant le départ acceptée. Une date autre qu'aujourd'hui est répétée dans le message de confirmation.
7. **Le mouvement explique** : le montant part vers sa catégorie, le reste se recompte. 120, 220 ou 320 ms, uniquement `transform` et `opacity`, sans objet si la personne réduit les animations.

Référence vivante : `prototypes/E-system.html`. Prototype : `prototypes/E-premium.html`.

## Alternatives écartées
- **B « Étoffe »** (un tissu imprimé par voyage, bandes bord à bord) : expressive, donc fatigante à la dixième dépense du jour.
- **C « Pleine largeur »** (le chiffre remplit l'écran, le fond change avec le budget) : clivante, et un écran entier qui vire au corail culpabilise en vacances.
- **Raffiner « Soleil »** : exclu par le brief.
- **Garder l'indigo et le prune de la première version de Cap** : perçus violets sur fond sombre, y compris dans les fonds de voyage.
- **Un sélecteur de date natif** : son apparence change selon les téléphones, il n'affiche pas le séjour, et le brief exclut les contrôles natifs.

## Correspondance des jetons
| « Soleil » | « Cap » | Remarque |
|---|---|---|
| `--paper` | `--bg` | blanc ou presque noir |
| `--surface` | `--raised` | feuilles seulement, plus de cartes |
| `--sunken` | `--surface` | attention : même nom, autre rôle |
| `--line` | `--line` | piste de jauge, bouton désactivé |
| `--line-strong` | `--edge` | contour de contrôle, au moins 3:1 |
| `--ink` | `--ink` | |
| `--ink-2`, `--ink-3` | `--ink-2` | un seul gris de texte, 7:1 ou plus |
| `--accent`, `--accent-press`, `--on-accent` | `--action`, `--action-press`, `--on-action` | |
| `--accent-soft`, `--accent-ink` | supprimés | la sélection utilise `--ink` sur `--bg` |
| `--pos`, `--pos-ink` / `--pos-soft` | `--ok` / `--ok-soft` | |
| `--warn`, `--warn-ink` / `--warn-soft` | `--warn` / `--warn-soft` | |
| `--neg` / `--neg-soft` | `--neg` / `--neg-soft` | valeurs changées |
| `--focus`, `--scrim`, `--ease` | mêmes noms | |
| `--f-body`, `--f-head` | `--font` | |
| `--t-title-s` | `--t-lead` | |
| `--t-display` | `--t-amount`, `--t-hero` | réservés aux montants |
| `--t-caption` à `--t-large` | mêmes noms | de px à rem |
| `--s1` à `--s10` | mêmes noms, plus `--s16` | |
| `--gutter` | `--s5` | 20 px au lieu de 16 |
| `--r-md`, `--r-lg`, `--r-pill` | mêmes noms | 18 et 28 px ; ajout de `--r-sheet`, `--r-thumb`, `--r-fab` |
| `--h-dense` | supprimé | 48 px au minimum partout |
| `--h-md`, `--h-lg` | mêmes noms | 48 et 58 px ; ajout de `--h-key`, `--h-row`, `--h-nav`… |
| `--e1`, `--e2`, `--e3` | `--e-toast` | une seule ombre |
| `--rail` | `--rail` | 264 px |
| aucun | `--c-food` à `--c-more`, `--trip`, `--bar`, `--m-*` | catégories, voyage, message, durées |

`--surface` change de sens : à l'intégration, renommer l'ancien avant d'introduire le nouveau.

## Tests à faire évoluer (`tests/ui/design_rules.test.js`)
| Test | Évolution |
|---|---|
| TC-UX-008, bloc v2.1 en jetons | disparaît avec le bloc v2.1 |
| TC-UX-008, plafond de 80 couleurs hors `:root` | viser 0 |
| TC-UX-008, `REQ-UX-1` à `4` dans `DESIGN.md` | garder les identifiants, y compris `REQ-UX-5` |
| TC-UX-009, liste des jetons obligatoires | remplacer par la liste « Cap » |
| TC-UX-009, aucun `var()` orphelin | inchangé ; tenir compte de `--c` et `--trip`, posés par classe |
| TC-UX-009, contrastes | nouvelles paires, dans les deux thèmes |
| TC-UX-009, aucun `border-radius` en dur | inchangé (`50%` et `0` admis) |
| TC-UX-009, bloc « Soleil » en jetons | s'applique au bloc « Cap » |
| TC-UX-009, cliquet du texte sous 13 px | passer à 0, et lire les `rem` |

À ajouter : mise en page à 200 % de taille de texte et dans les deux thèmes, dépense datée d'un autre mois, voyage créé en sept touches.

## Conséquences
- ➕ Clair et sombre viennent des mêmes rôles : un écran nouveau obtient les deux sans travail en plus.
- ➕ Page complète d'environ 110 Ko, police comprise, sans dépendance.
- ➖ La migration touche tous les écrans ; elle suit les lots 1 à 4 du brief plutôt qu'une bascule d'un coup.
- ➖ L'aiguille suppose une ville de départ connue (Paris dans le prototype) : à demander ou à déduire.
- ➖ Fluidité et vibration restent à confirmer sur un vrai téléphone Android.
