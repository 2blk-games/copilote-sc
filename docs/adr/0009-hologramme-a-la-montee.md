# 0009 · Hologramme généré par l'app à la montée à bord

Statut : acceptée (22 décembre 2026, choix de Nate sur une carte de décision). Les options d'export et la préparation du modèle ont changé avec l'[ADR 0029](0029-vaisseaux-en-vraies-couleurs.md).

## Contexte

Les hologrammes des vaisseaux viennent des modèles du jeu, exportés par StarBreaker depuis le `Data.p4k` du joueur. Jusqu'ici, un outil séparé (`atelier/hologrammes/hologrammes.py`) les générait à la main ; l'app ne faisait que lire le dossier. Nate a vu « Pas encore d'hologramme » sur son Drake Clipper et a choisi, parmi « tout générer en lot » et « à la montée à bord », la génération à la montée à bord.

La licence du SDK (section 4) interdit aux outils connectés à la télémétrie d'« access hidden data » et de « change game files ». Les modèles 3D sont visibles en jeu et rien n'est modifié, mais c'est l'app reliée qui lance la lecture des fichiers du jeu : zone grise, signalée à Nate avant son choix.

## Décision

- Quand la télémétrie annonce une classe de vaisseau sans modèle dans `<données>/hologrammes/index.json`, l'app lance StarBreaker en fond (`entity export <classe> --materials none --lod 2 --no-interior --no-lights`), une seule fois par classe et par session, sans fenêtre.
- Lecture seule du `Data.p4k` ; le modèle reste sur le PC du joueur, jamais dans le dépôt ni l'installeur ; rien n'est envoyé.
- Pas en mode démo. Sans StarBreaker ou sans dossier du jeu, rien ne se passe et l'écran le dit.
- L'index porte `en_cours: true` pendant la génération et `echec` si elle rate, pour que l'interface l'affiche.
- Le code vit dans `app/src-tauri/src/hologrammes.rs`, séparé de la télémétrie, pour pouvoir le retirer si CIG dit le contraire.

## Conséquences

- Premier passage dans un vaisseau : une dizaine de secondes avant l'hologramme ; ensuite immédiat.
- Place prise : seulement les vaisseaux pilotés (10 à 40 Mo chacun).
- À revoir si CIG précise la licence.
