# 0039 · Se poser et partir : toutes les trames pour mesurer, la hauteur sous le train apprise, l'app coche et n'actionne rien

Statut : acceptée (27 décembre 2026, Nate : « tu peux lancer en parallèle le développement de tous ces trucs-là », conception laissée à Claude)

## Contexte

Deux idées de la veille du 27 décembre, acceptées par Nate : une voix qui aide à se poser, et la liste « Avant de partir » qui se coche seule. L'état en direct ne change qu'au plus quatre fois par seconde : trop lent pour mesurer un contact. La hauteur donnée par le jeu est prise sous un point du vaisseau : posé, il ne lit pas zéro, et l'écart dépend du vaisseau. La licence du SDK (section 4) interdit toute action sans geste du joueur.

## Décision

- **Le contact se mesure sur toutes les trames** (20 par seconde), dans `crates/telemetrie/src/sol.rs`. Le reste de l'app n'en reçoit que le résultat : `approche` pendant la descente, `dernierPose` après.
- **La hauteur du train s'apprend.** Une fois posé deux secondes, ce que lit le jeu est retenu pour ce modèle de vaisseau, puis retiré aux descentes suivantes. Le journal garde la valeur d'une partie à l'autre. Avant le premier posé d'un vaisseau, la hauteur est celle du jeu et l'app ne dit pas « sous le train ».
- **Une hauteur annoncée ne vaut qu'à l'instant.** Elle passe devant les annonces calmes, n'attend pas la pause réglée par le joueur, et se perd si un danger parle ou si le micro est ouvert. Deux hauteurs franchies d'un coup : seule la plus basse se dit.
- **On ne parle que si le joueur se pose** : train sorti, ou descente lente sous 60 m pour un vaisseau sans train. Ni en minage, ni en scan, ni en récupération.
- **La douceur est une note de l'app**, pas une valeur du jeu : vitesse de descente au contact le plus dur, un cran de moins pour un rebond ou une glissade, la note la plus basse si la coque a perdu au moins 1 %.
- **La liste a deux moitiés.** Ce que le jeu confirme se coche seul et ne se coche pas à la main ; la liste du joueur reste la sienne. Une donnée absente laisse le point inconnu, avec la raison quand on la connaît.
- **L'app n'actionne rien.** Un oubli montre la touche du joueur et la phrase à dire. Aucun bouton « tout préparer ».
- **Préparer un départ se reconnaît** à l'installation aux commandes d'un vaisseau posé, ou aux moteurs qui se rallument. Se poser moteurs allumés ne déclenche rien. L'annonce attend huit secondes que les systèmes démarrent, et ne se dit qu'une fois.

Tous les seuils sont des choix de l'app, écrits en un seul endroit : `sol.rs`, `approche.ts`, `depart.ts`.

## Écartés

- Allumer les moteurs ou fermer les portes à la place du joueur : automatisation interdite.
- Une table des hauteurs par vaisseau livrée avec l'app : à refaire à chaque patch, alors qu'un seul posé la donne.
- Un bip qui accélère près du sol : possible plus tard, si la voix ne suffit pas.

## Conséquences

- Le premier posé de chaque vaisseau annonce des hauteurs trop grandes de quelques mètres.
- Sur un terrain en pente ou un bord de plateforme, la hauteur est celle du sol sous le point de mesure.
- **À confirmer en jeu** : la hauteur sous le train, les seuils de vitesse, le moment des annonces, et ce que le jeu lit au-dessus d'un hangar ouvert.
