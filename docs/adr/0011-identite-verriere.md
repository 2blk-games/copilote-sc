# 0011 · Identité visuelle « Verrière »

Statut : acceptée (22 décembre 2026). Remplace [0008](0008-identite-laiton.md). Nate a validé la maquette de l'écran Vol le 22 décembre et a demandé de refaire toute l'app ainsi ; les autres écrans en sont la déclinaison, à confirmer après essai.

## Contexte

L'identité « Laiton » (ADR 0008) a été jugée par Nate, après essai en jeu, « trop industrielle », dans des « tons orangés », avec « trop de boîtes », et surtout « vide, plate » : de grands cadrans ronds avec peu de choses dedans. Il demandait une interface spatiale, moderne, dense, avec de beaux boucliers autour du vaisseau. Trois pistes puis une version épurée ont été écartées (trop chargée, puis trop simple). La maquette retenue croise ces essais avec ce qui marche dans les tableaux de bord de la communauté : beaucoup d'informations, chacune lisible d'un coup d'œil.

## Décision

- **Matière** : un fond bleu nuit presque noir (`#060a15`) avec une lueur en haut de l'écran ; des tuiles en verre sombre à fine bordure claire et reflet sur l'arête du haut, rayon 8 px (6 px pour les boutons et les champs, 4 px pour les étiquettes). Plus de pastilles rondes.
- **Un seul accent**, bleu glacier (`#7fd0ff`), pour ce qui est actif, sélectionné ou dit par le copilote. Trois couleurs d'état et rien d'autre : vert (`#6fe3b0`) ce qui va bien, ambre (`#ffc35a`) ce qui demande l'attention, rouge (`#ff6b84`) le danger. Le ton `attention` est nouveau : avant, l'accent servait aussi d'avertissement. Un état ne repose jamais sur la couleur seule : il a toujours son mot.
- **Une seule police** : Archivo variable (licence OFL), embarquée par l'app, avec ses axes de graisse et de largeur. Texte à 94 % de largeur, chiffres et titres plus étroits (84 à 88 %). Les titres de tuile sont de petites capitales espacées, précédées d'un picto.
- **Une tuile, une mesure** : un grand chiffre, son unité en petit, une barre fine avec un repère, un mot d'état (« Correct », « En charge », « Flanc avant à 22 % »). Les classes communes sont dans `base.css` (`c-n1` à `c-n3`, `c-unite`, `c-barre`, `c-mot`, `c-point`, `c-etiq`, `c-inter`). Les pictos sont dessinés pour l'app (`packages/ui/src/icones.ts`, trait de 1,5 sur une grille de 16).
- **L'écran Vol est une scène** : le vaisseau piloté en hologramme, posé de trois quarts sur un plateau gradué, dans la bulle alvéolée de son bouclier. Chaque face de la bulle prend la couleur de son niveau et porte son étiquette ; une face qui encaisse s'illumine. Les instruments sont à gauche, la coque, les armes et les leurres à droite, l'énergie, les commandes, le journal et la mission en bas.
- **L'écran parle** : sous le vaisseau, le conseil du copilote (une seule chose, la plus pressante) ; au pied de la fenêtre, une phrase d'état et les dix voyants du vaisseau ; en haut de la scène, un bandeau pendant un saut quantique ou une alerte missile. Ces phrases sont calculées dans `packages/domaine/src/synthese.ts`, sans rien inventer que la télémétrie ne donne pas.
- **Plus de cadran décoratif** : le composant `Cadran` ne sert plus qu'au verdict de casse du minage, où l'aiguille est une vraie mesure. Le lieu (Général) et la soute (Trading) sont redevenus un bandeau et une tuile.
- **Mouvement** : seul ce qui change bouge (barres, bascules, ruban de cap, bulle touchée). Aucune animation décorative, rien ne clignote ; tout est coupé si Windows demande de réduire les animations.
- **Où c'est écrit** : `packages/ui/src/styles/tokens.css` reste la seule source des couleurs et des tailles (mêmes noms de variables qu'avant, nouvelles valeurs), `base.css` celle des contrôles.
- **HUD sur le jeu** : il prend les couleurs, pas les effets ; son budget (ADR 0004) ne change pas.

## Commandes rapides et énergie

L'écran Vol porte des boutons qui envoient des actions au jeu (bascules des feux, du train, du vol couplé, des portes ; énergie ; leurres). Ils suivent l'ADR 0006 sans exception : rien ne part sans l'appui du joueur, un seul verrou pour toute l'app (`app/src/lib/commande.svelte.ts`), fermé par défaut.

- Les identifiants d'action viennent d'un paquet de données du patch, `donnees/patchs/<version>/raccourcis.json`, jamais du code. Un bouton ne s'active que si le jeu annonce l'action.
- Énergie : le jeu ne propose un réglage de priorité (moins, plus, maximum) que pour les moteurs, les boucliers et les armes. Les autres systèmes sont affichés sans bouton. La télémétrie ne renvoie pas le niveau réglé : l'app ne l'affiche donc pas et ne le devine pas.

## Ce qui ne change pas

- Les données, les règles d'ouverture automatique des écrans, la mise à l'échelle (dessin de référence 1600 × 900), les panneaux masquables et détachables.
- La licence du SDK : l'identité est dessinée pour l'app et ne reprend aucun visuel de CIG ; la mention « non officiel » reste sous la marque. Elle ne reprend ni le code, ni les pictos, ni la mise en page d'autres apps de la communauté : seulement des principes (densité, un chiffre par tuile, un écran qui réagit à l'état).

## Conséquences

- Le panneau des alarmes disparaît : les dix voyants sont au pied de tous les écrans du tableau de bord.
- `PanneauHologramme` devient la pièce centrale de Vol ; `Hologramme` gagne une vue posée, la bulle de bouclier et le plateau. La bulle suppose un modèle au nez vers −z, vérifié sur un seul vaisseau pour l'instant.
- La carte garde son moteur et ses noms de variables internes ; seules ses couleurs changent.
- L'écran Trading affiche toujours la page v1 dans un cadre, habillée aux nouvelles couleurs.
- Le paquet `@fontsource-variable/bricolage-grotesque` est remplacé par `@fontsource-variable/archivo`.
