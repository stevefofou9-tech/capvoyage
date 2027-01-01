# Product

<!-- impeccable:product-schema 1 -->

> Vérité produit de la v3, validée le 31/12/2026 ([discovery](docs/sdd/04_discovery_voyage_dabord.md)). L'application en ligne suit encore la v2 ; les lots 0 à 6 l'amènent ici.

## Platform

web

Application web installée, utilisée avant tout sur téléphone Android. Consultable aussi sur ordinateur.

## Users

Une personne qui part plusieurs fois par an, en couple, entre amis, en famille ou seule. Surtout de courts séjours en Europe (ville, plage, nature, 2 à 10 jours, une seule devise), et parfois un long séjour au pays, comme trois semaines au Cameroun, avec deux devises et du liquide.
Situation : debout, d'une main, à la caisse, dans la rue ou dans un train. Quelques secondes à la fois. Parfois en plein soleil, parfois le soir, parfois sans réseau.
Le « job » : savoir où j'en suis de mon budget sans effort, ne rien oublier avant de partir, garder en tête les deux ou trois choses que je veux faire.

## Product Purpose

Suivre ses voyages, de la préparation au bilan, en touchant plus qu'en tapant.
Le succès signifie : une dépense notée en moins de cinq secondes, un voyage créé en moins de trente, et une vue honnête de ce que coûtent mes voyages dans l'année.

## Positioning

Ni agenda, ni tableur, ni carnet d'adresses. CapVoyage réunit préparer, noter ses envies et suivre son budget, et s'adapte de lui-même au type de voyage : un week-end à Barcelone ne parle ni de visa ni de change.

## Operating Context

- **Toute l'année :** l'accueil montre le prochain voyage, les voyages passés et le bilan de l'année.
- **Avant :** préparation par petites touches, surtout sur téléphone. Les premières dépenses arrivent ici (transport, logement).
- **Pendant :** plusieurs dépenses par jour. C'est l'usage principal, constaté sur un voyage réel. Le programme se consulte, il se remplit peu.
- **Après :** relire où est parti l'argent.

## Capabilities and Constraints

- **Fonctionnalités :**
  - Mes voyages et bilan annuel : total, jours, coût par jour, répartition par catégorie.
  - Création en quatre questions : où, quel genre, quand, avec qui. Budget facultatif.
  - Préparer : tâches datées selon la destination et le type, pourcentage de préparation, une alerte à la fois.
  - Programme : ce qui est calé (jour, heure) et les envies sans date.
  - Budget : reste, reste par jour, catégories cliquables, dépenses modifiables. Deuxième devise seulement si le voyage en a une.
  - « Avec qui » : de simples prénoms.
  - Hors ligne, synchronisation sans perte, annulation, partage en lecture seule, connexion par code e-mail.
- **« Qui a payé » et voyage à plusieurs :** activés voyage par voyage ; un voyage en solo n'en montre rien hors des réglages.
- **Abandonné :** import d'une capture bancaire ou d'un ticket.
- **Exclus :** agenda heure par heure, export calendrier, carnet de contacts, réglage de modules, notifications.
- **Contraintes techniques :**
  - HTML, CSS et modules ES natifs. Aucun framework, aucune dépendance à l'exécution.
  - Polices, icônes et images servies par l'application.
  - Le moteur de budget, la synchronisation et la sécurité ne changent pas sans spécification.

## Brand Commitments

- Nom : **CapVoyage**.
- Emblème : la boussole. Son dessin peut évoluer.
- Ton : tutoiement, phrases courtes, calme et direct. Ni jargon, ni emoji.
- L'identité visuelle est en cours de refonte ([brief](docs/sdd/05_brief_design_system_v3.md)). « Soleil » n'est pas un engagement de marque.

## Evidence on Hand

- Un voyage réel mené avec l'application : 21 jours au Cameroun, budget utilisé tous les jours, préparation utile, programme peu utilisé, contacts et export inutiles.
- Audit mesuré du 31/12/2026 : [`docs/sdd/04_discovery_voyage_dabord.md`](docs/sdd/04_discovery_voyage_dabord.md).
- Parcours de référence : `prototypes/D-voyage.html` (structure validée, apparence rejetée).
- Limite : un seul utilisateur jusqu'ici.

## Product Principles

1. **Toucher bat saisir.** Un clavier qui s'ouvre doit être justifié.
2. **Le voyage décide du contenu.** Rien d'affiché qui ne concerne pas cette destination.
3. **Le budget d'abord.** Noter une dépense est possible partout, tout de suite.
4. **Souple par défaut, précis quand il faut.** Une envie n'a pas de date ; un vol a une heure.
5. **Fiable sans réseau.** Rien ne se perd, tout s'annule.

## Accessibility & Inclusion

- WCAG 2.1 AA au minimum, 7:1 pour les montants et les textes clés.
- Cibles tactiles de 48 px, usage d'une main.
- Lisible en plein soleil et dans le noir.
- Mouvement réduit respecté, texte agrandi à 200 % sans perte.
