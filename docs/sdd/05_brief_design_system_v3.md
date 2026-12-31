# Brief : nouveau design system CapVoyage (v3)

À exécuter avec Impeccable, dans une conversation dédiée. **Type de demande : refonte (redesign), pas un raffinement.** Mode : `operate`.
Vérité produit : [`PRODUCT.md`](../../PRODUCT.md). Parcours et priorités : [`04_discovery_voyage_dabord.md`](04_discovery_voyage_dabord.md).

## 1. Ce qu'on veut

Une application de voyage qui tient la comparaison, écran contre écran, avec les meilleures applications des stores en 2026. Elle est utilisée d'une main sur Android, pour noter des dépenses tous les jours et préparer de courts voyages en Europe, en couple ou en petite bande.

**Test de réussite :** montrée à quelqu'un sans explication, à côté de Revolut et d'Airbnb, elle ne passe pas pour un projet personnel.

Références de **niveau de finition**, jamais à copier : Revolut (saisie d'un montant), Airbnb (choix de dates et de destination), Flighty (état d'un voyage en un coup d'œil), Wise (deux devises), Things (listes et geste de cocher). Regarder leurs versions actuelles si possible, et dire ce qui a été observé et ce qui vient de la mémoire.

## 2. Ce qu'on jette, et pourquoi

« Soleil » (`DESIGN.md` actuel) et le prototype `prototypes/D-voyage.html` servent de preuves et de contre-exemples, pas de base visuelle :

- fond crème et accent cuivre : l'un des looks par défaut les plus reconnaissables de l'IA ;
- tout est une carte blanche arrondie avec un filet : aucune hiérarchie entre ce qui compte et le reste ;
- une seule couleur pour l'action, la sélection, les barres et les icônes ;
- décors de villes en aplats naïfs ;
- polices correctes mais sans caractère, chiffres sans traitement propre ;
- aucun mouvement utile, aucun thème sombre.

Le fichier `.impeccable/surfaces/src-ui-index-html.md` décrit l'ancienne direction : il est périmé.

**Ce qu'on garde de D :** l'architecture et les parcours, pas l'apparence. Accueil des voyages, création en quatre questions, trois onglets (Préparer, Programme, Budget), « + » permanent pour une dépense, montant puis catégorie qui enregistre. Challenger un détail est bienvenu, à condition de ne pas ajouter de touches.

## 3. Mes préconisations UX/UI

À discuter si une meilleure réponse existe, mais pas à ignorer.

1. **Les chiffres sont la signature.** Le montant est l'élément le plus soigné de l'application : grande taille, chiffres tabulaires, devise et centimes hiérarchisés, passage animé d'une valeur à l'autre.
2. **Une seule chose dominante par écran.** Accueil : le prochain voyage. Budget : ce qu'il reste. Préparer : la prochaine chose à faire. Le reste recule nettement (taille, contraste, surface), sans tout mettre en carte.
3. **Une couleur par métier.** L'action, l'état (bon, attention, dépassé) et les huit catégories de dépense ont des couleurs distinctes. Les catégories se distinguent aussi par icône et libellé, et tiennent pour les daltoniens.
4. **Chaque voyage a son identité**, calculée à partir de la destination et du type, sans photo obligatoire : il faut que cela marche hors ligne et pour une ville inconnue. Pas de monument caricatural.
5. **Le mouvement explique.** La carte du voyage devient l'écran du voyage, le montant enregistré rejoint sa catégorie, la feuille suit le doigt. 150 à 350 ms, interruptible, uniquement `transform` et `opacity`.
6. **Le pouce d'abord.** Actions principales dans la moitié basse, feuilles fermables par glissement et par le geste retour d'Android, retour tactile à l'enregistrement.
7. **Thème clair et thème sombre conçus ensemble.** Clair lisible en plein soleil, sombre pour l'avion et le soir.
8. **Toucher plutôt que saisir.** Aucune liste déroulante native, aucun formulaire à plusieurs champs. Un champ de texte n'apparaît que s'il est la seule solution.
9. **Une alerte à la fois**, formulée comme une action, jamais une pile de bandeaux.
10. **Le ton :** tutoiement, phrases courtes, pas de jargon, pas de point d'exclamation, pas d'emoji.

## 4. Contraintes non négociables

- **Technique :** HTML, CSS et modules ES natifs. Aucun framework, aucune dépendance à l'exécution. Application web installée sur Android (Chrome), utilisable aussi sur ordinateur.
- **Hors ligne :** polices, icônes et images servies par l'application. Polices sous licence libre, woff2, latin, 150 Ko au total au maximum. Aucun CDN.
- **Politique de sécurité (CSP) :** aucun script en ligne, aucune ressource d'un autre domaine (script, style, police, image). Les prototypes peuvent avoir un script en ligne, mais la solution retenue doit rester compatible.
- **Fluidité :** 60 images par seconde sur un Android de milieu de gamme. Pas de flou animé, pas de grande ombre animée. Transitions de vue natives avec repli simple.
- **Accessibilité :** texte à 4,5:1 au moins, montants et textes clés à 7:1, cibles de 48 px, aucun texte sous 13 px, focus visible, `prefers-reduced-motion`, texte agrandi à 200 % sans perte.
- **Mise en page :** aucun débordement à 320, 360, 390, 430 et 1280 px.
- **Marque :** le nom CapVoyage et la boussole restent. Le dessin de la boussole peut changer.
- **Interface en français.** Les libellés sont plus longs qu'en anglais : aucun ne doit être coupé.

## 5. Déroulé, avec deux arrêts obligatoires

**Étape 1, critique courte.** Une page au plus sur Soleil et D : ce qui fait « bricolé », preuves à l'appui sur des captures à 390 px.

**Étape 2, trois directions réellement différentes.** Elles diffèrent par la structure, la typographie, la couleur et le mouvement, pas seulement par la palette. Chacune est montrée en vrai (HTML), avec **les mêmes contenus**, sur les trois écrans qui décident : Accueil, saisie d'une dépense, Budget. Au moins une joue le standard premium de la catégorie, sans métaphore. Pour chacune : l'idée en une phrase, le geste signature, le risque honnête, puis une recommandation tranchée.

> **ARRÊT 1 :** l'utilisateur choisit. Ne rien construire d'autre avant sa réponse.

**Étape 3, le système complet** pour la direction choisie :
- jetons à deux niveaux (valeurs, puis rôles), en clair et en sombre : couleur, texte, espacement, formes, élévation, mouvement ;
- composants avec tous leurs états (repos, appui, focus, désactivé, chargement, vide, erreur) : barre basse et « + », carte de voyage, montant, pavé de saisie, grille de catégories, ligne de liste, tâche à cocher, puce de filtre, calendrier de période, choix en tuiles, feuille basse, message avec « Annuler », alerte, jauge, graphique de répartition, indicateur de synchro, champ de recherche ;
- jeu d'icônes cohérent, dont les huit catégories, et icône d'application (PNG 192 et 512, dont une version « maskable »).

**Étape 4, prototype cliquable** `prototypes/E-premium.html`, avec les vrais parcours : accueil, création en quatre questions, préparer, programme, budget, détail d'une catégorie, saisie et modification d'une dépense, bilan de l'année.

**Étape 5, preuve.** Contrôle automatique aux cinq largeurs, dans les deux thèmes, avec les contenus extrêmes du §6. Regarder les captures, corriger, puis passer `/impeccable critique` et `/impeccable audit` sur le prototype.

> **ARRÊT 2 :** l'utilisateur valide sur son téléphone. `DESIGN.md` n'est remplacé qu'après ce feu vert.

## 6. Contenus à utiliser

Réalistes, et poussés à la limite :
- voyages : Barcelone 4 jours à deux, Athènes, Annecy entre amis, Douala 21 jours en famille, « Saint-Jean-Pied-de-Port » pour la longueur ;
- montants : 3,20 €, 18,50 €, 1 186 €, 1 250 000 FCFA avec son équivalent en euros ;
- états : aucun voyage, voyage sans budget, budget dépassé, aucune dépense, une seule catégorie, huit catégories, 80 dépenses, tout préparé, hors ligne, conflit de synchronisation ;
- voyage à une devise (rien ne parle de change) et à deux devises.

## 7. Livrables et périmètre

| Fichier | Contenu |
|---|---|
| `prototypes/E-directions.html` | Les trois directions, côte à côte |
| `prototypes/E-premium.html` | Prototype de la direction retenue |
| `prototypes/E-system.html` | Jetons et composants, tous états, deux thèmes |
| `DESIGN.md` | Remplacé après l'arrêt 2. Conserver les identifiants `REQ-UX-1` à `REQ-UX-5` : un test les vérifie |
| `docs/adr/ADR-011-design-system-v3.md` | Décision, alternatives écartées, remplace l'ADR-010 |
| Dans l'ADR | Table de correspondance entre anciens et nouveaux jetons, et liste des tests de `tests/ui/design_rules.test.js` à faire évoluer |

**Interdit dans cette conversation :** modifier `src/`, `tests/`, le PRD ou la discovery ; commiter ; déployer. Une autre conversation travaille en parallèle dans ce dossier, et des changements non commités s'y trouvent déjà.

## 8. Critères d'acceptation

- [ ] Dépense notée en 2 touches plus les chiffres ; voyage créé en 7 touches, sans clavier.
- [ ] Sur chaque écran, l'élément dominant se repère en moins d'une seconde.
- [ ] Aucune liste déroulante native, aucun écran à plus d'un champ de texte.
- [ ] Aucun débordement ni libellé coupé aux cinq largeurs, dans les deux thèmes, avec les contenus du §6.
- [ ] Contrastes mesurés et conformes au §4, dans les deux thèmes.
- [ ] Aucune valeur de couleur, de taille ou de durée hors des jetons.
- [ ] Le système couvre tous les écrans des lots 1 à 4 sans composant à inventer.
