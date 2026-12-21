# 0003 · Données de jeu en paquets versionnés par patch

Statut : proposée (21 décembre 2026)

## Contexte

Le jeu change environ tous les trois mois : vaisseaux, armes, boucliers, lieux, mécaniques. Les sources communautaires suivent avec un retard variable (le 21 décembre 2026, l'API Star Citizen Wiki était encore en 4.10.3, trois jours après la sortie de la 5.0) et certaines ferment (Regolith en juin 2026).

## Décision

- Les valeurs fixes d'un patch vivent dans `donnees/patchs/<version>/`, un paquet figé une fois publié. Chaque enregistrement porte `source`, `lu_le`, `version_jeu`, `confiance`.
- Un adaptateur par source, qui valide le schéma (`donnees/schemas/`). Quand deux sources se contredisent, le paquet garde les deux.
- Un workflow GitHub Actions rafraîchit les sources chaque semaine et ouvre une PR avec le paquet et un rapport de diff lisible.
- Les valeurs vivantes (prix, stocks UEX) ne vont pas dans les paquets : cache local de l'app, âge affiché.
- Les guides rédigés vivent dans `connaissance/` avec `verifie_pour`, `verifie_le` et leurs dépendances (voir ADR 0005).

## Conséquences

- L'app sait pour quelle version chaque chiffre est valable, et le signale quand le jeu change.
- Une source qui ferme ne casse rien : son adaptateur tombe, la dernière valeur reste affichée avec sa date.
- Question ouverte : extraction locale de `Data.p4k` pour combler le retard des sources (voir `docs/architecture.md`, Questions ouvertes).
