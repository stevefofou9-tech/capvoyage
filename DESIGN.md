---
name: CapVoyage
description: Compagnon de voyage et de budget, design system « Cap » (blanc ou presque noir, un chiffre dominant, un bleu pour agir, une boussole qui pointe vers la destination)
colors:
  bg: "#ffffff"
  surface: "#f1f3f6"
  raised: "#ffffff"
  line: "#e3e6ec"
  edge: "#7b8494"
  ink: "#0e1118"
  ink-2: "#4c5463"
  action: "#0a4ed1"
  action-press: "#083fa9"
  on-action: "#ffffff"
  ok: "#086341"
  ok-soft: "#dff3e9"
  warn: "#6f4300"
  warn-soft: "#ffefcc"
  neg: "#a51424"
  neg-soft: "#fde6e7"
  bg-dark: "#0c0e13"
  surface-dark: "#181b22"
  line-dark: "#262a33"
  edge-dark: "#8a93a3"
  ink-dark: "#f3f5f9"
  ink-2-dark: "#aab2c0"
  action-dark: "#7ab8ff"
  action-press-dark: "#a3ceff"
  on-action-dark: "#04172e"
  ok-dark: "#5fd9a0"
  ok-soft-dark: "#12342a"
  warn-dark: "#f5c05c"
  warn-soft-dark: "#3a2c0e"
  neg-dark: "#ff9a9e"
  neg-soft-dark: "#43181d"
  cat-food: "#d64a1c"
  cat-train: "#a87400"
  cat-home: "#0c8064"
  cat-ticket: "#8238c9"
  cat-bag: "#c92476"
  cat-heart: "#08809f"
  cat-wifi: "#64720a"
  cat-more: "#5d6675"
  cat-food-dark: "#ff9468"
  cat-train-dark: "#f0bd3f"
  cat-home-dark: "#4fd0ab"
  cat-ticket-dark: "#c39bff"
  cat-bag-dark: "#ff8dbf"
  cat-heart-dark: "#5cc9ec"
  cat-wifi-dark: "#c0d24a"
  cat-more-dark: "#aab3c2"
  trip-0: "#0b4a86"
  trip-1: "#0d5a4c"
  trip-2: "#8c1d3f"
  trip-3: "#664708"
  trip-4: "#8a350b"
  trip-5: "#0a5470"
  trip-6: "#34501a"
typography:
  hero:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "4.75rem"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.045em"
  amount:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "4.25rem"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.045em"
  large:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 700
    lineHeight: 1.2
  lead:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
  body:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.4
  small:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "0.875rem"
  caption:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "0.8125rem"
rounded:
  thumb: "14px"
  md: "18px"
  fab: "22px"
  lg: "28px"
  sheet: "32px"
  pill: "999px"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "20px"
  s6: "24px"
  s8: "32px"
  s10: "40px"
  s16: "64px"
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.md}"
    height: "58px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "58px"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "48px"
  chip-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.bg}"
    rounded: "{rounded.pill}"
    height: "48px"
---

# Design System : CapVoyage « Cap »

Décision : [ADR-011](docs/adr/ADR-011-design-system-v3.md), validée le 31/12/2026. Référence vivante : [`prototypes/E-system.html`](prototypes/E-system.html) (jetons et composants, tous états, deux thèmes). Parcours : [`prototypes/E-premium.html`](prototypes/E-premium.html). Valeurs complètes : [`prototypes/e/cap.css`](prototypes/e/cap.css).

> **Toute l'application suit ce document** (v3.0), en clair et en sombre selon le réglage du téléphone. Spécification : [lot 2](docs/sdd/08_spec_lot2_front.md). Maquette de la « Direction 1 » : [`prototypes/F-identite.html`](prototypes/F-identite.html).

## Overview

CapVoyage aide à préparer un voyage, puis à tenir son budget sur place, d'une main, parfois sans réseau.

1. **Un chiffre domine l'écran.** Le reste à dépenser est la signature. Un seul élément dominant par écran, repéré en moins d'une seconde.
2. **Toucher plutôt que saisir.** Une dépense : deux touches plus les chiffres. Un voyage : sept touches, sans clavier.
3. **Le voyage a une identité calculée** : une couleur tirée de son nom et une aiguille au cap réel. Aucune photo à charger. Cette couleur remplit le haut de chaque écran du voyage, la boussole derrière ; les listes sont dessous, sur une feuille blanche arrondie.
4. **Clair et sombre sont conçus ensemble**, à partir des mêmes rôles.
5. **Hors ligne.** Police et icônes sont servies par l'application.

## Colors

- **Fond et texte** : `bg` (écran), `surface` (puces, champs, tuiles), `raised` (feuilles), `line` (piste de jauge, bouton désactivé), `edge` (contour de contrôle, 3:1 au moins), `ink` (texte), `ink-2` (texte secondaire, 7:1 au moins).
- **Action** : `action`, bleu franc en clair, bleu ciel en sombre. Il ne sert qu'à agir. Sur la couleur d'un voyage, l'action principale est un bouton blanc, texte `ink`. Jamais d'indigo ni de prune : ils paraissent violets sur fond sombre.
- **Sélection** : `ink` sur `bg` inversés, pas le bleu. Dans un voyage, l'onglet actif et le jour choisi prennent la couleur du voyage.
- **États** : `ok` (fait), `warn` (hors ligne, à envoyer), `neg` (dépassé, en retard, conflit, suppression).
- **Catégories** : huit teintes, toujours avec une icône et un libellé. Elles ne servent qu'aux dépenses.
- **Voyage** : sept fonds profonds, texte blanc à 7:1, communs aux deux thèmes. Deux voyages de la liste ne partagent pas la même couleur tant qu'il en reste.

Contrastes : 4,5:1 pour le texte, 7:1 pour les montants et textes clés, dans les deux thèmes.

**Ce que le sombre ajuste en plus des rôles :** dans une feuille, les aplats prennent le ton du trait (`surface` = `line`), sinon ils disparaissent sur `raised` ; une couleur de voyage utilisée en texte ou en trait sur le fond (onglet actif, fil du programme) est éclaircie avec `ink`.

## Typography

Une seule police, **Onest** (SIL OFL, woff2 latin hébergée), graisses 400 à 700, chiffres tabulaires. Les tailles sont en `rem` : le réglage du téléphone est respecté jusqu'à 200 %. Minimum 13 px (`caption`).

- `hero` et `amount` sont réservés aux montants. Centimes et devise s'écrivent à moitié taille, en `ink-2`, ou en blanc sur la couleur du voyage.
- Un montant se réduit avant de déborder. Il n'est jamais coupé ni replié.
- Les libellés passent à la ligne, ils ne sont jamais tronqués.

## Layout

- **Téléphone** : colonne unique, gouttière de 20 px, grille de 4. L'action principale est en bas, sous le pouce.
- **Dans un voyage** : barre basse à trois onglets (Préparer, Programme, Budget) et « + » pour noter une dépense.
- **À partir de 900 px** : barre latérale de 264 px, contenu de 640 px, feuilles centrées de 480 px.
- **Listes** : ni carte ni filet. L'espace sépare.

## Elevation & Depth

Une seule ombre, celle du message (`--e-toast`). La profondeur vient de la feuille blanche posée sur la couleur du voyage, du voile derrière les feuilles basses et de `raised` en sombre.

## Shapes

Cercle (pastilles, coches), pilule (puces, jauge), `md` 18 px (boutons, champs), `lg` 28 px (carte de voyage, tuiles), `sheet` 32 px (feuilles), `thumb` 14 px (vignette de voyage), `fab` 22 px (« + »). Hauteurs de contrôle : 48 px au minimum, 58 px pour l'action principale.

## Motion

120, 220 ou 320 ms, courbe `cubic-bezier(.2,.8,.2,1)`, uniquement `transform` et `opacity`. Seules exceptions de durée : l'aiguille (600 ms) et les attentes. À l'ouverture d'un voyage, l'aiguille se tourne une fois vers la destination. Le mouvement explique : le montant part vers sa catégorie, le reste se recompte, la carte devient la vignette du voyage. Tout s'interrompt au toucher. Si la personne réduit les animations, l'état change sans mouvement.

## Components

- **Haut du voyage** : couleur du voyage jusqu'au bord de l'écran, en-tête compris. Un seul élément dominant (montant, tâche ou rendez-vous), une phrase dessous. Le cadran est à droite, masqué sous le texte. Pas de texte gris : du blanc.
- **Feuille de contenu** : fond `bg`, coins hauts `sheet`, remonte de 32 px sur la couleur.
- **Bande des jours** : jour, date, point si quelque chose est prévu. **Fil de la journée** : heure, point et trait dans la couleur du voyage ; un point plein est passé. **Envies** : puces, la dernière ajoute.
- **Carte de voyage** : fond du voyage, cadran, un chiffre clé. Ville inconnue : cadran sans aiguille.
- **Saisie d'une dépense** : montant, pavé, grille de catégories. Toucher la catégorie enregistre. L'ordre des catégories ne change jamais. Une saisie interrompue est conservée.
- **Date de la dépense** : puce toujours visible, « Aujourd'hui » par défaut. Elle ouvre « Aujourd'hui », « Hier » et un calendrier : séjour surligné, futur bloqué, date d'avant le départ acceptée. Une autre date est rappelée dans le message de confirmation.
- **Calendrier** : le même pour une date et pour une période. **Heure** : au pavé, facultative, conservée si le jour change.
- **Jauge** : la barre du budget est aussi la répartition. Chaque couleur est une catégorie, le gris est ce qui reste.
- **Ligne de liste** : toute la ligne se touche, 68 px de haut. Pastille, titre, détail, valeur.
- **Tâche** : formulée comme une action (« Réserver le transport »). Le rond coche ; le texte, avec son chevron, ouvre la feuille de la tâche (échéance, note, nom, retirer).
- **Feuille basse** : se ferme en glissant, par le voile, par Échap et par le retour Android. Le retour depuis une étape ramène à l'étape précédente.
- **Message** : carte blanche, six secondes. Coche dans un rond (triangle pour une erreur). La suite utile (« Noter le prix », « Modifier ») est un bouton à la couleur du voyage ; « Annuler » reste en texte, à côté.
- **Proposition** : une ligne sur fond `surface`, une action et une croix qui la retire pour de bon. Une seule par écran, jamais en fenêtre, jamais en solo.
- **Alerte** : une à la fois, écrite comme une action. **Synchro** : icône à trois états avec libellé pour lecteur d'écran.
- **Icônes** : trait de 1,8 sur une grille de 24, bouts ronds. « Nouveau voyage » porte la valise avec un « + ».

## Règles de composition

- **REQ-UX-1 · Une action principale par écran.** Un seul bouton plein bleu par écran ou par feuille ; le reste est en `surface` ou en lien.
- **REQ-UX-2 · En-tête sobre.** Une ligne : retour, nom du voyage, synchro en icône. Toucher le nom ouvre les réglages du voyage. Hauteur maximale : 15 % de l'écran. Les onglets n'existent que dans la barre basse, ou latérale sur ordinateur.
- **REQ-UX-3 · Densité et texte.** Au plus 4 contrôles dans l'en-tête ; un seul champ de texte par écran ; aucun texte coupé ni chevauché ; toute cible tactile fait au moins 48 px.
- **REQ-UX-4 · Jetons uniquement.** Couleurs, tailles, rayons, durées et hauteurs viennent des variables. Les composants lisent les rôles, jamais les valeurs.
- **REQ-UX-5 · Aucun débordement.** À 320, 360, 390, 430 et 1280 px, dans les deux thèmes, avec des textes et montants extrêmes, et à 200 % de taille de texte.

## Do's and Don'ts

### Do's
- Tutoyer, avec des phrases courtes et des mots courants.
- Rendre toute suppression annulable.
- Adapter le contenu au voyage : rien sur le change dans un voyage à une devise, pas de visa pour l'Europe.
- Donner la suite à faire dans chaque message d'erreur.

### Don'ts
- Pas de liste déroulante ni de sélecteur de date natif, pas de formulaire à plusieurs champs.
- Pas de carte autour d'une liste, pas de fond crème, pas d'accent cuivre.
- Pas de couleur seule pour porter une information.
- Pas d'emoji, pas de point d'exclamation.
- Pas de photo ni de ressource tierce nécessaire à l'affichage.
