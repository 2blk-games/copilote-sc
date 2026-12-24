# 0029 · Vaisseaux en vraies couleurs, allégés une fois et gardés d'un écran à l'autre

Statut : acceptée (24 décembre 2026, demande de Nate)

## Contexte

Nate signale de gros ralentissements quand il change d'écran et quand un hologramme se charge, avec l'impression que tout est relu à chaque fois. Il veut aussi des modèles photoréalistes, avec les vraies textures et couleurs : vaisseaux, armures, personnage, objets.

Mesuré : chaque ouverture d'un écran créait un moteur de rendu, relisait un fichier de 17 à 50 Mo, le décodait et cherchait ses arêtes sur le fil de l'interface (0,8 s pour le Cutlass, 1,4 s pour l'Hermes, hors dessin), puis dessinait 1 250 à 2 166 pièces deux fois par image, à la fréquence de l'écran. Tout était jeté en partant.

## Décision

- **Garder.** `app/src/lib/hologramme.ts` prête un rendu par usage (vaisseau, pied, objet, roche). En quittant l'écran, il s'arrête mais garde son modèle ; au retour, rien n'est relu. Sa mémoire est rendue après 5 minutes sans usage.
- **Alléger une fois.** `crates/modele3d` prépare le modèle juste après son export : pièces de même matière réunies (2 345 pièces deviennent 184 groupes pour l'Hermes), pièces cachées et marquages sans image retirés. L'écran n'a plus qu'à l'afficher.
- **Vraies couleurs.** Export StarBreaker en `--materials textures --lod 1 --mip 3` : peinture d'origine, marquages, vitrages. Le liseré reste et porte l'état de la coque (ambre, puis rouge).
- **Tenues et personnage.** `armour export` donne la forme et la pose, sans textures ; le même outil en `--kind package` donne les images et les réglages de chaque matière. `modele3d::habiller` réunit les deux : une armure est faite de couches (peinture, tissu, métal) mêlées par une image, que l'app peint une fois pour toutes. Le visage est celui du dernier personnage enregistré dans l'éditeur du jeu (`user/client/0/customcharacters`), sinon celui du jeu.
- **Pièces d'armure dans Plans.** Le jeu donne une caisse pour l'objet posé au sol : l'app montre la pièce portée, sur une combinaison au besoin.
- **Moins dessiner.** 30 images par seconde au plus, une seule passe par pièce, plus de recherche d'arêtes au-delà de 60 000 triangles.
- L'index porte `rendu: 2` pour ces modèles. Un modèle plus ancien reste affiché pendant que l'app le refait, une fois, à la montée à bord ou à l'ouverture de l'objet dans Plans.

Toujours comme dans l'[ADR 0009](0009-hologramme-a-la-montee.md) : lecture seule des fichiers du jeu, modèles gardés sur le PC du joueur, jamais dans le dépôt ni l'installeur.

## Conséquences

- Chaque vaisseau est refait une fois : 10 à 25 s en fond, priorité basse pour ne pas gêner le jeu.
- 20 à 60 Mo par vaisseau sur le disque, environ 70 Mo par tenue (quatre gardées). Pendant l'export d'une tenue, 200 Mo de plus, effacés ensuite.
- Mesuré avec `outils/apercu/fluidite.mjs` sur l'Hermes, dans le conteneur : l'écran Vol figeait l'interface 13 à 15 s à chaque ouverture ; il la fige 1 s la première fois (0,25 s d'un trait au plus) et plus du tout ensuite, avec 15 à 30 fois moins de dessins par seconde.
- La peinture est celle d'origine : la livrée choisie par le joueur n'est pas lue.
- L'usure et les écussons des armures ne sont pas repris. Si le paquet de textures ne sort pas, la tenue garde ses simples teintes.
- La couleur des sommets, qui dose l'usure dans le jeu, et les textures calculées par le jeu (écrans, certaines plaques) sont ignorées.
