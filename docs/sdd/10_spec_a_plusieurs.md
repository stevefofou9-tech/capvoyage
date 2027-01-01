# Spécification : « Qui a payé » et « Voyager à plusieurs » (v3.1)

**Date :** 31/12/2026 · **Statut :** choix E1 à E5 validés par Steve, mise en ligne le 01/01/2027
**Exigences :** REQ-9.1 à 9.8 du [PRD](../PRD.md) · **Décision :** [ADR-014](../adr/ADR-014-voyage-a-plusieurs.md) · **Tests :** [cahier, module 31](../cahier_de_test.md)

## 1. But

Partir en couple ou en bande : savoir qui doit quoi, et tenir le même voyage à plusieurs téléphones. La capture bancaire et le ticket sont abandonnés.

**Contrainte de Steve :** tous les voyages ne se partagent pas. La fonction s'active par voyage, sans être invasive ni invisible.

## 2. Deux fonctions indépendantes

| | Qui a payé | Voyager à plusieurs |
|---|---|---|
| Sert à | Répartir les dépenses | Tenir le même voyage à deux comptes |
| Compte nécessaire | Non | Oui, pour chacun |
| Sans l'autre | Un seul téléphone note pour tous | Tout est commun, personne ne se doit rien |

## 3. Où ça se voit (REQ-9.1)

| Voyage | Ce qui s'affiche |
|---|---|
| En solo, ou « avec qui » non précisé | Rien, sauf une ligne dans les réglages et dans « Avec qui » |
| À deux, amis, famille | En plus, **une** ligne discrète dans Budget dès la première dépense, et **une** au bas de Préparer avant le départ. Chacune se retire d'une touche, pour de bon |
| « Qui a payé » actif | Une ligne « Léa te doit 42 € » dans Budget ; « Payé par toi, pour vous deux » dans la saisie |
| Voyage partagé | « avec Léa » sous le nom du voyage |

Désactiver « Qui a payé » n'efface rien : le réactiver retrouve les comptes.

## 4. Qui a payé

- **Noter une dépense ne change pas (REQ-9.2) :** montant, catégorie. Par défaut, c'est toi qui paies, pour tout le monde. Une touche sur « Payé par toi, pour vous deux » change l'un ou l'autre.
- **« Perso »** : une dépense pour une seule personne, payée par elle, ne crée aucune dette. Elle compte dans le budget du voyage et **reste visible des autres**.
- **À l'activation**, les dépenses déjà notées sont partagées ou gardées pour toi : une question, une touche. Même question quand quelqu'un s'ajoute après coup.
- **Le solde (REQ-9.3)** propose le moins de remboursements possible. « C'est remboursé » le solde, sans créer de dépense ; annulable.
- **Mon année** compte **ta part** pour ces voyages, le total pour les autres.
- La somme des soldes vaut toujours zéro, au centime.

## 5. Voyager à plusieurs

- **Inviter (REQ-9.4) :** par un lien, valable 7 jours, une seule fois, envoyé avec l'outil de partage du téléphone. En refaire un annule le précédent.
- **Rejoindre (REQ-9.5) :** le lien montre qui invite et pour quel voyage. Rien n'est rejoint sans un appui. Sans compte, la connexion par code s'intercale et ramène à l'invitation.
- **Tout est commun (REQ-9.6) :** préparatifs, programme, budget, contacts et numéros. L'écran le dit avant l'envoi du lien.
- **Seule la personne qui a créé le voyage** invite, retire un accès, gère le lien en lecture seule et supprime le voyage. Les autres peuvent **quitter** le voyage.
- **Après un départ (REQ-9.7) :** ses dépenses et ses comptes restent. Le voyage disparaît de son téléphone.
- **À deux en même temps (REQ-9.8) :** les changements se fusionnent, sans fenêtre de choix. Ceux de l'autre arrivent en 20 secondes au plus, voyage ouvert.

## 6. Choix validés

| # | Choix | Autre possibilité |
|---|---|---|
| E1 | Tout est commun, avec des dépenses « perso » visibles de tous | Dépenses perso cachées aux autres |
| E2 | Invitation par lien | Par e-mail |
| E3 | Seule la personne qui a créé le voyage invite et supprime | Tout le monde |
| E4 | Qui part ne garde pas de copie | Garder une copie figée |
| E5 | « Mon année » compte ta part | Compter le total |

## 7. Risques et parades

| Risque | Parade |
|---|---|
| Deux téléphones hors ligne écrasent leurs dépenses | Fusion à trois voies par élément ; copie reçue toujours archivée |
| Un téléphone resté en v3.0 efface les ajouts de l'autre | Il n'annonce pas savoir fusionner : le serveur lui répond « conflit », comme avant |
| Un membre s'approprie le voyage | Propriétaire, membres et partage viennent toujours de la base |
| Un lien d'invitation fuit | Usage unique, 7 jours, empreinte seule en base, jeton hors des journaux (après « # »), essais limités |
| Une personne retirée continue d'écrire | Refus du serveur, voyage retiré de son téléphone |
| Le partage en lecture seule dévoile les comptes entre voyageurs | Payeur et parts retirés de cette vue |

## 8. Hors de ce lot

Notifications, commentaires, droits par section, parts inégales, dépenses cachées.
