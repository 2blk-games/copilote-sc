# 0002 · Un journal d'événements SQLite unique

Statut : proposée (21 décembre 2026)

## Contexte

Les trackers voulus (transactions, missions, sessions, minage, profits) croisent les mêmes faits venant de sources différentes : télémétrie, Game.log, saisies. La v1 gardait des listes séparées dans un fichier JSON.

## Décision

Chaque connecteur transforme ce qu'il lit en événements datés et typés (`achat`, `vente`, `saut_quantum`, `mission_acceptee`, `mission_terminee`, `solde`, `mort`…), ajoutés à une table unique d'une base SQLite locale, sans jamais les modifier. Chaque tracker est une vue calculée sur ce journal. Un module lit le journal et les données du patch, jamais un autre module.

Quand télémétrie et Game.log décrivent le même fait, la télémétrie fait foi ; le Game.log sert de secours.

## Conséquences

- Un nouveau tracker se construit sans toucher aux connecteurs, et peut être recalculé sur tout l'historique.
- Import des anciens journaux (`logbackups`) = rejouer leurs lignes dans le journal.
- Une règle qui apprend à lire de nouvelles lignes augmente `gamelog::VERSION_REGLES` : au démarrage, l'app relit alors les parties jouées depuis le début du journal. Un événement déjà connu est complété sur place, jamais doublé (24 décembre 2026).
- L'export pour Claude (JSON et Markdown) est une vue de plus.
- Le format des événements est un contrat : il est versionné et documenté dans `packages/domaine`.
