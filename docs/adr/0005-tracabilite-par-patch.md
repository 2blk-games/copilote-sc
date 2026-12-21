# 0005 · Traçabilité par patch, statut calculé par dépendances

Statut : proposée (21 décembre 2026)

## Contexte

Nate veut savoir, après chaque patch, quelles fonctionnalités, données et informations ont été revérifiées pour la nouvelle version, et que les mainteneurs (lui, Claude) le voient vite. Marquer tout « périmé » à chaque patch noierait les vrais changements ; ne rien marquer laisserait passer des fonctionnalités cassées.

## Décision

- Chaque fonctionnalité, règle Game.log, donnée et guide porte des métadonnées de version : `cree_pour`, `verifie_pour`, `verifie_le`, et ses dépendances au jeu (`depend_de`). Détail dans `docs/tracabilite.md`.
- Chaque version du jeu a un fichier d'empreintes (`donnees/patchs/<version>/empreintes.json`) : un hash par champ de télémétrie, règle Game.log, type de donnée et source.
- Le statut (à jour, à revérifier ciblé ou général, probablement bon, cassé, obsolète) est calculé par un script en comparant les empreintes, jamais saisi à la main.
- À chaque patch : issue de vérification avec une case par objet touché, label `patch:<version>`, étiquette Git `jeu-<version>` quand tout est revérifié.

## Conséquences

- Un patch mineur ne fait revérifier que ce qui dépend de ce qui a changé ; un patch majeur fait tout revérifier, en commençant par le ciblé.
- Chaque module doit tenir sa fiche à jour : contrôlé par la CI.
- Le même statut alimente une page « État par patch » dans l'app.
