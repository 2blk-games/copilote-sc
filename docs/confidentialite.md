# Données et confidentialité

Copilote SC est une app personnelle et locale. Cette page dit ce qu'elle lit, ce qu'elle garde et ce qui sort du PC. L'assistant de premier lancement en reprend l'essentiel.

## Ce que l'app lit sur le PC

- La télémétrie officielle du jeu (service local `127.0.0.1:2942`), si elle est activée dans le jeu.
- Le Game.log du canal choisi et ses anciennes copies (`logbackups`).
- Les fichiers de profil : `actionmaps.xml`, layouts exportés, `attributes.xml` (seulement le mot de passe de télémétrie et les réglages FOIP et suivi de la tête), `user.cfg`.
- L'image de la webcam, seulement quand tu l'allumes dans l'écran Webcam et tête. Elle reste dans la fenêtre : ni enregistrée, ni envoyée.

## Ce qu'elle garde

- Un journal d'événements SQLite dans le dossier de l'app (par défaut `D:\Jeux\Copilote SC\`), et un export lisible (JSON et Markdown) au même endroit.
- Le mot de passe de télémétrie et le jeton UEX éventuel dans le coffre de Windows, jamais en clair.
- La copie des fichiers de langue et de `user.cfg` d'avant l'installation d'une traduction, dans le dossier de données de l'app (`%APPDATA%`).
- Tes réglages FOIP et suivi de la tête d'avant le premier changement fait par l'app, au même endroit.
- Suppression : effacer le dossier de l'app suffit ; un bouton le fait depuis les Paramètres.

## Ce qui sort du PC

- Des requêtes de données publiques (prix UEX, données de jeu) vers les sources listées dans `donnees/sources.yaml`, chacune désactivable.
- Le téléchargement d'une traduction chez son auteur (site Circuspes ou GitHub), seulement quand tu cliques dans l'écran Traduction.
- Rien de la télémétrie : elle reste sur le PC, conformément à la licence du SDK CIG. Aucune donnée n'est regroupée avec celle d'autres joueurs.
- La vue tablette par le réseau local est désactivée par défaut ; l'activer expose le tableau de bord aux appareils du réseau.

## Actions vers le jeu

Désactivées par défaut. Une fois activées, une action n'est envoyée que sur un clic ou une touche du joueur, jamais automatiquement.
