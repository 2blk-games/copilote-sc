# 0007 · Traduction du jeu installée depuis l'app

Statut : proposée (21 décembre 2026, à la demande de Nate : activer et désactiver les traductions de la communauté)

## Contexte

Le jeu lit `data/Localization/<langue>/global.ini` posé à côté de ses archives quand `user.cfg` contient `g_language`. CIG a annoncé ce mécanisme pour les traductions de joueurs ([annonce du 11 octobre 2023](https://robertsspaceindustries.com/spectrum/community/SC/forum/1/thread/star-citizen-community-localization-update)). La FAQ fandom les permet si elles sont présentées comme non officielles et s'il n'existe pas déjà de traduction officielle dans la langue.

La licence du SDK (section 4) interdit aux outils connectés à la télémétrie de « change game files ». Elle ne dit rien des fichiers de langue.

## Décision

- On ajoute un fichier et des lignes dans `user.cfg`. On ne modifie aucun fichier livré par le jeu.
- Notre lecture : un fichier de langue ajouté par le mécanisme prévu n'est pas une modification des fichiers du jeu. C'est une interprétation, pas une réponse de CIG.
- Le code vit dans une crate à part (`crates/traduction`), sans lien avec la télémétrie, pour pouvoir le sortir de l'app si CIG dit le contraire.
- Écriture seulement sur un clic du joueur, jeu fermé.
- Le fichier est téléchargé chez l'auteur, vérifié, installé sans modification et jamais redistribué (SCEFRA est en CC BY-NC-ND). Les traductions ne sont pas fusionnées entre elles.
- Le fichier et les réglages d'avant sont gardés dans le dossier de l'app et remis à la désinstallation.
- Le catalogue porte des mesures de qualité refaites à chaque patch avec `outils/traductions/mesurer.py`.

## Conséquences

- Pas de mise à jour automatique : l'app signale que le jeu a changé de version, le joueur clique.
- Le jeu 5.0 contient une traduction française officielle partielle (25 391 lignes sur 94 907). Si CIG la termine, la permission de la FAQ tombe et ce module n'a plus lieu d'être.
