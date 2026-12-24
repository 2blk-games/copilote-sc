# 0025 · Contrôle de l'app après chaque mise à jour du jeu

Statut : acceptée (24 décembre 2026, demande de Nate du même jour)

## Contexte

Star Citizen a reçu un correctif le 24 décembre 2026. Le Copilote ne l'a pas vu : il ne connaissait que le patch (`5.0.0`, lu dans `Branch`), le même avant et après, alors que la version exacte est passée de 5.0.205.33738 à 5.0.205.51942. Nate demande que l'app repère chaque mise à jour et vérifie que ses composants principaux sont encore en vie.

Une partie se vérifie dans les fichiers, dès l'installation finie. Le reste (télémétrie, lignes du Game.log, liste des actions) n'existe que quand le jeu tourne.

## Décision

- La version comparée est le numéro complet : `Version` de `build_manifest.id` pour le jeu installé, `FileVersion` du Game.log pour les parties jouées. Une mise à jour, c'est une version installée différente de la dernière jouée.
- Le lanceur écrit le manifeste au début de l'installation, puis `Data.p4k` sur place jusqu'à la fin. L'app attend trois minutes sans écriture de `Data.p4k` avant de contrôler, sauf si le jeu a déjà démarré dans cette version.
- **Sans lancer le jeu** : télémétrie et actions toujours autorisées, commandes, traduction, réglages de la webcam, fiches du jeu. Pour les fiches, si StarBreaker est là, l'app sort du `Data.p4k` les quatre fichiers dont elles viennent, compare leur empreinte SHA-256 à celles de `constructions.json`, puis les efface. Lecture seule, comme l'ADR 0009, jamais pendant une partie.
- **En jouant**, sans rien demander au joueur : le moteur note ce que la télémétrie a donné au moins une fois dans cette version, et le journal dit quelles lignes ont été reconnues.
- Quatre réponses : vérifié, se vérifie en jouant, à voir, ne répond plus. « Ne répond plus » demande une preuve : une autre source a vu la chose se produire, ou trois minutes de jeu sans la donnée. Une chose pas encore rencontrée n'est jamais déclarée cassée.
- Une bulle prévient à la fin de l'installation, puis seulement si quelque chose ne répond plus ou quand tout est vérifié. Le détail est dans Paramètres › Après une mise à jour.
- Le contrôle ne fait que lire. Il n'envoie aucune action au jeu, même pour un essai : la licence du SDK l'interdit sans geste du joueur.

## Conséquences

- Un bouton d'action est contrôlé par la liste que le jeu annonce, pas par son effet.
- Les prix (UEX) ne dépendent pas de la version du jeu : ils ne sont pas contrôlés ici.
- La carte vient aussi des fichiers `.socpak`, qui ne sont pas comparés par l'app.
- Quand les fiches changent, l'app le dit mais ne les refait pas : relancer les extracteurs d'`atelier/`, puis mettre `constructions.json` à jour (`docs/routine-patch.md`).
