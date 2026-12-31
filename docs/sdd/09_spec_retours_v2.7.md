# Spécification : tes retours sur la v2.6 (publication v2.7)

**Date :** 31/12/2026 · **Statut :** décisions validées le 31/12/2026 ; construite et testée (v2.7)
**Exigences :** REQ-8.11 à 8.15 du [PRD](../PRD.md) · **Tests :** [cahier, module 30](../cahier_de_test.md) · **Maquette :** [`prototypes/G-retours.html`](../../prototypes/G-retours.html)

## 1. But

Corriger les cinq points relevés à l'essai de la v2.6, sans ajouter d'écran. La publication C (v3.0, thème sombre et finitions) vient après : le thème sombre se construit ainsi une seule fois, sur les écrans définitifs.

## 2. Les cinq changements

| # | Ton retour | Ce qui change | Exigence |
|---|---|---|---|
| 1 | Barcelone, c'est la ville et la plage | Plusieurs genres par voyage | REQ-8.11 |
| 2 | Personnaliser une dépense à la saisie | Puce « Note » dans la saisie | REQ-8.12 |
| 3 | Un pop-up plus dans la DA | Nouvelle apparence des messages | REQ-8.13 |
| 4 | Ni suppression ni détail d'une tâche | Feuille de la tâche | REQ-8.14 |
| 5 | Mes envies absentes de « Ajouter ce jour-là » | Envies proposées en premier | REQ-8.15 |

## 3. Règles de fonctionnement

### 3.1 Plusieurs genres (REQ-8.11)

- À la question « Quel genre de voyage ? », toucher une tuile la sélectionne ou la retire. **« Continuer »** passe à la suite, et reste inactif sans choix. La création prend **un toucher de plus**.
- Tous les genres se combinent, sans limite.
- Les tâches des genres choisis s'ajoutent, sans doublon. « Itinérant » parmi les choix donne « Réserver le logement de chaque étape ».
- Sous le titre des questions suivantes : « Europe, ville et plage ».
- Le genre ne se modifie pas après la création (comme aujourd'hui).

### 3.2 Note d'une dépense (REQ-8.12)

- Une puce **« Note »** à côté de la date, à la saisie d'une nouvelle dépense. Avec deux devises, date, devise et note tiennent sur une rangée ; la note coupe son texte.
- La note ne dépend pas de la devise : changer de devise la garde et rend le pavé.
- La toucher remplace le pavé de chiffres par le champ et ouvre le clavier. Les catégories restent sous le champ.
- « OK » sur le clavier rend le pavé. La puce affiche alors le début de la note.
- **Aucun bouton de validation de plus :** toucher une catégorie enregistre, note comprise.
- Vide par défaut, 120 caractères au plus (limite actuelle). La note devient le titre de la ligne, la catégorie passe dessous (comportement actuel).
- Fermer la saisie sans enregistrer garde le montant **et la note**.
- Dépense nommée depuis une tâche (« Noter le prix ») : la puce montre ce nom, modifiable.
- Dans le message qui suit l'enregistrement, « Préciser » devient **« Modifier »** (D5).
- L'écran de modification ne change pas.

### 3.3 Messages (REQ-8.13)

- **Carte blanche** (maquette B, choisie, D2).
- Une coche dans un rond ; la première action (« Noter le prix », « Modifier ») est un bouton à la couleur du voyage, « Annuler » reste en texte, à côté (et non dessous comme sur la maquette, pour cacher moins d'écran).
- Hors d'un voyage (accueil), le bouton est à l'encre.
- Un message d'erreur ou d'avertissement garde une icône d'alerte : il ne ressemble jamais à une réussite.
- Ne changent pas : la position, la durée, les actions, l'annonce aux lecteurs d'écran.

### 3.4 Feuille d'une tâche (REQ-8.14)

- **Le rond coche.** Toucher le texte ouvre la feuille de la tâche. Cela vaut aussi pour les tâches faites et pour le titre en grand en haut de l'écran.
- La feuille : **Échéance** (calendrier, jusqu'au dernier jour du voyage, ou « Sans échéance »), **Note**, **Nom**, **Retirer**. Rien n'est obligatoire.
- Chaque changement et le retrait s'annulent depuis le message.
- Le mode « Retirer des tâches » en bas de l'écran disparaît (D4).
- Priorité et catégorie ne s'affichent pas (comme depuis la v2.5).
- En lecture seule (lien partagé), rien ne change : les notes restent visibles, rien ne se touche.

### 3.5 Envies sur un jour (REQ-8.15)

- « Ajouter ce jour-là » montre d'abord **tes envies**. En toucher une la place sur ce jour, avec « Ajouter l'heure » et « Annuler ». Annuler la remet dans les envies.
- Dessous, la saisie libre. Le clavier ne s'ouvre pas tant qu'il y a des envies à toucher.
- Sans envie, les propositions génériques actuelles (Restaurant, Visite…) restent.
- « Ajouter une envie » ne change pas.

## 4. Tes données

Aucune migration. Un champ facultatif s'ajoute : **`trip.types`**, la liste des genres. Les anciens voyages gardent `trip.type` ; le genre ne sert qu'à la création. La note utilise `expense.label`, l'échéance `todo.dueDate`, la note d'une tâche `todo.notes` : tous existent déjà.

## 5. Conception

| Fichier | Changement |
|---|---|
| `src/ui/create.js` | Sélection multiple et « Continuer » |
| `src/domain/TripService.js`, `TodoService.js` | Accepter `types` ; accepter encore `type` seul (route `/api/wizard/trip` des v2.5) ; `updateTodo` |
| `src/ui/budget.js` | Puce et champ de note ; « Entrée » dans le champ ne cherche plus un bouton absent en saisie ; le brouillon garde la note |
| `src/ui/prepare.js` | Ligne à deux zones, feuille de la tâche ; retrait du mode de suppression |
| `src/ui/plan.js`, `sheet.js` | Envies dans la feuille d'ajout |
| `src/ui/style.css`, `app.js` | Messages ; couleur du voyage sur leur conteneur |
| `src/ui/app.js`, `sw.js` | Version 2.7, cache renouvelé |

Ordre de construction, chaque étape avec ses tests : envies, feuille de tâche, note, genres, messages. Le code, les styles et les tests devenus inutiles partent dans la même publication.

## 6. Risques

| # | Risque | Gravité | Parade | Preuve |
|---|---|---|---|---|
| R1 | Tu touches une ligne pour la cocher, une feuille s'ouvre | Moyenne | Rond de 44 px au moins ; la feuille se ferme d'un geste, sans rien changer | TC-RET-007, REC-46 |
| R2 | Le clavier cache les catégories ou le champ | Moyenne | Le pavé disparaît pendant la note ; mesure à 360 × 640 ; essai sur ton Android | TC-RET-004, REC-44 |
| R3 | Une tâche renommée ne propose plus « Noter le prix » (il se déduit du nom) | Faible | Accepté : la dépense se note toujours avec « + » | — |
| R4 | Un téléphone resté en v2.6 efface `types` | Faible | Il renvoie les champs inconnus tels quels, et ne lit le genre qu'à la création | TC-RET-002 |
| R5 | Bouton de message peu lisible | Faible | Texte blanc sur les sept couleurs, déjà mesurées à 7:1 | TC-RET-006 |
| R6 | La carte blanche se confond avec la feuille blanche | Faible | Liseré et ombre | REC-45 |
| R7 | Une dépense enregistrée par mégarde, clavier ouvert | Faible | « Annuler » dans le message | TC-RET-003 |

**Retour arrière :** possible. La v2.6 ignore `types` ; notes et échéances restent lisibles.

## 7. Hors de cette publication

Changer le genre après la création ; priorité et catégorie d'une tâche ; note de dépense avec photo (lot 5) ; thème sombre (publication C).

## 8. Décisions (validées le 31/12/2026)

| # | Question | Décision |
|---|---|---|
| D1 | Publier ces cinq points seuls (v2.7), avant la publication C ? | **Oui, les corrections d'abord** |
| D2 | Messages : couleur du voyage ou carte blanche ? | **B, carte blanche** |
| D3 | Le rond coche, le texte ouvre la tâche ? | **Oui** |
| D4 | Retirer le mode « Retirer des tâches » ? | **Oui** |
| D5 | « Préciser » devient « Modifier » ? | **Oui** |

**Terminé quand :** un voyage « ville et plage » reçoit les tâches des deux ; une note se saisit sans bouton de plus ; une tâche se consulte, se modifie et se retire depuis sa feuille ; une envie se place sur un jour en deux touches ; les messages suivent l'apparence choisie.
