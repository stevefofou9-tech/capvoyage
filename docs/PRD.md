# 📄 Product Requirements Document (PRD)
## Projet : CapVoyage (ex « Planning Voyage PAYS »)
**Méthodologie :** Spec-Driven Development (SDD)
**Version :** 3.0.0
**Date :** 31/12/2026
**Statut :** v2.0, v2.1 et v2.2 implémentées et testées (24/10/2026) ; v2.3 (lot 0) en ligne depuis le 31/12/2026 ; v2.4 (lot 1) en ligne depuis le 31/12/2026 ; v2.5 (lot 2, publication A) en ligne depuis le 31/12/2026 ; v2.6 (publication B) et v2.7 (retours) en ligne depuis le 31/12/2026 ; v3.0 (publication C) en ligne depuis le 31/12/2026 ; v3.1 (à plusieurs) mise en ligne le 01/01/2027

> **Historique**
> - v1.0.0 (18/10/2026) : périmètre initial (modules 1 à 6).
> - V2 à V4 (19–22/10) : auth sans mot de passe, assistant, multi-voyages, partage, PWA, export `.ics`. Ces fonctions étaient livrées mais non formalisées ici ; elles le sont désormais (module 7).
> - **v2.0.0 (23/10/2026)** : retrait de l'export/import JSON, de l'impression/PDF, du réordonnancement et de la suppression de voyage (§7). Ajout des exigences de sécurité, de partage paramétrable et de synchronisation hors-ligne issues de [l'audit du 23/10](audit_2026-10-23.md) (voir [discovery](sdd/01_discovery.md)).

> - **v2.1.0 (23/10/2026)** : premiers retours d'usage ([discovery](sdd/02_discovery_retours_utilisateurs.md)) : règles de design mesurables (module 9), activités sans jour / « Idées » (REQ-2.1 révisé, REQ-2.4), statut en un tap (REQ-2.5), sélecteur de contacts (REQ-3.5), import du répertoire à la configuration (REQ-3.6), ouverture sur le jour courant et rappel (REQ-7.5 à 7.7).
> - **v2.2.0 (24/10/2026)** : refonte visuelle, design system « Soleil » ([ADR-010](adr/ADR-010-design-system-soleil.md)) : neutres chauds et accent unique, polices et icônes hébergées (hors-ligne garanti), écran Programme centré sur le jour, onglet « Préparatifs » renommé « À faire », barre latérale sur ordinateur, synchro en icône à trois états, aucune régression fonctionnelle. Nouvelle exigence REQ-UX-5 (aucun débordement de 320 à 430 px et sur grand écran, testé).
> - **v2.3.0 (31/12/2026, lot 0)** : corrections hors Cameroun ([spécification](sdd/06_spec_lot0_corrections.md)). Reconnaissance du pays (REQ-1.4), préparation et alertes selon la destination (REQ-4.1 révisé, REQ-4.3, REQ-4.4), devises du pays seulement (REQ-5.4 révisé, REQ-5.6), passeports dans le profil (REQ-7.8), assistant en 2 étapes (REQ-7.2 révisé). Supprimé : la question « profil du voyage » et le champ `activityPurposes` (§7).
> - **v2.4.0 (31/12/2026, lot 1)** : budget ([spécification](sdd/07_spec_lot1_budget.md)). Saisie en 2 touches plus les chiffres (REQ-5.3 révisé), taux sur une ligne (REQ-5.2 révisé), consultation par catégorie et par date (REQ-5.7), reste par jour (REQ-5.8), budget facultatif (REQ-5.9), huit catégories affichées (REQ-5.10), « + » permanent (REQ-UX-1 révisé), geste retour (REQ-UX-7). Supprimés : bloc convertisseur et libellé obligatoire (§7). Tant que le lot n'est pas en ligne, la v2.3 fait foi.
> - **v2.5 à v3.0 (lot 2, validé le 31/12/2026)** : tout le front en « Cap », en trois mises en ligne ([spécification](sdd/08_spec_lot2_front.md), module 10).

---

## 1. Contexte & Vision Produit

### 1.1 Contexte
La planification d'un voyage à l'étranger (séjours de 2 à 3 semaines, par exemple au **Cameroun** avec des étapes à Douala, Yaoundé et Kribi) est souvent fragmentée entre plusieurs outils : notes éparses, tableurs complexes, messages de contacts locaux et listes de tâches papier.

Les outils existants imposent souvent une rigidité excessive (heure, adresse exacte et coût obligatoires dès la saisie), alors que la réalité du voyageur est **évolutive et progressive**.

### 1.2 Vision & Philosophie Produit
CapVoyage est un planificateur de voyage axé sur :
1. **L'enregistrement progressif des activités** : noter immédiatement une simple idée (« Dîner avec oncle Paul »), puis l'enrichir plus tard (horaire, lieu, contacts, catégorie, statut).
2. **Le suivi jour par jour**, avec une vision claire du programme sur plusieurs semaines.
3. **Un carnet de contacts dédié (« Avec qui »)** pour associer des personnes aux activités.
4. **Un budget multi-devises en temps réel** avec conversion automatique (1 EUR = 655,957 XAF).
5. **Une To-Do avant le voyage** pour sécuriser les formalités (visa, fièvre jaune, antipaludéen, valise).
6. **Une fiabilité nomade** : utilisable sans réseau, sans perte de données au retour de la connexion.
7. **Une maîtrise de la confidentialité** : chaque voyageur ne voit que ses voyages, et ne partage que ce qu'il choisit.

---

## 2. Personas & Cas d'Usage Principaux

### 2.1 Persona principal : Steve (voyageur organisé et pragmatique)
- **Objectif :** préparer et vivre un voyage de 2 à 3 semaines au Cameroun sans stress, en gardant la trace de ses rencontres, activités et dépenses.
- **Besoins :**
  - Noter une activité au vol sans être bloqué par des champs obligatoires inutiles.
  - Savoir chaque matin ce qui est prévu, à quelle heure, où et avec qui.
  - Maîtriser son budget en temps réel avec la conversion EUR ↔ XAF.
  - Ne rien oublier avant le départ (visa, vaccin fièvre jaune, trousse médicale).
  - Travailler sur téléphone **et** sur ordinateur, y compris sans réseau.
  - Partager son programme avec sa famille **sans** dévoiler son budget ni les numéros de ses contacts.

### 2.2 Persona secondaire : la famille de Steve (lectrice d'un lien de partage)
- **Objectif :** savoir quand et où retrouver Steve.
- **Besoin :** consulter les seules sections que Steve a choisi de partager, sans compte et sans pouvoir rien modifier.

### 2.3 Persona secondaire : le prospect (mode démo)
- **Objectif :** essayer l'application sur le voyage exemple au Cameroun sans créer de compte.
- **Besoin :** manipuler librement la démo, sans voir les modifications des autres visiteurs.

---

## 3. Spécifications Fonctionnelles Détaillées

### Module 1 : Gestion du Voyage & Calendrier Jour par Jour
- **REQ-1.1 :** L'utilisateur crée et configure son voyage en renseignant le pays cible, la date de début et la date de fin.
- **REQ-1.2 :** L'application génère automatiquement la liste ordonnée des journées (`Jour 1 : JJ/MM/AAAA`, etc.).
- **REQ-1.3 :** L'utilisateur attribue une étape / ville principale à chaque journée (ex : `Jour 1-5 : Douala`).
- **REQ-1.4 (pays reconnu, nouveau v2.3) :** un pays du catalogue est reconnu quelle que soit la façon de le taper : casse, accents, apostrophe droite ou courbe, espaces en trop. Un nom partiel n'est jamais pris pour un autre pays quand il s'agit de formalités ou de devise. Un pays hors catalogue est accepté et traité comme « destination inconnue » (REQ-4.3).

### Module 2 : Activités avec Enregistrement Progressif
- **REQ-2.1 (enregistrement minimal, révisé v2.1) :** l'ajout d'une activité ne requiert qu'un **titre**. Le **jour est optionnel** : sans jour, l'activité est une **idée** (REQ-2.4). Le statut reste manuel : « sans jour » est un état distinct du statut (« À planifier » reste le statut initial).
- **REQ-2.2 (enrichissement progressif) :** tout au long du voyage, l'utilisateur peut ajouter ou modifier :
  - **Catégorie :** Famille, Amis, Sorties, Loisir, Travail, Logistique, Découverte, Santé/Bien-être.
  - **Horaire :** heure précise (ex : 14:30) ou créneau libre (Matin, Après-midi, Soirée).
  - **Lieu :** nom du lieu, quartier, ville.
  - **Participants (« Avec qui ») :** un ou plusieurs contacts du carnet.
  - **Notes / détails.**
  - **Statut :** `À planifier`, `Confirmé`, `Effectué`, `Annulé`.
- **REQ-2.4 (Idées, nouveau v2.1) :** l'utilisateur dispose d'un **bac à idées** : activités sans jour.
  - L'ajout rapide propose « Ajouter au jour N » ou « Ajouter aux idées ».
  - Les idées sont listées dans une section repliable en tête du Programme (pas d'onglet supplémentaire), avec leur compteur.
  - L'action « Placer » affecte une idée à un jour (et un créneau facultatif) ; l'inverse, « Remettre aux idées », est possible depuis la fiche. Aucun détail n'est perdu.
  - Les idées sont **exclues** de l'export `.ics`, du briefing du jour et du rappel de prochaine activité ; elles **ne sont pas transmises** au lecteur d'un lien de partage.
  - Une dépense peut être rattachée à une idée.
- **REQ-2.5 (statut en un tap, nouveau v2.1) :** sur la liste, sans ouvrir la fiche : une tâche (Module 4) bascule `À faire ↔ Fait` d'un tap ; une activité **du jour courant ou passée** peut être marquée `Effectué` d'un bouton ✓. Chaque bascule est annulable (toast, 5 s). `En cours` et `Annulé` restent accessibles depuis la fiche.
- **REQ-2.3 :** l'utilisateur peut **déplacer une activité vers un autre jour**, depuis le sélecteur de jour de la fiche d'activité. L'ordre d'affichage dans une journée est déterminé par le bloc temporel et l'heure ; il n'est pas réordonnable manuellement (voir §7).

### Module 3 : Carnet de Contacts dédié (« Avec qui »)
- **REQ-3.1 :** gestion d'un répertoire des personnes rencontrées ou accompagnantes.
- **REQ-3.2 :** chaque fiche comprend : nom, relation (Famille, Ami, Guide, Chauffeur, Collègue, Autre), téléphone/WhatsApp, ville, notes.
- **REQ-3.3 :** association de plusieurs contacts à une activité.
- **REQ-3.4 :** vue synthétique par contact, listant toutes ses activités.
- **REQ-3.5 (sélecteur de contacts, nouveau v2.1) :** l'association de contacts à une activité (fiche et ajout rapide) passe par un **sélecteur à recherche** en feuille basse : champ de filtre, contacts récents en tête, tap = ajout/retrait d'une pastille, multi-sélection, « + Nouveau » en bas. Il remplace le nuage de cases et le bouton `@Contact` ; la suggestion en ligne quand on tape `@` dans la barre d'ajout est conservée (autocomplétion, sans fenêtre). Les relations proposées restent celles de l'application : Famille, Amis, Pro / Affaires, Guide / Chauffeur, Autre.
- **REQ-3.6 (import du répertoire à la configuration, nouveau v2.1) :** l'étape « contacts » de l'assistant (et l'onglet Contacts) permet de charger des contacts depuis : (a) le sélecteur natif quand le navigateur le fournit (Chrome Android), (b) un fichier **vCard (.vcf)**, (c) une **saisie en lot** (un nom par ligne). Les sources alimentent un **écran de tri unique** où chaque contact reçoit sa **relation** en un tap (actions « Tout en Ami » et « Ignorer »). Rien n'est enregistré avant validation ; seuls les contacts conservés entrent dans le voyage.

### Module 4 : To-Do Pré-Voyage & Formalités
- **REQ-4.1 (révisé v2.3) :** à la création, l'application propose des tâches à accomplir avant le départ, classées par catégorie (Formalités, Santé, Bagages, Finances). La liste **dépend de la destination** (REQ-4.3). La liste reste courte. La trousse de soins n'est plus proposée. L'utilisateur ajoute et supprime ses tâches librement ; l'application ne modifie jamais une liste existante.
- **REQ-4.2 :** chaque tâche possède un titre, une échéance, un statut (À faire, En cours, Fait) et une priorité (Haute, Moyenne, Basse).
- **REQ-4.3 (règles par destination, nouveau v2.3) :**
  - Les règles d'entrée et de santé sont des **données** (une fiche par pays), jamais des conditions dispersées dans le code. Chaque fiche porte sa **source officielle** et sa **date de vérification**.
  - Une obligation (visa, autorisation, vaccin) n'est affirmée que si la source la donne. Sinon la tâche dit « à vérifier ».
  - **Par défaut, sans passeport indiqué :** libre circulation dans l'espace Schengen (29 pays), donc aucune formalité d'entrée ; **hors de Schengen, un visa est à prévoir**, et la tâche invite à indiquer son passeport dans le profil.
  - **Passeport français indiqué (REQ-7.8) :** la règle du pays s'applique. Visa pour le Cameroun et la Côte d'Ivoire ; ESTA pour les États-Unis ; AVE pour le Canada ; rien pour le Sénégal, le Maroc et le Japon jusqu'à 90 jours, ni pour la Chine jusqu'à 30 jours. Au-delà, ou pour un pays sans fiche, « Vérifier les conditions d'entrée ».
  - **Passeport camerounais indiqué :** pas de visa pour le Cameroun. Avec les deux passeports, la règle la plus favorable s'applique.
  - Un vaccin n'est jamais affirmé pour un pays sans fiche.
  - Aucune tâche ne cite un autre pays, une autre monnaie ou un autre opérateur que ceux de la destination.
- **REQ-4.4 (alertes justes, nouveau v2.3) :**
  - L'alerte « formalité d'entrée » (20 jours avant le départ, urgente à 7) n'apparaît que si, pour les passeports indiqués, l'entrée demande un visa, une autorisation ou une vérification. Elle suit le profil : indiquer son passeport la fait disparaître aussitôt si elle n'a plus lieu d'être. Son texte nomme la bonne démarche (visa, AVE, ESTA, conditions d'entrée).
  - L'alerte « fièvre jaune » (15 jours avant) n'apparaît que si la destination **exige** le vaccin.
  - Une tâche de visa ou de vaccin **écrite par l'utilisateur** garde son alerte partout, sans le mot « obligatoire ».
  - Le lecteur d'un lien de partage ne voit pas d'alerte de formalité : son passeport n'est pas celui du voyageur.
  - La règle s'applique **à l'affichage** : un voyage créé avant la v2.3 cesse d'afficher de fausses alertes. Ses tâches ne sont ni modifiées ni supprimées.

### Module 5 : Budget & Dépenses Multi-Devises
- **REQ-5.1 :** budget global et devise de référence (ex : EUR).
- **REQ-5.2 (révisé v2.4) :** devise secondaire et taux de change (ex : 1 EUR = 655,957 XAF), modifiables. Le taux tient sur une ligne de l'écran Budget, qui ouvre son réglage et son actualisation. La conversion se fait dans la saisie, sans bloc convertisseur.
- **REQ-5.3 (révisé v2.4) :** noter une dépense prend **2 touches plus les chiffres** : « + », le montant, la catégorie, qui enregistre et ferme.
  - Seuls le montant et la catégorie sont nécessaires. Le libellé est facultatif et se tape en modification ; sans libellé, la dépense porte le nom de sa catégorie.
  - La date et la devise sont proposées et toujours visibles : date du jour **à la destination** (dernier jour du séjour s'il est terminé) ; devise du budget avant le départ, devise du pays à partir du départ. Une date future est refusée, une date d'avant le départ est acceptée.
  - L'équivalent dans la devise du budget s'affiche pendant la saisie, si les devises diffèrent.
  - Enregistrer, modifier et supprimer sont annulables. Un double appui n'enregistre qu'une dépense. Un montant tapé puis fermé est retrouvé à la réouverture.
  - Tout fonctionne sans réseau (REQ-6.1).
- **REQ-5.4 (révisé v2.3) :** calculs instantanés : total dépensé, solde restant, répartition par catégorie, en devise de référence, et aussi en devise locale **si le voyage en a une** (REQ-5.6).
- **REQ-5.5 (nouveau) :** l'actualisation des taux passe par le serveur CapVoyage (pas d'appel direct du navigateur vers un service tiers). Les devises à parité fixe (XAF, XOF) gardent leur taux officiel et l'interface l'indique.
- **REQ-5.6 (devises du pays seulement, nouveau v2.3) :** l'application ne propose que l'euro et la devise de la destination : euro seul en zone euro, dollar et euro aux États-Unis, FCFA et euro au Cameroun. Le dirham (Maroc) et le yen (Japon) sont ajoutés. La seconde devise est celle de la destination si elle diffère de celle du budget ; sinon l'euro si le budget n'est pas en euros ; **sinon il n'y en a pas**.
  - Sans seconde devise, l'écran Budget n'affiche ni équivalent, ni taux, ni convertisseur. Aucune devise n'est ajoutée par défaut.
  - Quand une seule devise est possible, le champ « Devise » disparaît (création, budget, dépense).
  - Une dépense déjà enregistrée dans une autre devise reste comptée, convertie et modifiable dans sa devise.
  - Pays hors catalogue : euro seulement, sans affirmer que c'est la monnaie du pays.
  - Aucun montant ni nom de devise d'exemple n'est écrit dans la page avant le calcul.
- **REQ-5.7 (consulter, nouveau v2.4) :** les dépenses sont triées par date, la plus récente en premier, et regroupées par jour avec leur total. Toucher une catégorie affiche ses dépenses, leur total et leur part du voyage. Toucher une dépense l'ouvre.
- **REQ-5.8 (reste par jour, nouveau v2.4) :** l'écran Budget met en avant un seul montant, le reste. Dessous, le reste par jour : divisé par la durée du voyage avant le départ, puis par les jours restants, aujourd'hui compris. Arrondi vers le bas ; absent si le budget est dépassé ou le voyage terminé.
- **REQ-5.9 (budget facultatif, nouveau v2.4) :** un voyage peut ne pas avoir de budget. Il n'est alors jamais « dépassé » : l'écran montre le total dépensé et propose d'en fixer un. Un budget peut être retiré. La création d'un voyage continue de le demander jusqu'au lot 2.
- **REQ-5.10 (huit catégories, nouveau v2.4) :** Manger, Transport, Logement, Sorties, Achats, Santé, Internet, Autre. C'est un regroupement **d'affichage** : les catégories enregistrées ne sont jamais réécrites. « Frais bancaires & Change » et toute valeur inconnue s'affichent dans « Autre ».

### Module 6 : Hors-Ligne, Persistance & Synchronisation
- **REQ-6.1 (réécrit) : synchronisation hors-ligne sans perte.**
  - Toute modification est enregistrée immédiatement sur l'appareil.
  - Sans réseau, la modification est placée dans une **file d'attente de synchronisation**, rejouée automatiquement au retour du réseau et à l'ouverture de l'application.
  - Chaque voyage porte un **numéro de version**. Une modification envoyée sur une version périmée est refusée par le serveur (conflit). L'utilisateur reçoit alors la version serveur, et sa copie locale reste récupérable via « Restaurer ma version ».
  - Un **indicateur de synchronisation** visible affiche « Enregistré », « En attente de synchro » ou « Conflit ».
- **REQ-6.2 :** *supprimée en v2.0 (export/import JSON, voir §7).*
- **REQ-6.3 :** *supprimée en v2.0 (impression/PDF, voir §7).*
- **REQ-6.4 (renforcé, ADR-009) :** l'application s'ouvre et s'affiche sans réseau (PWA).
  - Une nouvelle version déployée est détectée **sans action de l'utilisateur** : au retour sur l'application, au retour du réseau et toutes les 30 minutes.
  - L'utilisateur voit « Nouvelle version disponible » et actualise d'un tap ; l'application se recharge d'elle-même seulement si rien n'est ouvert ni en attente de synchro. Aucune saisie ni modification n'est perdue.
  - Un appareil resté sur une très ancienne version est mis à jour automatiquement, au plus une fois sans prévenir.
  - Une page de secours `/reset` et une entrée « Actualiser l'app » renouvellent l'application **sans effacer les données locales**.
  - La version et le numéro de build sont visibles (Profil et menu).
  - Les fichiers du front sont référencés par des URLs versionnées (`?v=build`) : un cache HTTP périmé du navigateur ne peut jamais servir une ancienne version après une publication.

### Module 7 : Comptes, Multi-Voyages & Partage (formalisation V2–V4 + v2.0)
- **REQ-7.1 (auth sans mot de passe) :** connexion par code à 6 chiffres envoyé par e-mail, valable 15 minutes, avec 5 essais au plus par code.
- **REQ-7.2 (multi-voyages) :** un compte possède plusieurs voyages et bascule de l'un à l'autre. **Révisé v2.3 :** un assistant en **2 étapes** crée un voyage (destination, dates et budget ; puis contacts, facultatifs). La seconde étape a un seul bouton de validation, « Créer mon voyage », avec ou sans contact.
- **REQ-7.3 (mode démo) :** un visiteur sans compte explore le voyage exemple « Cameroun ».
- **REQ-7.4 (export calendrier) :** export du programme au format `.ics` (RFC 5545).
- **REQ-7.5 (ouverture sur le jour courant, v2.1) :** pendant le séjour, le Programme s'ouvre sur **aujourd'hui** ; avant le départ sur le Jour 1 avec un compte à rebours ; après le retour sur le dernier jour. La date du jour est calculée dans le **fuseau du lieu du séjour**.
- **REQ-7.6 (rappel dans l'application, v2.1) :** à l'ouverture et chaque minute, le jour courant affiche « Prochaine : <titre> dans <durée> » pour la prochaine activité horodatée (hors idées). Aucune permission requise, fonctionne hors-ligne.
- **REQ-7.7 (alarmes calendrier, v2.1) :** l'export `.ics` ajoute une alarme (`VALARM`) 1 h avant chaque activité horodatée. Pas de notification push (voir §7).
- **REQ-7.8 (mes passeports, nouveau v2.3) :** dans le Profil, l'utilisateur peut indiquer un passeport français, camerounais, les deux ou aucun. Facultatif, jamais demandé à la création d'un voyage. Seul le pays du passeport est gardé, jamais son numéro. Le choix suit le compte sur ses appareils, marche hors ligne, et n'est jamais transmis au lecteur d'un lien de partage.
- **REQ-SHARE-1 (partage paramétrable) :**
  - Le propriétaire **active ou désactive** le lien de partage. Désactivé, le lien ne donne plus accès à rien.
  - Il **choisit les sections partagées** parmi : Programme, À faire, Budget, Contacts. **Par défaut, seul le Programme est partagé.**
  - Il peut **régénérer** le lien, ce qui invalide l'ancien.
  - Le lecteur voit les sections partagées en **lecture seule**, avec un bandeau explicite ; les onglets non partagés sont masqués.
  - Les données d'une section non partagée **ne sont jamais transmises** au lecteur. Quand « Contacts » n'est pas partagé, les activités du Programme n'affichent pas les participants.

### Module 9 : Ergonomie & Règles de design (nouveau v2.1)
Ces règles sont inscrites dans `DESIGN.md` et vérifiées par des tests.
- **REQ-UX-1 (une action primaire par écran) :** chaque écran et chaque modale n'a qu'un bouton primaire ; les autres actions sont secondaires ou dans un menu. **Révisé v2.4 :** le « + » (noter une dépense) est permanent sur les quatre onglets et ne compte pas dans cette règle ; il est absent en lecture seule.
- **REQ-UX-2 (en-tête mobile sobre) :** sous 768 px, l'en-tête ne porte que l'identité (titre du voyage, dates sur une ligne, indicateur de synchro) et **un menu « ⋯ »** regroupant Partager, Nouveau voyage, Profil, Déconnexion. Les 4 onglets ne figurent **que** dans la barre basse. Sur ordinateur (> 768 px), les onglets sont dans une barre latérale.
- **REQ-UX-3 (densité et texte) :** au plus 4 contrôles interactifs dans l'en-tête, aucun texte coupé ou chevauché (ellipse si trop long), libellés de bouton de 1 à 2 mots (« Nouveau », « Partager »).
- **REQ-UX-4 (cohérence) :** espacements, rayons et tailles de texte proviennent exclusivement des tokens de `DESIGN.md` ; aucune valeur isolée.
- **REQ-UX-5 (aucun débordement, nouveau v2.2) :** à 320, 360, 390, 430 et 1280 px, avec des textes (noms, titres, lieux) et des montants très longs, aucune page n'est plus large que l'écran, aucun élément ne sort du cadre et toute cible tactile mesure au moins 44 px. Vérifié par `TC-LAY`.
- **REQ-UX-6 (hors-ligne visuel, nouveau v2.2) :** polices et icônes sont servies par l'application et précachées ; aucune ressource d'un service tiers n'est chargée à l'exécution.
- **REQ-UX-7 (geste retour, nouveau v2.4) :** sur Android, le geste retour ferme la saisie ou la liste ouverte avant de quitter l'application. Dans ce lot, il concerne la saisie, la liste des dépenses et les fenêtres existantes.

### Module 10 : Le voyage d'abord (lot 2, v2.5 à v3.0, 🆕)
[Spécification](sdd/08_spec_lot2_front.md). Tant qu'une publication n'est pas en ligne, les exigences actuelles font foi.

- **REQ-8.1 (navigation, v2.5) :** un voyage a trois onglets, Préparer, Programme et Budget, et un « + » qui note une dépense. L'en-tête porte le retour, la ville, l'avancement et la synchro. Sur Android, le geste retour remonte d'un écran. *Remplace REQ-UX-2 et complète REQ-UX-7.*
- **REQ-8.2 (Préparer, v2.5) :** la prochaine tâche est mise en avant ; toucher une tâche la coche. Les nouveaux voyages ont des échéances, les anciens n'en reçoivent pas. Cocher le transport ou le logement propose de noter son prix. *Révise REQ-4.2 : priorité et « En cours » ne s'affichent plus.*
- **REQ-8.3 (Programme, v2.5) :** le prochain rendez-vous est visible sans défiler. Une activité est « calée » (un jour, une heure facultative) ou une « envie ». Lieu et note facultatifs. *Remplace les blocs horaires, REQ-2.2, 2.4 et 2.5 ; REQ-7.6 demeure.*
- **REQ-8.4 (réglages du voyage, v2.5) :** dates, étapes, avec qui, budget, partage et suppression se règlent au même endroit. Changer les dates ne perd ni ne duplique aucune activité et ne change la date d'aucune dépense. Un voyage supprimé se récupère pendant 30 jours. Les contacts existants restent consultables et joignables dans « Avec qui ». *Remplace REQ-3.2 à 3.6 ; la suppression d'un voyage revient dans le périmètre (§7).*
- **REQ-8.5 (accueil, v2.6) :** l'application s'ouvre sur les voyages : le voyage en cours ou le prochain, puis les suivants et les passés. Tous sont lisibles et modifiables sans réseau.
- **REQ-8.6 (Mon année, v2.6) :** total, jours, coût par jour et répartition des voyages partis dans l'année, convertis au taux de chaque voyage.
- **REQ-8.7 (créer, v2.6) :** quatre questions (où, quel genre, quand, avec qui), sept touches, sans clavier pour une ville de la liste. Le genre ajuste les tâches. Le budget est facultatif. Un voyage créé sans réseau est envoyé une seule fois. *Remplace l'assistant de REQ-7.2.*
- **REQ-8.10 (identité du voyage, v2.6) :** la couleur et la boussole du voyage occupent le haut de chacun de ses écrans, avec un seul élément dominant ; les listes sont dessous, sur blanc. Le texte y tient 7:1. *Direction 1, choisie le 31/12/2026.*
- **REQ-8.8 (thème, v3.0) :** clair ou sombre, selon le réglage du téléphone.
- **REQ-8.9 (retraits, v2.5) :** onglet Contacts, export `.ics` et alarmes (REQ-7.4, 7.7), blocs horaires, modèles d'activité, filtres par catégorie, import du répertoire. Aucune donnée existante n'est effacée.

### Module 11 : Retours sur la v2.6 (v2.7)
[Spécification](sdd/09_spec_retours_v2.7.md).

- **REQ-8.11 (genres) :** un voyage a un ou plusieurs genres ; leurs tâches s'ajoutent sans doublon. *Révise REQ-8.7 : la création prend un toucher de plus.*
- **REQ-8.12 (note de dépense) :** une note facultative se saisit avec la dépense, sans bouton de validation de plus : la catégorie enregistre.
- **REQ-8.13 (messages) :** les messages suivent la direction visuelle du voyage ; une erreur ne ressemble jamais à une réussite ; « Annuler » reste disponible.
- **REQ-8.14 (tâche) :** le rond coche, le texte ouvre la tâche : échéance, note, nom, retrait, tous annulables. *Révise REQ-8.2 (« toucher une tâche la coche »).*
- **REQ-8.15 (envies sur un jour) :** ajouter à un jour propose d'abord les envies ; en toucher une la place.

### Module 12 : À plusieurs (v3.1)
[Spécification](sdd/10_spec_a_plusieurs.md).

- **REQ-9.1 (activation) :** « Qui a payé » et l'invitation s'activent voyage par voyage. Un voyage en solo n'en montre rien hors des réglages et de « Avec qui ». Ailleurs, une seule ligne par écran le propose, et se retire pour de bon.
- **REQ-9.2 (payeur) :** noter une dépense garde le même nombre de touches. Par défaut, la personne qui note paie pour tous.
- **REQ-9.3 (soldes) :** les soldes s'annulent au centime ; un remboursement n'est pas une dépense.
- **REQ-9.4 (inviter) :** un lien à usage unique, valable 7 jours, créé par le propriétaire.
- **REQ-9.5 (rejoindre) :** l'invité voit qui invite et quel voyage, puis confirme.
- **REQ-9.6 (commun) :** un membre lit et modifie tout le voyage. Inviter, retirer un accès, gérer le lien en lecture seule et supprimer restent au propriétaire.
- **REQ-9.7 (départ) :** quitter ou être retiré ferme l'accès ; les dépenses et les comptes restent.
- **REQ-9.8 (en même temps) :** deux modifications concurrentes d'un voyage partagé se fusionnent sans question ni perte.

### Module 8 : Sécurité & Confidentialité (nouveau, v2.0)
- **REQ-SEC-1 (propriété) :** un voyage n'est lisible et modifiable que par son propriétaire et les membres qu'il a invités, authentifiés (v3.1). L'identifiant de voyage et de propriétaire envoyés par le client ne sont jamais utilisés pour décider de l'accès.
- **REQ-SEC-2 (lecture seule réelle) :** un lien de partage ne permet aucune écriture, quel que soit le contenu de la requête.
- **REQ-SEC-3 (démo isolée) :** les manipulations faites en démo restent sur l'appareil du visiteur ; elles ne modifient jamais les données du serveur. La réinitialisation serveur de la démo est indisponible en production.
- **REQ-SEC-4 (sessions et anti-abus) :**
  - Une session expire après **30 jours sans activité** ; un compte peut avoir plusieurs sessions simultanées (téléphone + ordinateur).
  - Les demandes et vérifications de code sont limitées **par adresse IP réelle** (`Fly-Client-IP` en production) **et par adresse e-mail**.
  - Les codes et jetons sont générés par un générateur cryptographique.
- **REQ-SEC-5 (en-têtes) :** l'application envoie une politique de sécurité de contenu (CSP) limitant scripts et connexions à sa propre origine.

---

## 4. Modèle de Données

```mermaid
erDiagram
    USER ||--o{ SESSION : opens
    USER ||--o{ TRIP : owns
    TRIP ||--o{ DAY : contains
    TRIP ||--o{ CONTACT : has
    TRIP ||--o{ EXPENSE : tracks
    TRIP ||--o{ TODO_ITEM : requires
    TRIP ||--o{ CURRENCY_CONFIG : defines
    TRIP ||--|| SHARING : exposes
    DAY ||--o{ ACTIVITY : schedules
    ACTIVITY }o--o{ CONTACT : involves
    EXPENSE }o--o| ACTIVITY : linked_to
```

### 4.1 Entités principales
1. **User** (`id`, `email`, `createdAt`, `lastLoginAt`, `currentTripId`, `trips[]`, `globalContacts[]`, `passports[]` *(v2.3)*)
2. **Session** (`token`, `userId`, `createdAt`, `lastSeenAt`, `expiresAt`) — *nouveau v2.0*
3. **Trip** (`id`, `userId`, `country`, `title`, `startDate`, `endDate`, `baseCurrency`, `totalBudget`, `version`, `createdAt`, `updatedAt`)
4. **Sharing** (`enabled`, `token`, `sections { planning, todos, budget, contacts }`, `updatedAt`) — *nouveau v2.0, remplace `shareToken`*
5. **Day** (`id`, `dayNumber`, `date`, `city`, `notes`)
6. **Activity** (`id`, `dayId` *(optionnel depuis v2.1 : absent = idée, stockée dans `trip.ideas[]`, voir ADR-007)*, `title`, `category`, `time`, `location`, `contactIds[]`, `status`, `notes`, `createdAt`)
7. **Contact** (`id`, `name`, `relationship`, `phone`, `city`, `notes`)
8. **Expense** (`id`, `activityId`, `label` *(peut être vide depuis v2.4)*, `amount`, `currency`, `category`, `date`, `convertedBaseAmount`, `createdAt`)
9. **TodoItem** (`id`, `title`, `category`, `dueDate`, `priority`, `status`, `key` *(facultatif, v2.3 : identifie une tâche proposée par l'application, par exemple `entree` ou `fievre-jaune`)*)
10. **CurrencyConfig** (`code`, `name`, `symbol`, `rateToBase`)

---

## 5. Critères d'Acceptation (Gherkin)

### Scénario 1 : Ajout minimal puis enrichissement progressif d'une activité
```gherkin
Fonctionnalité: Enregistrement progressif d'activité
  Scénario: Création rapide puis enrichissement
    Étant donné un voyage au "Cameroun" configuré pour le "Jour 3"
    Quand je crée une activité avec uniquement le titre "Visite des chutes de la Lobé"
    Alors l'activité est enregistrée avec le statut "À planifier"
    Et les champs heure, lieu et contacts restent facultatifs et vides
    Quand j'édite l'activité pour ajouter:
      | heure     | 14:00              |
      | lieu      | Kribi              |
      | catégorie | Loisir             |
      | contacts  | ["Guide Emmanuel"] |
      | statut    | Confirmé           |
    Alors l'activité contient toutes ces informations enrichies
```

### Scénario 2 : Conversion et calcul automatique du budget multi-devises
```gherkin
Fonctionnalité: Budget et devises
  Scénario: Dépense en Francs CFA convertie en Euros
    Étant donné un budget de base en "EUR" avec le taux "1 EUR = 655.957 XAF"
    Quand j'enregistre une dépense de 32798 XAF dans la catégorie "Transport"
    Alors la conversion calculée est exactement 50.00 EUR
    Et le solde restant du budget est mis à jour en conséquence
```

### Scénario 3 : Suivi des formalités To-Do pré-voyage
```gherkin
Fonctionnalité: To-Do pré-voyage
  Scénario: Validation d'une formalité médicale
    Étant donné une tâche "Vaccin Fièvre Jaune obligatoire" dans la catégorie "Santé"
    Quand je marque la tâche comme "Fait"
    Alors le compteur de progression des formalités augmente
```

### Scénario 4 : Propriété des voyages (REQ-SEC-1)
```gherkin
Fonctionnalité: Isolation des voyages
  Scénario: Tentative d'écriture sur le voyage d'un autre compte
    Étant donné Alice propriétaire du voyage "Cameroun"
    Et Bob connecté avec son propre compte
    Quand Bob envoie une modification portant l'identifiant du voyage d'Alice
    Alors la modification est refusée
    Et le voyage d'Alice est inchangé
  Scénario: Écriture sans être connecté
    Quand une modification de voyage est envoyée sans session valide
    Alors elle est refusée
```

### Scénario 5 : Partage paramétrable (REQ-SHARE-1, REQ-SEC-2)
```gherkin
Fonctionnalité: Lien de partage personnalisé
  Scénario: Partage du seul programme
    Étant donné Steve qui active le partage avec la seule section "Programme"
    Quand sa tante ouvre le lien
    Alors elle voit les journées et les activités en lecture seule
    Et elle ne voit ni les onglets ni les données "À faire", "Budget" et "Contacts"
    Et les participants des activités ne lui sont pas transmis
  Scénario: Désactivation du lien
    Étant donné un lien de partage actif
    Quand Steve désactive le partage
    Alors l'ouverture du lien affiche "Ce lien de partage n'est plus actif"
  Scénario: Régénération du lien
    Quand Steve régénère le lien
    Alors l'ancien lien n'est plus actif et le nouveau donne accès aux mêmes sections
  Scénario: Tentative d'écriture via un lien de partage
    Quand une modification est envoyée avec le jeton de partage
    Alors elle est refusée
```

### Scénario 6 : Synchronisation hors-ligne (REQ-6.1)
```gherkin
Fonctionnalité: Pas de perte hors-ligne
  Scénario: Ajout d'activités sans réseau
    Étant donné que le réseau est coupé
    Quand j'ajoute l'activité "Marché de Mboppi"
    Alors l'indicateur affiche "En attente de synchro"
    Quand le réseau revient
    Alors l'activité est envoyée au serveur et l'indicateur affiche "Enregistré"
    Et après rechargement de la page l'activité est toujours présente
  Scénario: Conflit entre deux appareils
    Étant donné mon téléphone et mon ordinateur sur la même version du voyage
    Quand l'ordinateur enregistre une modification
    Et que le téléphone enregistre ensuite une modification basée sur l'ancienne version
    Alors le téléphone reçoit la version serveur et l'indicateur affiche "Conflit"
    Et la version du téléphone reste proposée
```

### Scénario 7 : Démo isolée (REQ-SEC-3)
```gherkin
Fonctionnalité: Mode démo
  Scénario: Les modifications d'un visiteur ne touchent pas les autres
    Étant donné deux visiteurs en mode démo
    Quand le premier ajoute une activité
    Alors le second ne la voit pas
    Et les données du serveur sont inchangées
```

### Scénario 8 : Bac à idées (REQ-2.1, REQ-2.4)
```gherkin
Fonctionnalité: Activités sans jour
  Scénario: Ajouter une idée puis la placer
    Quand j'ajoute "Restaurant de poisson à Kribi" avec "Ajouter aux idées"
    Alors elle apparaît dans la section "Idées" et dans aucun jour
    Quand je la place sur le Jour 6
    Alors elle quitte les idées, apparaît sur le Jour 6 avec tous ses détails
  Scénario: Les idées restent privées
    Étant donné une idée et un lien de partage actif
    Alors le lecteur ne reçoit aucune idée
    Et l'export .ics ne contient pas l'idée
```

### Scénario 9 : Statut en un tap (REQ-2.5)
```gherkin
Fonctionnalité: Validation rapide
  Scénario: Cocher une tâche sans l'ouvrir
    Quand je touche la pastille de statut de la tâche "Visa"
    Alors son statut devient "Fait", la progression augmente et la fiche ne s'ouvre pas
    Et un toast "Annuler" est proposé pendant 5 secondes
  Scénario: Activité future
    Étant donné une activité d'un jour à venir
    Alors aucun bouton ✓ n'est affiché
```

### Scénario 10 : Import du répertoire (REQ-3.6)
```gherkin
Fonctionnalité: Contacts à la configuration
  Scénario: Import vCard et tri
    Quand je charge un fichier .vcf de 12 contacts dans l'assistant
    Alors un écran de tri me présente les 12 contacts
    Quand j'ignore 2 contacts, choisis "Tout en Ami" puis passe "Oncle Paul" en "Famille"
    Alors 10 contacts sont créés, dont "Oncle Paul" avec la relation "Famille"
```

### Scénario 11 : Ouverture sur le jour courant (REQ-7.5, REQ-7.6)
```gherkin
Fonctionnalité: Aujourd'hui d'abord
  Scénario: Pendant le séjour
    Étant donné un séjour du 01/11 au 21/11 et la date locale du 08/11
    Alors le Programme s'ouvre sur le Jour 8
    Et pour une activité à 13:00, "Prochaine : <titre> dans 1 h 30" s'affiche à 11:30
```

### Scénario 12 : Un voyage qui ne parle que de sa destination (REQ-1.4, 4.1, 4.3, 4.4, 5.6)
```gherkin
Fonctionnalité: Préparation et budget selon la destination
  Scénario: Week-end à Barcelone
    Étant donné un voyage de 3 jours en "Espagne" avec un budget de 600 EUR
    Et un départ dans 5 jours
    Alors aucune tâche ni alerte ne parle de visa, de fièvre jaune ou de paludisme
    Et l'écran Budget n'affiche ni "FCFA", ni taux, ni convertisseur
  Scénario: Le Cameroun ne régresse pas
    Étant donné un voyage au "Cameroun" avec un départ dans 12 jours
    Alors les alertes "visa" et "fièvre jaune" sont affichées
    Et le budget est affiché en euros et en FCFA
  Scénario: Une autorisation n'est pas un visa
    Étant donné un passeport français indiqué dans le profil
    Et un voyage aux "États-Unis" avec un départ dans 12 jours
    Alors l'alerte demande une autorisation "ESTA" et ne parle pas de visa
  Scénario: Voyage créé avant la correction
    Étant donné un voyage à "Barcelone" qui contient encore la tâche "Vaccin Fièvre Jaune"
    Quand je l'ouvre 5 jours avant le départ
    Alors aucune alerte vaccin n'est affichée
    Et la tâche est toujours dans ma liste, et je peux la supprimer
  Scénario: Hors de Schengen, sans passeport indiqué
    Étant donné un voyage au "Sénégal" avec un départ dans 12 jours
    Alors un visa est à prévoir
    Quand j'indique un passeport français dans mon profil
    Alors l'alerte visa disparaît et ma liste de tâches est inchangée
  Scénario: Schengen hors catalogue
    Étant donné un voyage en "Grèce"
    Alors aucune formalité d'entrée n'est proposée et le budget est en euros
```

### Scénario 13 : Création en deux étapes (REQ-7.2)
```gherkin
Fonctionnalité: Assistant sans question inutile
  Scénario: Créer un voyage sans contact
    Étant donné la première étape remplie
    Quand je continue puis touche "Créer mon voyage"
    Alors le voyage est créé et aucune question sur le "profil" n'a été posée
```

### Scénario 14 : Noter une dépense (REQ-5.3, 5.9, 6.1)
```gherkin
Fonctionnalité: Saisie rapide
  Scénario: Deux touches plus les chiffres
    Étant donné un voyage à Barcelone en cours, ouvert sur l'onglet Programme
    Quand je touche « + », tape 18,50 et touche « Manger »
    Alors une dépense de 18,50 EUR datée d'aujourd'hui est enregistrée
    Et le reste diminue de 18,50 €
    Et un message propose « Préciser » et « Annuler »

  Scénario: Payer en FCFA sur place
    Étant donné un voyage au Cameroun en cours, avec un budget en euros
    Quand j'ouvre la saisie
    Alors la devise proposée est le FCFA et la virgule est inactive
    Quand je tape 5000
    Alors je lis « soit 7,62 € »

  Scénario: Payer les billets avant de partir
    Étant donné un voyage au Cameroun qui commence dans un mois, avec un budget en euros
    Quand j'ouvre la saisie
    Alors la devise proposée est l'euro et la date est aujourd'hui

  Scénario: Sans réseau
    Étant donné un téléphone hors ligne
    Quand je note une dépense puis ferme l'application
    Alors elle est présente à la réouverture et part au retour du réseau
```

### Scénario 15 : Lire son budget (REQ-5.7 à 5.10)
```gherkin
Fonctionnalité: Ce qu'il reste
  Scénario: Reste par jour
    Étant donné un voyage de 4 jours, au 2e jour, avec un budget de 900 € et 520,90 € dépensés
    Alors je lis « Il te reste 379,10 € » et « 126 € par jour »

  Scénario: Une catégorie
    Quand je touche « Transport »
    Alors je vois seulement ses dépenses, par jour, la plus récente en haut
    Et leur total et leur part du voyage

  Scénario: Sans budget
    Étant donné un voyage sans budget et une dépense de 10 €
    Alors je lis « Tu as dépensé 10 € » et rien n'indique un dépassement

  Scénario: Le voyage au Cameroun ne change pas
    Étant donné un voyage créé en v2.3, avec une dépense « Frais bancaires & Change »
    Alors le total et le reste sont les mêmes qu'en v2.3
    Et cette dépense s'affiche dans « Autre » et garde sa catégorie d'origine
```

### Scénario 16 : Le voyage d'abord (REQ-8.1 à 8.7, à valider)
```gherkin
Fonctionnalité: Voyager avec trois onglets
  Scénario: Mon voyage au Cameroun après la mise à jour
    Étant donné un voyage créé en v2.4, avec ses contacts, ses activités et ses tâches
    Quand je l'ouvre dans la nouvelle version
    Alors tous les contacts sont dans « Avec qui », avec leur numéro
    Et chaque activité garde son jour, son heure, son lieu et sa note
    Et aucune tâche n'est « En retard »

  Scénario: Décaler un départ
    Étant donné un voyage du 10 au 13 mars, une visite le 10, un vol le 13 et une dépense le 2 février
    Quand je le déplace du 11 au 13 mars
    Alors la visite est le 11, le vol devient une envie, une seule fois chacun
    Et la dépense reste au 2 février

  Scénario: Créer un voyage
    Quand je touche une ville, un genre, deux dates et « À deux »
    Alors le voyage est prêt, avec des tâches adaptées et sans budget
    Et je n'ai pas ouvert le clavier

  Scénario: Mes voyages sans réseau
    Étant donné deux voyages déjà ouverts une fois sur ce téléphone
    Quand je coupe le réseau et note une dépense dans chacun
    Alors les deux dépenses sont enregistrées, chacune dans son voyage, au retour du réseau
```

### Scénario 17 : Retours sur la v2.6 (REQ-8.11 à 8.15)
```gherkin
Fonctionnalité: Corriger ce qui gênait à l'essai
  Scénario: Ville et plage
    Quand je crée Barcelone avec « Ville » et « Plage »
    Alors j'ai « Réserver les visites » et « Crème solaire et maillot », une fois chacune

  Scénario: Dépense avec une note
    Quand je tape 24, ajoute la note « Tapas » et touche « Repas »
    Alors la dépense « Tapas » est enregistrée en Repas, sans autre bouton

  Scénario: Tâche qui ne me convient pas
    Quand je touche son texte puis « Retirer »
    Alors elle disparaît, et « Annuler » la remet à sa place

  Scénario: Placer une envie
    Étant donné une envie « Sagrada Família »
    Quand je choisis le mardi, « Ajouter ce jour-là », puis cette envie
    Alors elle est calée le mardi et n'est plus dans les envies
```

---

## 6. Exigences Non-Fonctionnelles (NFR)
- **NFR-1 (mobile d'abord) :** à 360 px de large, aucun défilement horizontal ; l'en-tête occupe au plus 25 % de la hauteur d'écran (cible v2.1 : 15 %) ; les cibles tactiles mesurent au moins 44 px ; les règles REQ-UX-1 à 4 sont respectées.
- **NFR-2 :** démarrage sans latence perceptible, interface fluide sans rechargement de page.
- **NFR-3 :** zéro perte de données (sauvegarde locale immédiate et synchronisation garantie, REQ-6.1).
- **NFR-4 :** tests automatisés couvrant les règles métier, l'API HTTP (sécurité incluse) et un parcours navigateur de bout en bout ; exécutés en CI à chaque push.
- **NFR-5 :** aucune dépendance d'exécution tierce (Node.js natif, HTML/CSS/JS sans framework).
- **NFR-6 :** sauvegarde quotidienne de la base de production, restaurable.

---

## 7. Hors Périmètre (décision du 23/10/2026)

| Fonctionnalité | Raison | Ancienne référence |
|---|---|---|
| Export / import JSON du voyage (sauvegarde/restauration manuelle) | Jugée inutile par l'utilisateur ; la persistance serveur et la synchronisation couvrent le besoin | REQ-6.2, US-6.2 |
| Impression / récapitulatif PDF du planning | Jugée inutile (« Imprimer ne sert à rien ») ; le partage paramétrable couvre le besoin de diffusion | REQ-6.3, US-6.2 |
| Réordonnancement manuel des activités dans une journée | L'ordre est porté par les blocs temporels et l'heure (temporalité lâche) | REQ-2.3 (partie « changer l'ordre ») |
| Question « Quel est le profil de ce voyage ? » et champ `activityPurposes` | Réponse enregistrée mais jamais utilisée (v2.3). Le lot 2 introduira un type de voyage qui, lui, règle le contenu | Assistant, étape 2 |
| Bloc convertisseur de l'écran Budget | L'équivalent s'affiche pendant la saisie (v2.4) ; il poussait les dépenses hors de l'écran | REQ-5.2 |
| Export `.ics` et alarmes, modèles d'activité, blocs horaires, import du répertoire | Pas utilisés pendant un vrai voyage (v2.5) | REQ-7.4, 7.7, 3.6 |
| Effacement définitif d'un voyage supprimé | Au bout de 30 jours, il n'est plus récupérable mais reste dans la base ; l'effacement automatique est à décider | REQ-8.4 |
| Notifications push / Web Push et notifications locales planifiées | Non fiables sans l'application ouverte ; le push impose une infrastructure serveur. Remplacés par le prochain rendez-vous affiché dans l'application (REQ-7.6) | v2.1 |
| Synchronisation continue du répertoire, dédoublonnage automatique des contacts | Un import ponctuel validé par l'utilisateur suffit | v2.1 |

La sauvegarde **opérationnelle** de la base de production (NFR-6) n'est pas concernée.
