# 0033 · Blessures et pannes montrées à leur place, sans rien inventer

Statut : acceptée (27 décembre 2026, demande de Nate)

## Contexte

Nate veut voir les blessures localisées sur le corps et les dégâts localisés sur le vaisseau, et des hologrammes plus précis. Il faut d'abord savoir ce que le jeu dit vraiment. Vérifié pour la 5.0.0 :

- **Corps.** La télémétrie officielle ne donne qu'une santé globale. Mais le jeu affiche une notification par blessure, et ses notifications sont écrites dans le Game.log. Ses textes (`hud_actorStatus_injuryWarning_*`) nomment six parties (tête, torse, bras, jambes), trois gravités et la classe de lit médical requise.
- **Vaisseau.** Aucune source ne dit quel endroit de la coque est touché. La télémétrie donne la coque entière, le bouclier par face, et une alarme par **système** (propulseurs, armes, boucliers, énergie, refroidissement, moteur quantique, radar) : normale, mineure, majeure ou éteinte.
- **Place des systèmes.** Les modèles exportés du jeu nomment chaque emplacement (`hardpoint_thruster_main_left`, `hardpoint_power_plant_01`…), avec ses pièces ou au moins sa position.

## Décision

- **Blessures.** Trois règles Game.log : `blessure` (textes anglais, français officiels et de la traduction Circuspes), `soin_lit` et `mort`. `EtatDirect.blessures` les garde jusqu'au soin, à la mort, ou au clic « Soignée » du joueur, car le jeu n'écrit pas toujours une guérison. La partie touchée s'allume sur le personnage, de l'ambre au rouge.
- **Pannes.** Un système en alarme allume toutes ses vraies pièces. Un composant logé sous la coque se voit au travers, par un halo posé à sa position. L'étiquette nomme le système et dit « Alerte » ou « Alerte grave », jamais « touché ici » : le jeu juge le système entier. Un système coupé par le joueur n'est pas une panne.
- **Coque.** Elle reste un pourcentage et une couleur de liseré. L'app ne dessine pas de dégâts à un endroit que le jeu ne donne pas.
- **Préparation du modèle.** `modele3d` écrit un numéro de système par sommet et la liste des emplacements ; le nombre de dessins ne change pas. L'index passe à `rendu: 3` : chaque vaisseau et tenue est refait une fois, en fond. Sur un personnage, la partie du corps de chaque sommet vient de ses os, sans rien refaire.
- **Précision.** Ombres portées et lumière plus franche. La lumière tourne avec le modèle : l'ombre d'un vaisseau est calculée une fois, pas à chaque image. Le joueur tourne le modèle en glissant, le rapproche à la molette, le remet en place d'un double clic. Un personnage blessé ne se balance plus, pour qu'on lise les étiquettes.

## Conséquences

- Une règle Game.log peut entrer sans ligne réelle si sa fiche dit pourquoi (`a_confirmer`). C'est le cas de `blessure` et `soin_lit` : aucune blessure dans les 13 journaux de Nate du 20 au 24 décembre. À confirmer à la prochaine.
- Une blessure signalée quand l'app ne lisait pas le journal est retrouvée au démarrage, tant que le jeu tourne sur le même Game.log. Une blessure retirée à la main revient alors si l'app redémarre pendant cette partie.
- Un vaisseau dont le modèle ne nomme pas un système ne montre pas son halo : l'alarme reste dans la barre du bas.
