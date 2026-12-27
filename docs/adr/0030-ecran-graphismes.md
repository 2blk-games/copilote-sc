# 0030 · Écran Graphismes : conseiller, appliquer, mesurer

Statut : acceptée (26 décembre 2026, choix de Nate : « Complet, avec ReShade guidé »)

## Contexte

Nate veut que le Copilote soit aussi « un copilote de gestion graphique » : reconnaître le PC, proposer les meilleurs réglages, aider à installer ReShade, et refaire les mesures à chaque mise à jour du jeu.

Constaté sur son PC (RTX 5070, i9-9900K, 1440p à 144 Hz) : le bilan du 24 décembre donne 63 images par seconde alors que le processeur met 10,1 ms par image et la carte graphique 7,4 ms. Les durées tombent sur des multiples du rafraîchissement de l'écran, avec presque rien entre deux : VSync retient la cadence. Déduit des chiffres, à confirmer par un essai.

## Décision

- **Lire, sans rien installer.** Carte, mémoire vidéo, pilote, écran et taille de rendu viennent du Game.log, comme le bilan que le jeu écrit en quittant l'univers. L'app en tire ce qui limite : mémoire vidéo, VSync, processeur ou carte graphique.
- **Conseiller sans prétendre.** Trois points de départ (Fluide, Équilibré, Beau), bornés par la mémoire vidéo. Ce sont des avis du Copilote, de confiance basse, et l'écran le dit. VSync et les affaires de goût ne sont jamais changés par un profil.
- **Appliquer sur un clic.** Comme pour la webcam (ADR 0016) : jeu fermé, liste fermée de réglages, reste du fichier gardé à l'octet près, retour aux réglages d'avant. `attributes.xml` contient le mot de passe de télémétrie : il ne sort jamais du fichier.
- **Ne pas écrire ce qu'on ne comprend pas.** Le sens des valeurs de `Upscaling`, `UpscalingTechnique`, `UpscalingModel` et `WindowMode` n'est pas établi. L'app explique où les régler dans le jeu.
- **Mesurer par la voie officielle.** `GameFrame.debug`, une fois par seconde, si le joueur a allumé l'option du jeu. Une moyenne par minute va dans une table à part, avec la version du jeu, le lieu et une empreinte des réglages. Un essai dure deux minutes, au même endroit, avant et après un changement ; sous 3 % d'écart, ou sous la variation normale du jeu, l'app dit « pas de différence nette ».
- **ReShade en dernier, facultatif.** L'app montre les étapes et les risques, reconnaît une installation, et prépare un préréglage dans son propre dossier. Elle ne télécharge, n'installe et ne supprime rien : ses fichiers ne sont pas à redistribuer (étude du 26 décembre), et le SDK interdit à une app de modifier le client.

Écartés : surcouche de mesure injectée dans le jeu, réglages changés pendant la partie, génération d'images par un outil tiers, mise en commun des mesures entre joueurs (interdite par le SDK, section 5).

## Complément du 27 décembre 2026 (demande de Nate : tout paramétrable, rien d'obligatoire, rien de réécrit, choix gardés)

- **Les aides suivent la carte, pas seulement sa marque.** Chaque aide de `graphismes.json` porte des motifs (`cartes`) : DLSS pour les RTX, Smooth Motion pour les RTX 40 et 50, Fluid Motion Frames selon la génération Radeon, CIG-TSR pour les autres, Intel compris. Un portable qui joue sur sa petite puce est signalé.
- **Deux conseils de cadence.** Le joueur dit si son écran suit la cadence du jeu (G-SYNC, FreeSync). Sinon, VSync reste et la limite devient un diviseur exact de la fréquence de l'écran.
- **Choix gardés, jamais imposés.** Le type d'écran, les conseils masqués et les réglages enregistrés depuis l'app restent sur le PC. Si le jeu ou une mise à jour les change, l'app le dit et propose de les reprendre ; elle ne réécrit rien d'elle-même.
- **ReShade vérifié pas à pas.** L'app lit `ReShade.ini`, `ReShade.log` et le dossier des effets pour dire où en est l'installation. Elle cite la version essayée par des joueurs et celle du site, sans présenter la seconde comme sûre.

## Conséquences

- À chaque mise à jour du jeu, `atelier/graphismes/comparer_sys_spec.py` dit quels niveaux ont changé dans les fichiers du jeu. Le contrôle après une mise à jour (ADR 0025) demande de rejouer dix minutes pour refaire les mesures.
- Les profils devront être corrigés avec les essais de Nate.
- Une moyenne par minute pèse environ 300 octets : quelques mégaoctets par an.
- À vérifier en jeu : le menu Graphismes montre les niveaux écrits, couper VSync lève les paliers, les mesures arrivent d'une vraie partie, le préréglage ReShade se charge.
