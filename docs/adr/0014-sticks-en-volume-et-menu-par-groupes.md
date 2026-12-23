# 0014 · Sticks en volume, hologramme d'objet sur un clic, menu par groupes

Statut : acceptée (23 décembre 2026). Nate a essayé la 0.9.1 le 23 décembre et a demandé : des joysticks lisibles (« un modèle 3D dynamique », ou à défaut une image à calques), un hologramme de l'objet dans la fiche d'un plan, des livraisons par trajet (« Je pars de », « Je vais à »), une interface plus aérée et un menu cohérent (« un onglet minage dans Trading alors qu'on a un écran Minage »). Il a laissé les choix à Claude.

## Contexte

- Le schéma plat des deux SOL-R 2 (ADR 0012) ne se lisait pas : on ne reconnaissait pas le stick, et les fils partaient de travers dès que l'app était agrandie (les mesures de l'écran étaient prises agrandies, le tracé non).
- Il n'existe pas de modèle 3D du SOL-R 2 que l'app ait le droit de livrer, et la licence interdit de reprendre les visuels de CIG ; les images de Thrustmaster et du schéma Subliminal ne sont pas à nous non plus.
- Les hologrammes viennent du jeu du joueur (ADR 0009), mais seulement pour les vaisseaux, à la montée à bord.
- Le menu comptait douze écrans à plat ; le minage à pied et les livraisons étaient rangés ailleurs que leur métier.

## Décision

- **Les deux sticks sont modélisés par l'app, en volume** (`app/src/commandes/modele3d.ts`, formes three.js : socle, manche, tête, chapeaux, gâchettes, interrupteurs, molettes). Chaque commande physique est une pièce cliquable ; la vue se tourne à la souris et se tourne seule vers la pièce choisie. Les étiquettes restent en colonnes de part et d'autre, reliées par un fil au point projeté de la pièce (pointillés si elle est cachée). Les commandes libres sont masquées par défaut. Le dessin plat est supprimé.
- **Les mesures d'écran sont ramenées à l'échelle de l'app** avant tout tracé (`echelleActuelle()`), règle valable pour tout futur calque.
- **L'objet d'un plan s'affiche en hologramme sur un clic du joueur** (« Voir en 3D »), par le même chemin que les vaisseaux : StarBreaker sur son PC, modèle gardé dans `<données>/hologrammes/`. Rien n'est généré sans ce clic, rien ne quitte le PC, aucun modèle n'est livré avec l'app.
- **Le menu passe à dix écrans rangés en quatre groupes** : En jeu (Tableau de bord, Session), Métiers (Trading, Minage, Plans), Vaisseau (Hangar, Commandes), Savoir (Carte, Encyclopédie), puis Paramètres. Le Journal devient une vue de Session, la Traduction une vue de Paramètres, le minage à pied une vue de Minage, les Livraisons une vue de Trading. La navigation tient dans `app/src/lib/navigation.svelte.ts` (`aller(module, vue)`), avec des renvois pour les anciens noms.
- **Les livraisons se lisent par trajet** : `surRoute(départ, arrivée)` dans `packages/encyclopedie` rend les contrats dont le retrait est possible au départ et la livraison possible à l'arrivée, à l'aller et au retour, avec des zones (un astre et ses alentours, un système).
- **Les pages respirent** : marges de page et de tuile en jetons (`--page-*`, `--tuile-*`), plus larges dans les pages, inchangées dans le tableau de bord, les panneaux détachés et le HUD.

## Conséquences

- Depuis la 0.10.1, le modèle suit les photos que Nate a prises de ses deux sticks le 23 décembre (socle octogonal, capot en coin, façade couchée, socle du stick gauche tourné d'un demi-tour). Il reste fait de formes simples, sans plan coté. La place du « bouton 29 » et celle du curseur et du cadran de réglage ne se lisent pas sur ces photos : elles sont supposées. Aucun modèle 3D réutilisable n'a été trouvé en ligne (recherche du 23 décembre : Thrustmaster ne publie que des accessoires à imprimer).
- L'export d'un objet (bouclier, arme, armure) par StarBreaker n'a pas encore été essayé sur un vrai jeu : si l'outil ne sait pas sortir une classe, la fiche le dit (« Le jeu n'a pas donné de modèle 3D pour cet objet »).
- Les fichiers du jeu disent où un contrat peut tomber, pas lesquels sont proposés à l'instant : l'écran Livraisons le dit, et marque seulement les contrats que le joueur a déjà acceptés (lus dans Game.log).
- Trading reste la page v1 intégrée ; seule son enveloppe change (titre, onglets de l'app, minage déplacé). Sa réécriture en écran natif est un chantier à part.

## Écarté

- Une photo du SOL-R 2 avec des calques, comme le schéma Subliminal : l'image n'est pas à nous.
- Générer les hologrammes de tous les plans d'avance : 1 720 exports, plusieurs heures sur le PC du joueur, pour des fiches qu'il n'ouvrira pas.
