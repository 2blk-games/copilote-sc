# Données et sources

Le registre machine est [`donnees/sources.yaml`](../donnees/sources.yaml). Cette page explique les trois couches et les règles.

## Trois couches

1. **Le PC du joueur** : télémétrie officielle, Game.log, fichiers de profil. Source la plus sûre pour ce qui concerne le joueur (solde, lieu, transactions, missions).
2. **Extraits communautaires des fichiers du jeu** : API Star Citizen Wiki et équivalents, pour les valeurs fixes d'un patch (vaisseaux, armes, lieux). Retard possible après un patch.
3. **Relevés de joueurs** : UEX pour les prix, stocks et routes. Valeurs vivantes, à dater.

## Règles

- Chaque valeur porte `source`, `lu_le`, `version_jeu`, `confiance`.
- Une source est vérifiée (existence, API, licence, version couverte) et datée avant d'entrer dans le registre ; la vérification est refaite à chaque patch.
- Les sources sans API (sites de missions, de crafting, calculateurs) servent de référence pour rédiger `connaissance/`, jamais de scraping.
- Crédit visible dans l'app pour chaque source qui le demande.
