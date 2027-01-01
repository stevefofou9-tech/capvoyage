# ADR-014 : Voyage à plusieurs, membres et fusion

**Statut :** Accepté (01/01/2027) · **Révise :** ADR-002 (propriété), ADR-003 (synchronisation)

## Contexte
Un voyage appartient à un compte et s'enregistre en entier. Deux copies divergentes demandent de choisir (ADR-003). Pour deux personnes qui notent des dépenses le même jour, ce choix reviendrait sans cesse et ferait perdre des données.

## Décision
- **Membres dans leur table** (`trip_members`), jamais dans le contenu du voyage. `me`, `members` et `invited` sont ajoutés à la lecture et retirés à l'écriture. Le propriétaire reste `trips.user_id`.
- **Voyageurs dans le voyage** (`trip.travelers[]`), avec un identifiant stable. Celui qui a créé le voyage est toujours `owner` : deux appareils qui activent la fonction hors ligne ne créent pas deux personnes.
- **Fusion à trois voies** (`TripMerge`, module pur partagé) quand le voyage a des membres et que la version de base n'est plus la bonne. La base commune est relue dans `trip_history`.
  - Les listes se fusionnent par identifiant, les objets champ par champ.
  - Modifié d'un côté, supprimé de l'autre : la modification gagne.
  - Même champ modifié des deux côtés : la dernière copie reçue gagne, l'autre reste dans l'historique.
  - Les dates du séjour et la suite des jours forment un bloc. Les activités se fusionnent à part : une activité déplacée n'est jamais en double.
- **Le client annonce `merge: true`.** Sans cela, le serveur garde la réponse 409.
- **Après une fusion, le client rebase** ce qui a été modifié pendant l'envoi. Sans cela, l'envoi suivant effacerait les ajouts de l'autre.
- **Voyage sans membre : rien ne change**, y compris la fenêtre de conflit.
- **Nouvelles de l'autre** par interrogation toutes les 20 s, voyage partagé ouvert et visible seulement.

## Alternatives écartées
- **CRDT ou journal d'opérations** : sûr, mais il faudrait réécrire tout le modèle.
- **WebSocket** : plus réactif, mais une connexion permanente pour un besoin rare.

## Conséquences
- ➕ Deux personnes hors ligne ne se perdent rien.
- ➖ La base de fusion vient des 200 dernières versions. Au-delà, réponse 409 et choix explicite.
