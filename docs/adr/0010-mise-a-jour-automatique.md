# 0010 · Mise à jour automatique depuis les versions GitHub

Statut : acceptée, complétée par l'ADR 0037 pour les versions de test (22 décembre 2026, demande de Nate ; il a choisi de rendre le dépôt public plutôt qu'un dépôt de versions à part)

## Contexte

Nate et quelques amis installent l'app. Retélécharger un installeur à chaque changement est pénible ; Nate veut que l'app propose elle-même la nouvelle version, sans suivi de version lourd. Le dépôt était privé : une app installée ne peut pas lire les versions d'un dépôt privé sans jeton, et un jeton dans l'app serait un secret dans chaque installation.

## Décision

- Greffon officiel `tauri-plugin-updater` (et `tauri-plugin-process` pour relancer). Au lancement, 4 s après le démarrage, la fenêtre principale lit `latest.json` à l'adresse de la dernière version GitHub du dépôt (`releases/latest/download/latest.json`). Si une version plus récente existe, une bulle en bas à droite propose « Mettre à jour » ou « Plus tard ». Rien ne s'installe sans ce clic ; l'installeur NSIS tourne en mode `passive` puis l'app se relance.
- Les mises à jour sont signées (minisign). La clé publique est dans `tauri.conf.json` ; la clé privée est dans le secret `TAURI_SIGNING_PRIVATE_KEY` du dépôt et en copie sur le PC de Nate hors du dépôt. Une mise à jour non signée par cette clé est refusée par l'app. Perdre la clé = plus de mise à jour possible pour les installations existantes (il faudrait réinstaller à la main).
- Publier une version : un commit qui contient `[version]` dans son message fait construire l'installeur signé et publie la version GitHub `v<version>` (non préversion) avec l'installeur, sa signature et `latest.json` (notes = section du CHANGELOG). `[installeur]` reste pour les préversions de test, que l'app ne propose pas.
- Sans le secret, la CI construit l'installeur comme avant, sans fichiers de mise à jour.
- Le dépôt devient public pour que l'adresse soit lisible sans jeton. Avant : historique vérifié (pas de mot de passe de télémétrie, pas de jeton, pas de pseudo, pas de modèle 3D ni de fichier du jeu ; les paquets `donnees/` ne contiennent que des valeurs relevées, avec leur source).

## Conséquences

- L'adresse des versions est écrite dans l'app : si le dépôt change d'endroit (organisation GitHub), mettre `plugins.updater.endpoints` à jour et publier une version depuis l'ancienne adresse tant que GitHub redirige.
- Le dépôt a été transféré à l'organisation `2blk-games` le 22 décembre 2026, avant la première version publiée : l'app lit `https://github.com/2blk-games/copilote-sc/releases/latest/download/latest.json` et aucune installation ne dépend de l'ancienne adresse.
- Le numéro de version doit monter (`tauri.conf.json`, `Cargo.toml`, `package.json`) à chaque `[version]`, sinon l'app ne voit rien de nouveau.
- Aucune donnée n'est envoyée : l'app télécharge seulement un fichier public de GitHub.
