# 0035 · Le personnage du joueur dans l'hologramme

Statut : acceptée (27 décembre 2026, demande de Nate)

## Contexte

Nate veut voir le personnage qu'il a créé, avec l'armure qu'il porte. L'éditeur du jeu enregistre un personnage dans `user\client\<n>\customcharacters\<nom>.chf`. Relevé sur son fichier : la forme du visage (mélange de têtes), les cheveux, la barbe et les sourcils, le teint, la couleur des yeux, la mélanine et la teinture des cheveux, le maquillage, les tatouages, les taches.

Depuis l'ADR 0029, l'app donnait déjà ce fichier à StarBreaker : la forme, la coiffure et la barbe étaient justes. Mais la peau était la photo d'origine, les yeux toujours bruns, les cheveux d'un blond approché, et rien n'était refait si le personnage changeait.

## Décision

- **Mêmes couleurs que le jeu.** Le jeu calcule la peau, les yeux et les cheveux en direct à partir de réglages. `crates/modele3d/src/personnage.rs` refait ce calcul une fois, à partir du paquet de StarBreaker. Les formules viennent de son code (licence MIT, texte joint à la crate).
- **Le crâne et la joue rasés prennent la couleur des cheveux et de la barbe.** Leur image est grise ; sans cela, un personnage aux cheveux courts aurait le crâne blanc. C'est notre choix, pas une formule du jeu. Une teinte posée par le joueur passe avant.
- **Le bon personnage.** Par défaut, le dernier enregistré, tous comptes confondus. L'index note `personnage` (`<fichier>@<date>`) : réenregistrer le personnage dans le jeu suffit à refaire le modèle, dans les 30 s.
- **Rien d'imposé.** Paramètres › Ton personnage : un autre fichier, ou le personnage du jeu. « Montrer le visage » ôte le casque de l'hologramme, pas du reste. Les deux choix sont gardés dans `config.json` et comptent tout de suite.
- **Tenue inconnue** : le personnage en combinaison, au lieu d'une armure d'exemple. Personne n'est montré nu.
- Les tenues ont leur propre version de rendu (`RENDU_TENUE`, 4) : les vaisseaux ne sont pas refaits.

Le fichier du personnage est lu, jamais modifié, et ne quitte pas le PC. Modèles et images restent hors du dépôt et de l'installeur (ADR 0009).

## Conséquences

- Le personnage montré est le dernier **enregistré** : si le joueur en change en jeu sans l'enregistrer dans l'éditeur, l'app ne le sait pas.
- Chaque tenue déjà connue est refaite une fois. Six tenues gardées au lieu de quatre (avec et sans casque), environ 70 Mo chacune.
- Une image par matière : une teinture qui ne couvre que les pointes est posée en moyenne sur toute la mèche. Brillance et paillettes du maquillage ne sont pas reprises.
- La pose est celle d'un homme. Si elle ne va pas à un personnage féminin, il s'affiche bras écartés : à voir avec un vrai fichier.
