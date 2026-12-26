# 0016 · FOIP et suivi de la tête réglés depuis l'app

Statut : acceptée (23 décembre 2026). Nate a demandé de régler la FOIP et le suivi du visage « directement dans l'app compagnon », avec une simple webcam.

## Contexte

- Le jeu garde ces réglages dans `user/client/0/Profiles/default/attributes.xml`, à côté du mot de passe de télémétrie. Il réécrit ce fichier quand il tourne.
- L'architecture repoussait ce chantier tant que le sens des valeurs n'était pas établi. Il l'est maintenant : les 334 réglages, leur variable de console et leur valeur d'origine sont dans `Data/Libs/Config/Profiles/default/attributes.xml` des fichiers du jeu 5.0 ; les choix chiffrés (source 0 aucune, 1 TrackIR, 2 Faceware, 3 Tobii, 5 casque VR ; rotation 0, 90, 180, 270°) sont dans l'aide des variables de la console, relevée par un projet public et recoupée avec d'autres outils.
- La webcam choisie est enregistrée sous un code propre au jeu, qu'on ne sait pas fabriquer.
- La licence du SDK (section 4) interdit aux outils connectés de « change game files ».

## Décision

- L'app change des **réglages du joueur**, ceux que le menu Options écrit lui-même, et aucun fichier livré par le jeu. C'est notre lecture de la licence, comme pour l'ADR 0007, pas une réponse de CIG.
- **Écriture sur un clic du joueur, jeu fermé**, et seulement pour les réglages listés dans `donnees/patchs/<version>/suivi_visage.json`, dans leurs bornes. Le reste du fichier est gardé à l'octet près.
- Le mot de passe de télémétrie n'est ni renvoyé à l'interface ni copié : la sauvegarde ne garde que nos réglages (`suivi-visage-avant-<canal>.json`, dossier de l'app). Un bouton les remet.
- L'image de la webcam s'affiche dans l'app pour vérifier cadrage, rotation et lumière. Elle reste dans la fenêtre et la webcam s'éteint en quittant l'écran.
- Le choix de la webcam reste dans le jeu ; l'app montre la dernière ouverte, lue dans Game.log (règle `camera_foip`).
- Pendant la partie, recalibrer, recentrer ou allumer le suivi passe par les touches du joueur, ou par `TriggerGameAction` si le jeu propose l'action, avec le cadenas de l'ADR 0006.
- `verifierVisage()` (`app/src/lib/visage.ts`) résume le tout en une étape (bon, à régler, erreur, correction sur un clic) pour le lancement de session centralisé demandé par Nate le même jour.

## Révision du 26 décembre 2026

Nate a coupé la FOIP (« ça donne un peu le vomi ») et l'app la rallumait à chaque « Préparer et lancer », parce qu'elle tenait une FOIP coupée pour un défaut.

- **Coupé est un choix, pas un défaut.** Le diagnostic ne regarde que ce que le joueur a allumé ; `conseil_webcam` ne contient plus ni la FOIP ni le suivi, et aucune correction ne les allume (vérifié par un test).
- L'étape webcam du Lancement n'a plus de `preparer` : la séquence ne touche à aucun réglage de webcam.
- Deux interrupteurs séparés, FOIP et suivi de la tête, dans l'écran « Webcam et tête » et sur la fiche de l'étape. Un clic écrit tout de suite, jeu fermé.
- Les touches de la partie sont montrées à leur place sur les sticks ; « Mettre sur un stick » passe par le profil neuf de l'ADR 0012. Le jeu n'ouvre pas `foip_recalibrate` aux applications : recalibrer demande une touche.

## Conséquences

- À revérifier à chaque patch : la liste des réglages et le sens des choix.
- Pas encore essayé en jeu : que le jeu relise bien les valeurs écrites, le sens de la rotation 90° ou 270°, et ce que fait la FOIP dans son état d'origine (-1).

## Écarté

- Passer par `user.cfg` : le joueur ne pourrait plus changer ces réglages dans le menu du jeu.
- Suivre le visage dans l'app et l'envoyer au jeu comme un TrackIR : un logiciel de plus à maintenir, alors que le jeu sait déjà le faire avec une webcam.
