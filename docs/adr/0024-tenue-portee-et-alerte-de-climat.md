# 0024 · Tenue portée lue dans le Game.log, et alerte de climat

Statut : acceptée (24 décembre 2026, demande de Nate du 23 décembre)

## Contexte

L'écran À pied montrait la même armure d'exemple à tout le monde. Nate veut voir la sienne, ses résistances, et être prévenu quand il va vers un lieu trop hostile pour elle.

La télémétrie 5.0 ne dit pas ce que porte le personnage. Le Game.log l'écrit : une ligne `AttachmentReceived` par pièce, avec l'emplacement et la classe du jeu. Les plages de température et la protection de chaque classe sont déjà dans `armurerie.json`.

Aucun fichier du jeu ne donne la température qu'il fait vraiment à la surface d'un astre. La fiche d'atmosphère porte une seule valeur par astre, sans nuit, altitude ni vent. La valeur mesurée, elle, arrive par la télémétrie, mais seulement une fois sur place.

## Décision

- La tenue vient du Game.log (règles `corps_recree`, `armure_portee`, `objet_en_main`, `objet_range`). Un casque pris en main ou accroché à la ceinture n'est plus compté comme porté.
- L'hologramme de la tenue suit le chemin de l'ADR 0009 : StarBreaker habille le personnage (`armour export`), en fond, une fois la tenue stable depuis trois secondes, jamais en démo. Les quatre dernières tenues sont gardées sur le PC. Tant que le modèle n'est pas prêt, l'écran dit qu'il montre une armure d'exemple.
- Par zone du corps, la plage retenue est la plus large de l'armure et de la combinaison qu'elle recouvre. Celle de la tenue est la zone la plus faible. Une pièce inconnue du paquet de données ne donne aucune affirmation.
- Deux alertes, jamais confondues :
  - **sur place**, d'après la température mesurée par le jeu : « attention » si une zone ne tient pas, « danger » si aucune ne tient ;
  - **avant l'arrivée**, en vaisseau, pour la destination du saut ou l'astre où l'on se trouve : toujours « attention », avec l'origine du chiffre. L'app prend d'abord les températures que le joueur a lui-même relevées à pied sur cet astre, sinon la valeur du fichier du jeu, annoncée comme une estimation.
- Les relevés du joueur restent dans l'app, sur son PC, par version du jeu. Rien n'est partagé.
- Pas d'alerte dans une station ou une ville, ni dans le vide.

## Conséquences

- Plus le joueur marche, plus l'alerte d'avant l'arrivée est juste.
- Le jeu n'écrit rien quand une pièce d'armure (hors casque) est jetée au sol : elle reste affichée jusqu'au prochain changement ou à la recréation du personnage.
- La manière dont le jeu combine armure et combinaison n'est écrite nulle part : règle à vérifier en jeu, tout comme l'unité du rayonnement donné par la télémétrie (lue en REM par seconde).
- L'app relance la lecture des fichiers du jeu à chaque tenue neuve : même zone grise que l'ADR 0009, même code isolé dans `hologrammes.rs`.
