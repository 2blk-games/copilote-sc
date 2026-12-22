# 0008 · Identité visuelle « Laiton »

Statut : remplacée par [0011](0011-identite-verriere.md) le 22 décembre 2026, après essai en jeu. Proposée le 22 décembre 2026 : Nate a vu la maquette le 21 décembre et a demandé le 22 que l'app lui ressemble ; à confirmer après essai de l'installeur.

## Contexte

Le premier style de l'app (fond bleu nuit, ambre et cyan, Barlow, tuiles rectangulaires à bordure, étiquettes en capitales) a été jugé par Nate « très cubique » et « un peu généré par IA ». Il demandait une vraie direction artistique, raffinée, propre à l'app, avec des animations, des curseurs, des listes déroulantes et des contrôles soignés. Une maquette interactive de sept écrans a fixé cette direction ; cette décision la porte dans le code.

## Décision

- **Matière** : un fond chaud presque noir (`#171310`), des plaques sans bordure qui se détachent par un dégradé et une ombre, rayon 24 px. Tout est rond : boutons et onglets en pastilles, champs à 14 px.
- **Couleurs, chacune avec un seul sens** : ivoire pour le texte, laiton (`#e9ac4c`) pour l'élément actif et ce qui demande l'attention, vert-de-gris (`#66c7b6`) pour ce qui est en cours et pour la voix du copilote, lichen (`#a9d47a`) pour ce qui va bien, vermillon (`#f4604a`) pour le danger. Un état ne repose jamais sur la couleur seule.
- **Une seule police** : Bricolage Grotesque variable (licence OFL), embarquée par l'app. Titres et chiffres en largeur étroite (75 %), texte en largeur normale. Casse normale partout : plus de capitales espacées, plus de numéros de panneaux.
- **Le cadran** : chaque écran du tableau de bord pose une pièce ronde au centre, directement sur le fond, avec ses cercles gravés et sa lueur de lampe (lieu sur Général, vaisseau et boucliers sur Vol, vitaux sur À pied, verdict de casse sur Minage, soute sur Trading). Les plaques se rangent de part et d'autre, les bandes en bas.
- **La voix du copilote** : ce que le copilote te dit de faire (« Prochaine étape ») est dans une plaque vert-de-gris en forme de bulle, avec une petite onde.
- **Mouvement** : une seule courbe, celle d'une aiguille qui arrive et se cale. Les plaques arrivent une fois à l'ouverture d'un écran ; ensuite seul ce qui change bouge (jauges, arcs, bascules, listes qui s'ouvrent, couronne du cadran qui fait un quart de tour quand le verdict ou le vaisseau change). Tout est coupé si Windows demande de réduire les animations.
- **Où c'est écrit** : `packages/ui/src/styles/tokens.css` (seule source des couleurs et tailles) et `base.css` (forme des boutons, champs, listes, bascules, curseurs, à spécificité nulle pour qu'un composant puisse toujours les ajuster). Composants ajoutés : `Cadran`, `Curseur`, `ListeDeroulante`, `Logo`.
- **HUD sur le jeu** : il prend les couleurs, pas les effets. Son budget (ADR 0004) reste : ni ombre, ni flou, ni animation, police système.

## Ce qui ne change pas

- Aucune logique : mêmes données, mêmes commandes, mêmes règles d'ouverture automatique des écrans. Seuls l'habillage et la disposition des panneaux changent (`app/src/lib/ecrans.ts` décrit maintenant un centre, une gauche, une droite et un bas par écran).
- La licence du SDK : l'identité est dessinée pour l'app et ne reprend aucun visuel de CIG ; la mention « non officiel » reste sous la marque. Elle ne reprend pas non plus le code ni le dessin d'autres apps de la communauté.

## Conséquences

- L'écran Trading affiche encore la page v1 dans un cadre : l'app lui pose les couleurs et la police par-dessus à l'ouverture, sans modifier le fichier. Il prendra la vraie forme (carte ronde, route tracée) quand il passera sur `@copilote/trading`.
- Les nouveaux écrans (réglages du jeu, contrats dépliants) reprennent ces composants au lieu de redessiner leurs contrôles.
- Les paquets `@fontsource/barlow` et `@fontsource/barlow-condensed` ne sont plus importés ; ils peuvent être retirés de `app/package.json` à la prochaine montée de version.
