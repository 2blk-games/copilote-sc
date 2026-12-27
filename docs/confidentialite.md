# Données et confidentialité

Copilote SC est une app personnelle et locale. Cette page dit ce qu'elle lit, ce qu'elle garde et ce qui sort du PC. L'assistant de premier lancement en reprend l'essentiel.

## Ce que l'app lit sur le PC

- La télémétrie officielle du jeu (service local `127.0.0.1:2942`), si elle est activée dans le jeu.
- Le Game.log du canal choisi et ses anciennes copies (`logbackups`).
- Les fichiers de profil : `actionmaps.xml`, layouts exportés, `attributes.xml` (seulement le mot de passe de télémétrie, les réglages FOIP et suivi de la tête, et le bavardage et le volume de la voix du vaisseau), `user.cfg`.
- La version du jeu installé (`build_manifest.id`) et, après une mise à jour, quatre fichiers de `Data.p4k` : copiés un instant dans le dossier de l'app pour voir s'ils ont changé, puis effacés. Lecture seule, jamais pendant une partie.
- L'image de la webcam, seulement quand tu l'allumes dans l'écran Webcam et tête. Elle reste dans la fenêtre : ni enregistrée, ni envoyée.
- Le micro, seulement si tu allumes les commandes vocales et seulement pendant que tu tiens le bouton ou la touche. Le son est compris sur le PC, puis effacé de la mémoire : jamais enregistré, jamais envoyé.
- Le presse-papiers, seulement quand tu cliques « Coller ma position » ou si tu allumes « La lire toute seule » (Session › Entraide). Seul le texte copié par `/showlocation` est retenu ; tout autre contenu est oublié aussitôt, ni gardé, ni noté, ni envoyé.

## Ce qu'elle garde

- Un journal d'événements SQLite dans le dossier de données choisi dans Paramètres › Réglages (par défaut celui de l'app, dans ton profil Windows), et un export lisible (JSON et Markdown) au même endroit.
- Tes choix d'affichage et de fonctions (`preferences.json`) et tes réglages (`config.json`), dans le dossier de configuration de l'app. Aucun mot de passe n'y est écrit par l'app.
- Le mot de passe de télémétrie et le jeton UEX éventuel dans le coffre de Windows, jamais en clair.
- La copie des fichiers de langue et de `user.cfg` d'avant l'installation d'une traduction, dans le dossier de données de l'app (`%APPDATA%`).
- Tes réglages FOIP et suivi de la tête d'avant le premier changement fait par l'app, au même endroit.
- Si tu relies un téléphone : son nom, la date et l'empreinte de son jeton (`telephone.json`), et les certificats du PC avec leurs clés (`telephone-direct.json` pour la liaison directe), dans le dossier de configuration de l'app. « Retirer » efface le téléphone.
- Les températures la plus basse et la plus haute relevées à pied sur chaque astre, pour prévenir avant d'y retourner, et les modèles 3D de tes quatre dernières tenues. Rien de cela ne quitte le PC.
- Si tu les télécharges : la voix naturelle et le modèle qui comprend tes phrases, dans le dossier de données de l'app. Un bouton les efface.
- Tes posés (vaisseau, lieu, vitesse au contact), dans le même journal, pour la page Avant de partir et la hauteur sous le train.
- Le texte de tes commandes vocales et ce qu'elles ont lancé, dans le journal d'événements du PC, pour comprendre les erreurs. Jamais le son. Les phrases du banc d'essai n'y vont pas.
- La durée de tes cinq dernières sorties menées jusqu'à la baisse de l'oxygène, pour estimer ta réserve d'air. Elle ne quitte pas le PC.
- La dernière minute de télémétrie de ton vaisseau et de ton personnage avant chaque perte ou mort, avec ta note : les 30 dernières et celles que tu épingles. Le reste du temps, deux minutes de relevés vivent en mémoire et s'effacent au fur et à mesure. « Effacer » en retire une ; Paramètres › Fonctions coupe l'enregistrement.
- Tes repères, tes deux dernières positions `/showlocation` et le nom que tu mets dans tes messages d'entraide. « Effacer » retire un repère ; un danger ou un appel s'efface après une heure.
- Les quinze dernières minutes de l'app (écrans ouverts, erreurs, jamais un relevé du jeu), en mémoire seulement. La touche « Noter un souci » en garde cinq moments au plus sur le PC, et une panne laisse un fichier `panne.json`, effacé une fois vue.
- Les réglages d'avant ton dernier import, pour pouvoir y revenir.
- Suppression : effacer le dossier de l'app suffit ; un bouton le fait depuis les Paramètres.

## Ce qui sort du PC

- Des requêtes de données publiques (prix UEX, données de jeu) vers les sources listées dans `donnees/sources.yaml`, chacune désactivable.
- Le téléchargement d'une traduction chez son auteur (site Circuspes ou GitHub), seulement quand tu cliques dans l'écran Traduction.
- Le numéro de la dernière version de Joystick Gremlin et de HidHide, demandé à GitHub une fois par jour au plus, seulement si tu utilises des joysticks. Rien sur toi ni sur ton PC n'est envoyé. Se coupe dans Paramètres › Fonctions.
- Le téléchargement d'un modèle de voix chez GitHub (projet sherpa-onnx), seulement sur ton clic dans Paramètres › Voix.
- La liste des bugs connus du jeu, relue une fois par jour sur la page publique du projet chez GitHub. Rien n'est envoyé ; GitHub voit une lecture de fichier, comme pour tout site. Se coupe dans Paramètres › Fonctions ou › Bugs du jeu.
- Rien de la télémétrie vers Internet : elle reste sur le PC et sur les téléphones que tu relies toi-même, conformément à la licence du SDK CIG. Aucune donnée n'est regroupée avec celle d'autres joueurs.
- Un repère partagé : l'app copie un message, et c'est toi qui le colles où tu veux. Il contient l'endroit et l'heure, ce que tu as écrit, et rien de la télémétrie.
- Un rapport de souci ou un fichier de réglages : l'app l'écrit où tu veux, et c'est toi qui le donnes. Le rapport ne contient aucun relevé du jeu ; ton pseudo, le nom de ta session Windows, les adresses et les clés en sont retirés, et tu le relis avant. Le fichier de réglages ne contient ni clé, ni mot de passe, ni téléphone relié.
- Sur ton clic, la page des signalements de GitHub s'ouvre avec ton récit et la version de l'app. Elle est publique.
- Le panneau sur téléphone est éteint par défaut. Allumé, il n'envoie l'état du jeu, tes minuteurs et tes actions favorites qu'aux téléphones jumelés par QR code, chiffrés, sur le réseau local. Un autre appareil du réseau ne reçoit que la page vide de jumelage.
- Le QR code ouvre une page publique hébergée par GitHub, sans donnée ni mesure d'audience. GitHub voit qu'un téléphone l'a ouverte, comme pour tout site ; l'adresse du PC et le code restent dans le téléphone. Écran Téléphone ouvert, l'app demande à GitHub si cette page est en ligne.
- Sur ton clic, et après la confirmation de Windows, l'app ajoute une règle au pare-feu : elle seule, depuis le réseau local seulement.

## Actions vers le jeu

Désactivées par défaut. Une fois activées, une action n'est envoyée que sur un clic, une touche ou une phrase du joueur (bouton tenu, une action par phrase), sur le PC ou sur un téléphone relié, jamais automatiquement.

## Contact

Aide et questions de confidentialité : les signalements du dépôt, https://github.com/2blk-games/copilote-sc/issues. Ce texte est repris, en court, dans la page montrée avant l'installation (`app/src-tauri/licences/A-LIRE-ET-LICENCE.txt`, ADR 0038).
