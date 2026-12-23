# 0018 · L'app demande ce que le joueur utilise, et n'affiche que cela

Statut : acceptée (23 décembre 2026). Demande de Nate : l'application doit marcher pour les gens qui n'utilisent pas de joystick ; à la première initialisation, un grand choix dit s'il faut afficher ce qui touche aux joysticks (commandes, HidHide, Joystick Gremlin) et à la FOIP.

## Décision

- **Deux questions au premier démarrage**, avant tout le reste : joysticks, webcam. Elles sont aussi posées une fois à ceux qui mettent l'app à jour. Les cases sont cochées d'avance d'après ce qui est installé (sticks Thrustmaster, vJoy, Joystick Gremlin, webcam choisie dans le jeu) ; une simple manette ou la webcam d'un portable ne coche rien.
- **Ce qui n'est pas coché disparaît** au lieu d'être grisé : l'écran Commandes et cinq étapes du lancement sans joystick ; la vue « Webcam et tête » et son étape sans webcam. La recherche rapide ne renvoie plus vers un écran absent.
- **Le panneau « Commandes » du tableau de bord reste** pour tous : ce sont les boutons du vaisseau envoyés au jeu, pas les joysticks.
- **Le choix se change dans Paramètres** et s'applique tout de suite. Il est gardé avec les préférences d'affichage (`reglages.outils`), pas dans `config.json` : il ne change que ce qui est montré.
- **Un écran ou une étape dit de quel outil il dépend** (`app/src/lib/outils.ts`, champ `outil` d'une `Etape`). Rien d'autre à filtrer à la main.
- **Nouvelle étape « Lien avec le jeu »** pour tout le monde : dossier du jeu et télémétrie. Sans elle, le lancement d'un joueur au clavier n'aurait que le lanceur à vérifier.

## Limites

- Décocher les joysticks n'arrête ni HidHide ni Joystick Gremlin : un stick caché le reste.
- L'écran Commandes ne dessine que les SOL-R 2 : un joueur avec un autre joystick a les étapes du lancement, mais pas le bon dessin.
