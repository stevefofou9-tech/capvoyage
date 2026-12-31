# Spécification du lot 2 : tout le front en « Cap » (v3.0)

**Date :** 31/12/2026 · **Statut :** validé le 31/12/2026 ; publication A en ligne (v2.5) ; publications A (v2.5) et B (v2.6, avec la Direction 1, §12) en ligne ; publication C construite et testée (v3.0, §14)
**Exigences :** module 10 du [PRD](../PRD.md) (REQ-8.1 à 8.9) · **Tests :** [cahier, module 29](../cahier_de_test.md) · **Apparence :** [`DESIGN.md`](../../DESIGN.md) · **Parcours de référence :** [`prototypes/E-premium.html`](../../prototypes/E-premium.html)

## 1. But

Que toute l'application ait l'allure et la simplicité du prototype « Cap », pas seulement l'écran Budget. Aujourd'hui, les autres écrans ont ses couleurs et sa police, mais gardent leur ancienne organisation.

Le front était réparti sur les lots 2, 3 et 4. Ce lot les regroupe. Ce qui n'est pas visible à l'écran, ou qui ajoute une fonction, passe après (§8).

## 2. Trois mises en ligne

| Publication | Contenu | Ce que tu vois |
|---|---|---|
| **A. Dans un voyage** (v2.5) | En-tête, barre à trois onglets avec « + », Préparer, Programme, réglages du voyage, « Avec qui » | Ton voyage ressemble au prototype |
| **B. Autour du voyage** (v2.6) | Accueil « Mes voyages », Mon année, création en quatre questions, connexion, page des visiteurs | L'application s'ouvre sur tes voyages |
| **C. Finitions** (v3.0) | Thème sombre, partage, compte, versions, conflit, ordinateur, suppression des anciens styles | Plus rien d'ancien |

Chaque publication est testée, mise en ligne et essayée sur ton téléphone avant la suivante. Un défaut se corrige donc sur un tiers du chantier, pas sur l'ensemble.

## 3. Écran par écran

| Écran actuel | Devient | Publication |
|---|---|---|
| En-tête avec titre long, menu « ⋯ » | Retour, vignette, ville, « Jour 3 sur 21 », icône de synchro. Toucher le nom ouvre les réglages | A |
| Quatre onglets, « + » flottant | Préparer, Programme, Budget, et « + » dans la barre | A |
| À faire : jauge, filtres, fiches à 5 champs | **Préparer** : la prochaine chose à faire en grand, puis la liste. Toucher coche | A |
| Programme : jours, 4 blocs horaires, modèles, filtres, export | **Programme** : le prochain rendez-vous en grand, puis « Calé » et « Envies ». Le jour est un filtre | A |
| Contacts : onglet, fiches, import | **Avec qui**, dans les réglages du voyage. Toucher appelle ou ouvre WhatsApp | A |
| Rien (dates et titre impossibles à corriger) | **Réglages du voyage** : dates, étapes, avec qui, budget, partage, supprimer | A |
| Profil, avec la liste des voyages | **Accueil** : prochain voyage en grand, Mon année, voyages passés | B |
| Assistant en 2 étapes et formulaires | **Quatre questions** : où, quel genre, quand, avec qui | B |
| Page de présentation longue | **Une page courte** : « Où pars-tu ? », se connecter, voir la démo | B |
| Fenêtre de connexion | Une question par écran : l'adresse, puis le code | B |
| Partage, versions, conflit, profil | Feuilles « Cap », mêmes fonctions | C |
| Thème clair seul | Clair et sombre, selon le téléphone | C |

**Le prototype ne montre pas** : la connexion, le compte et les passeports, le partage, les versions précédentes, les étapes d'un voyage itinérant et la page des visiteurs. Je les compose avec les mêmes éléments (`DESIGN.md`). Tu les découvriras à l'essai, pas avant : dis-le si tu veux une maquette d'abord.

## 4. Règles de fonctionnement

### 4.1 Préparer (REQ-8.2)

- La première tâche non faite est en grand, avec « C'est fait ». Ordre : en retard, puis par échéance, puis sans échéance (priorité haute d'abord).
- **Échéances :** calculées pour les nouveaux voyages (transport 45 jours avant, logement 30, formalités 30, santé 21, bagages 2). Voyage créé tard : « Dès que possible », jamais « En retard » à la création.
- **Voyages existants :** leurs tâches n'ont pas d'échéance et n'en reçoivent pas. Aucune ne devient « En retard ».
- « En cours » s'affiche comme à faire ; la valeur enregistrée ne change que si tu coches.
- Les notes (« Ordonnance à demander ») s'affichent sous le titre.
- Cocher le transport ou le logement propose **« Noter le prix »** : la saisie s'ouvre, déjà nommée.
- Une seule alerte à la fois. Les règles du lot 0 (visa, vaccin) ne changent pas.

### 4.2 Programme (REQ-8.3)

- **Calé** = a un jour, avec ou sans heure. **Envie** = sans jour. Pas de bloc matin, après-midi, soirée.
- Ordre d'un jour : sans heure d'abord si l'ancienne valeur dit « Matin », puis par heure, puis sans heure. Une ancienne valeur en toutes lettres (« Après-midi ») reste affichée telle quelle.
- Toucher une ligne ouvre une feuille : jour (calendrier), heure (pavé, facultative), lieu, note, retirer. Tout est facultatif.
- **Voyage à plusieurs étapes :** la ville s'affiche à côté du jour quand elle change. Elle se règle dans « Étapes », par plage de jours.
- Le passé se replie en bas, sous « Déjà fait ».
- Pendant le séjour, le prochain rendez-vous garde le rappel « dans 40 min ».

### 4.3 Réglages du voyage (REQ-8.4)

- **Dates :** décaler le départ décale programme et échéances d'autant. Une activité qui sort du séjour devient une envie. Les **dépenses gardent leur date**. Annulable.
- **Supprimer :** annulable pendant 6 secondes, puis récupérable pendant 30 jours depuis le compte, « Voyages supprimés ». Le lien de partage cesse aussitôt.

### 4.4 Accueil et Mon année (REQ-8.5, 8.6)

- En grand : le voyage en cours, sinon le prochain. Dessous, les suivants, l'année, puis les voyages passés.
- **Mon année :** total, jours, coût par jour, répartition. Un voyage compte dans l'année de son départ. Les voyages à venir ne comptent pas. Un voyage en cours compte ses jours écoulés.
- Un voyage dont le budget est dans une autre devise est converti avec **son** taux.
- **Hors ligne :** tous les voyages sont lisibles et modifiables. Aujourd'hui, le téléphone n'en garde qu'un.

### 4.5 Créer (REQ-8.7)

- Sept touches, sans clavier : la ville, le genre, deux dates, avec qui. Le budget vient plus tard.
- **Le genre change la liste de tâches**, sinon la question n'a pas lieu d'être. C'est l'erreur corrigée au lot 0. Deux ou trois tâches au plus par genre (nature : chaussures, météo ; plage : crème solaire ; au pays : cadeaux ; itinérant : réserver chaque étape ; ville : visites à réserver).
- **Destination absente de la liste :** l'application demande le pays, dans une liste cherchable. Le prototype demandait « en France, en Europe ou plus loin » : trop vague pour choisir la devise et les formalités.
- **Catalogue :** environ 60 villes avec leur position, dont la Grèce et le Portugal, absents aujourd'hui.
- Hors ligne avec un compte : le voyage se crée sur le téléphone et part au retour du réseau, une seule fois.

### 4.6 Partage et visiteurs

- Un lien de partage montre les trois onglets, en lecture seule, selon les sections cochées. Les liens déjà envoyés continuent de marcher.
- La démo reste sur l'appareil du visiteur.

## 5. Tes données

Aucune migration forcée : l'application lit l'ancien format et n'ajoute que des champs facultatifs.

| Donnée actuelle | Après |
|---|---|
| Contacts, numéros, notes | Dans « Avec qui ». Rien n'est effacé, y compris les contacts archivés |
| Activités avec un jour, et idées | « Calé » et « Envies » |
| Lieu, note, heure | Visibles et modifiables |
| Statut, catégorie d'une activité | Conservés dans les données, plus affichés. Une activité « Annulée » n'apparaît pas |
| Personnes liées à une activité | Prénoms affichés sur la ligne (voir D3) |
| Priorité, catégorie d'une tâche | Conservées ; la priorité sert à l'ordre |
| Ville de chaque jour | « Étapes » |
| Taux, dépenses, budget | Inchangés (`TC-DEP-001` reste la preuve) |

**Champs ajoutés, tous facultatifs :** `trip.type`, `trip.party` (seul, à deux, entre amis, en famille), `trip.place` (position de la ville), `trip.deletedAt`. L'échéance `todo.dueDate` existe déjà.

## 6. Conception

- **Un fichier par écran**, à plat dans `src/ui/` (règle du numéro de version, lot 1) : `trip.js`, `prepare.js`, `plan.js`, `home.js`, `create.js`, `account.js`, et `sheet.js` pour les feuilles, le calendrier et le pavé, aujourd'hui dans `budget.js`. `app.js` ne garde que le démarrage, la session et la synchro.
- **Calculs sans écran**, testables seuls : `PlanView`, `PrepareView`, `YearView`, `TripDates` dans `src/domain/`.
- **`TripDates` remplace `generateDays` pour changer les dates.** Mesuré le 31/12/2026 : avancer le départ d'un jour avec la fonction actuelle **duplique** l'activité du jour 1 ; le reculer d'un jour **perd** celle du dernier jour, sans prévenir. Aucun écran ne l'appelle encore, donc aucune donnée n'est touchée.
- **Plusieurs voyages sur le téléphone :** le cache passe d'un voyage à une collection. L'ancien cache est lu une fois, puis converti. `SyncQueue` suit déjà chaque voyage séparément.
- **Serveur :** `GET /api/user/trips` renvoie les voyages complets avec leur version ; `DELETE /api/trip` marque la suppression ; la création accepte un identifiant fourni par le téléphone, pour ne pas créer deux fois.
- **Navigation :** l'historique du navigateur suit les écrans, pour que le geste retour d'Android remonte d'un écran au lieu de quitter.
- **Cap de la boussole :** calculé depuis la ville de départ (D4). Ville inconnue : cadran sans aiguille.

## 7. Risques

| # | Risque | Gravité | Parade | Preuve |
|---|---|---|---|---|
| F1 | Le voyage au Cameroun perd un contact, une activité ou une note | Forte | Lecture seule de l'ancien format ; ouvrir le voyage ne l'enregistre pas ; historique serveur (200 versions) | TC-CAP-001 |
| F2 | Changer les dates duplique ou perd des activités | Forte | `TripDates`, nouvelle fonction ; ce qui sort du séjour devient une envie | TC-CAP-004 |
| F3 | Plusieurs voyages hors ligne : l'un écrase l'autre | Forte | File de synchro par voyage, déjà en place ; cache rangé par identifiant | TC-CAP-010 |
| F4 | Un téléphone resté en v2.4 enregistre pendant que l'autre est à jour | Moyenne | Champs facultatifs ; la v2.4 renvoie les champs inconnus tels quels ; conflit détecté par version | TC-CAP-002 |
| F5 | Voyage créé hors ligne, envoyé deux fois | Moyenne | Identifiant choisi par le téléphone, création répétable | TC-CAP-011 |
| F6 | Le geste retour quitte l'application ou saute un écran | Moyenne | Historique du navigateur ; essai sur ton Android à chaque publication | TC-CAP-008, REC-38 |
| F7 | Tâches anciennes soudain « En retard » | Moyenne | Pas d'échéance ajoutée aux voyages existants | TC-CAP-003 |
| F8 | Total de l'année faux avec plusieurs devises | Moyenne | Conversion au taux de chaque voyage ; dépense non convertible comptée 0 et signalée | TC-CAP-006 |
| F9 | Suppression par erreur | Forte | Annuler, puis 30 jours de conservation | TC-CAP-007 |
| F10 | Ancien lien de partage cassé, ou qui montre plus qu'avant | Forte | Même filtre côté serveur, inchangé ; numéros jamais dans un partage sans « Contacts » | TC-CAP-012 |
| F11 | Thème sombre illisible sur un écran oublié | Faible | Activé seulement en C, contrastes mesurés dans les deux thèmes | TC-UX-009 étendu |
| F13 | Texte blanc peu lisible sur la couleur du voyage | Moyenne | Sept couleurs mesurées à 7:1 au moins ; aucun texte blanc atténué sous 4,5:1 | TC-UX-009 étendu |
| F14 | Le haut coloré pousse la liste hors de l'écran | Moyenne | Un seul élément dominant ; première ligne de liste visible à 360 × 640 | TC-LAY étendu |
| F15 | Le compte refuse un voyage créé hors ligne (identifiant déjà pris par un autre) | Faible | Création refusée sans rien écraser, le voyage reste sur le téléphone et l'application le dit | TC-CAP-011 |
| F12 | Tout le front change : une fonction oubliée | Moyenne | Tableau du §3 relu à chaque publication ; aucun retrait hors du §9 | Revue |

**Retour arrière :** possible après chaque publication. La v2.4 ignore les nouveaux champs. Un voyage supprimé réapparaîtrait dans sa liste ; aucun ne serait perdu.

## 8. Hors de ce lot

| Sujet | Où |
|---|---|
| Nouvelles monnaies (livre, franc suisse, couronne) et taux figé par dépense | Lot 3 |
| Qui a payé | Lot 4, ancien lot 5 |
| Capture bancaire et ticket | Lot 5, ancien lot 6 |
| Voyager à plusieurs comptes | Lot 6, ancien lot 7 |
| Aide « Installer sur iPhone » | Avant le lot 6 |

## 9. Retiré

Déjà décidé le 31/12/2026 (discovery, Q3 et §3) : onglet Contacts, export `.ics` et ses alarmes, blocs horaires, modèles d'activité, filtres par catégorie, import du répertoire. S'y ajoutent la page de présentation longue et l'assistant en deux étapes. Le code, les styles, les tests et les textes du guide partent dans la même publication que l'écran.

**Terminé quand :** un voyage se crée en sept touches ; le prochain rendez-vous est visible sans défiler à 360 px ; tout est lisible hors ligne ; `style.css` ne contient plus de bloc « Écrans pas encore refaits » ; le voyage au Cameroun affiche les mêmes contacts, activités, tâches et montants qu'avant.

## 10. Décisions (validées le 31/12/2026)

| # | Question | Décision |
|---|---|---|
| D1 | Tout le front en un seul lot, avant les autres fonctions ? | **Oui, en trois mises en ligne.** « Qui a payé » et le scan attendent, mais ils se construiront directement sur les nouveaux écrans |
| D2 | Une activité garde quoi à l'écran ? | **Titre, jour, heure, lieu, note.** Statut et catégorie disparaissent de l'écran |
| D3 | Lier des personnes à une activité ? | **Afficher les liens existants, ne plus en créer.** Le lien reviendra avec « Qui a payé », là où il sert |
| D4 | La boussole pointe depuis quelle ville ? | **Paris par défaut**, modifiable dans le compte |

## 11. Constaté en construisant la publication A

- **Déplacer le départ décale tout le programme**, y compris ce qui est réservé à date fixe (un vol, un train). Le message le dit, « Annuler » remet tout en place.
- **Rien n'est effacé après 30 jours** : un voyage supprimé n'est plus récupérable, mais reste dans la base. Un effacement automatique est à décider.
- **WhatsApp demande l'indicatif du pays.** Un numéro noté « 06… » propose l'appel, pas WhatsApp, qui ouvrirait une page d'erreur.
- **Mise à jour de l'application** : fermer une fenêtre juste avant annulait le rechargement. Corrigé, `TC-PWA-002` le vérifie.

## 12. Direction 1, choisie le 31/12/2026

Après la publication A, ton retour : « ça fait toujours très bricolage ». Causes relevées sur les écrans : tout est posé sur blanc au même niveau, la destination ne se voit que dans une vignette, le programme est une liste sans fil, et chaque écran commence différemment. Deux directions ont été maquettées ([`prototypes/F-identite.html`](../../prototypes/F-identite.html)). Tu as retenu la première.

**La règle.** La couleur du voyage remplit le haut de chacun de ses écrans, avec la boussole derrière. Un seul élément y domine. Les listes sont sur une feuille blanche arrondie, qui remonte sur la couleur.

| Écran | Dans la couleur | Sur la feuille |
|---|---|---|
| Préparer | La prochaine chose à faire, son échéance, « C'est fait » en blanc, l'avancement | Les tâches |
| Programme | Le prochain rendez-vous, dans combien de temps, où, avec qui | Les jours en bande, la journée en fil horaire, les envies en puces |
| Budget | Ce qu'il te reste, par jour, l'équivalent en devise | La jauge et les catégories |
| Mes voyages | La carte du voyage en cours ou du prochain | Les suivants, l'année, les passés |
| Créer | La boussole, qui tourne vers la ville touchée | Une question à la fois |

- **Le bleu reste réservé à l'action.** Dans la couleur, l'action principale est un bouton blanc. L'onglet actif et le jour choisi prennent la couleur du voyage.
- **Mouvement :** l'aiguille tourne une fois vers la destination à l'ouverture du voyage. La carte devient l'en-tête. Rien d'autre ne bouge sans un geste. Tout s'éteint si le téléphone réduit les animations.
- **Lecture seule, démo :** même apparence, sans bouton.
- **À vérifier :** 320 px, texte à 200 %, titres longs, montants extrêmes, voyage sans position connue (boussole sans aiguille).

**Précisions pour la publication B**

- **Où sont rangés les voyages :** `capvoyage_trips_v1`, un voyage par identifiant. L'ancien cache (`capvoyage_trip_cache`) est repris une fois, puis retiré. S'il est illisible, il est ignoré : le serveur a la référence.
- **Démo :** un visiteur peut créer plusieurs voyages, tous sur son appareil. L'ancienne démo est reprise.
- **`GET /api/user/trips`** renvoie les voyages entiers, avec leur version, pour qu'ils s'ouvrent sans réseau.
- **Créer sans réseau :** le téléphone choisit l'identifiant. Le même envoi répété rend le voyage déjà créé. L'identifiant d'un voyage d'une autre personne est refusé.
- **Une modification en attente l'emporte sur la version du serveur** à l'affichage de la liste. Rien n'est écrasé : le conflit suit les règles de l'ADR-003.

## 13. Constaté en construisant la publication B

- **Un visiteur garde ses voyages en créant son compte.** Ceux qu'il a créés sur l'appareil sont ajoutés au compte ; l'exemple du Cameroun, non.
- **Changer de personne sur le même téléphone** efface les voyages et les envois en attente de la précédente.
- **Un envoi refusé pour de bon** (contenu invalide, voyage d'une autre personne) ne bloque plus les autres voyages. L'application le dit, et le voyage reste sur le téléphone.
- **« Versions précédentes »** est passé du compte aux réglages du voyage.
- **Le compte, le partage, les versions et le conflit** gardent leur ancienne allure jusqu'à la publication C.
- **`/reset` ne passe plus par le cache qu'il vide.** Le cache pouvait se recréer juste après.

## 14. Constaté en construisant la publication C

- **Le sombre suit le téléphone.** Aucun réglage dans l'application (REQ-8.8).
- **Deux ajustements en sombre** en plus des rôles : aplats des feuilles et couleurs de voyage éclaircies sur fond sombre (`DESIGN.md`).
- **L'écran de lancement de l'application installée reste blanc** : le manifeste n'accepte qu'une couleur.
- **Les quatre fenêtres sont des feuilles** comme les autres : plus de croix ni de « Terminé » ; le voile, la poignée et le retour les ferment.
- **Messages passés au tutoiement** dans le partage, le conflit, les versions et la page `/reset`.
- **Anciens styles supprimés** : environ 600 lignes. Le rendu des écrans déjà refaits a été comparé avant et après, style par style, à 390 et 1280 px : aucune différence.

