# 0012 · L'app écrit des profils de commandes, jamais les commandes en place

Statut : acceptée (22 décembre 2026). Nate a demandé le 22 décembre un écran qui montre ses deux joysticks avec l'action de chaque bouton, puis « un moyen de changer les bindings ou d'en ajouter », et de quoi corriger ceux qui ne marchent pas. Jusque-là l'écran Commandes était en lecture seule.

## Contexte

Les commandes d'un joueur en HOSAS tiennent dans deux fichiers qui ne se connaissent pas :

- le profil **Joystick Gremlin**, qui dit ce que chaque bouton physique envoie (tel bouton vJoy, dans telle couche, en appui court ou long) ;
- **`actionmaps.xml`**, où le jeu note quelle action part de quelle entrée vJoy.

Pour répondre à « que fait ce bouton ? », il faut croiser les deux. Le schéma interactif du preset que Nate utilise affiche tout à la fois (toutes les situations, toutes les couches) et il le trouve illisible.

Pour modifier, trois chemins existent : écrire `actionmaps.xml` (le jeu le réécrit à sa fermeture et pendant la partie, et il faudrait que le jeu soit fermé), piloter le menu du jeu (aucun moyen propre), ou fabriquer un **profil exporté** (`user/client/0/controls/mappings/layout_*.xml`), le format que le jeu produit lui-même avec « exporter » et recharge avec « Profils de contrôle ».

## Décision

- **Lecture croisée dans `packages/commandes`** (TypeScript pur, testé sans l'app) : lecture du profil Joystick Gremlin, des fichiers de commandes du jeu, description du SOL-R 2 (numéro DirectInput de chaque commande physique), croisement, recherche, contrôles. Le côté Rust ne fait que passer les fichiers.
- **Une situation et une couche à la fois** : les cartes d'actions du jeu sont rangées en huit situations (`contextes.ts`), les modes de Joystick Gremlin sont les couches. L'écran n'affiche que le croisement choisi ; le détail d'un bouton montre toutes ses couches.
- **L'app n'écrit que des profils neufs.** Les modifications s'accumulent à l'écran, puis l'app écrit `layout_<nom>.xml` dans `controls/mappings`. Elle refuse d'écraser un fichier existant, copie d'abord `actionmaps.xml` dans `controls/sauvegardes-copilote/`, et ne touche jamais à `actionmaps.xml`, à un profil existant ni au profil Joystick Gremlin. C'est le joueur qui charge le profil en jeu.
- **Une action, un bouton de joystick** : le jeu garde une entrée par action et par genre de périphérique. Poser une action sur un bouton la retire donc de son ancien bouton ; plusieurs actions peuvent partager un bouton.
- **Les couches ne se modifient pas ici.** Le renvoi bouton physique vers bouton vJoy reste l'affaire de Joystick Gremlin ; l'app choisit seulement l'entrée vJoy que le bouton envoie déjà dans la couche affichée.
- **Contrôles** : action réglée mais absente du patch, entrée qu'aucun bouton n'envoie, actions de la même carte sur le même bouton et la même façon d'appuyer, écart au profil de référence (ce que le jeu n'a pas gardé d'un profil chargé, inversions d'axes comprises).

## Pourquoi c'est compatible avec nos règles

- Le profil est un fichier de réglages du joueur, dans son dossier `user`, au format que le jeu exporte et importe lui-même. Ce n'est ni un fichier du jeu (`Data.p4k`) ni une action envoyée au jeu : rien ne part par la télémétrie, et rien ne change en jeu sans que le joueur charge le profil.
- Aucune automatisation : l'app n'appuie sur rien et ne charge rien.

## Limites connues

- L'en-tête d'un profil (`CustomisationUIHeader`) est repris d'un export existant du joueur quand il y en a un. Un profil écrit par l'app n'a pas encore été chargé en jeu : à confirmer au premier essai.
- Le jeu n'écrit pas dans `actionmaps.xml` ce qui est égal à son réglage d'origine (constaté le 23/12/2026 en 5.0 : souris des véhicules au sol, inversion `mgv_move`). Une ligne absente veut donc dire « réglage d'origine », et les contrôles comparent à ce réglage (`joystick`, `souris`, `clavier` et `inversions_origine` de `commandes.json`).
- Le jeu efface toute la carte `vehicle_mfd` (écrans multifonctions) quand on charge un profil. L'app le signale à part (`cartes_effacees`) et ne propose pas de nouveau profil, qui serait effacé de même.
- La place des commandes sur le schéma du SOL-R 2 est approximative ; les numéros de boutons viennent du profil Joystick Gremlin du joueur. « Bouton 29 » est supposé être l'appui sur le mini-stick (ADR 0015), sans vérification sur le manche.
- Seul le SOL-R 2 est décrit. Un autre matériel demandera sa propre description.
- La façon d'appuyer proposée à l'ajout se limite à « par défaut » ou « double appui ».
