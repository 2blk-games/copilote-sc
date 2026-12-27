# 0034 · Repères et entraide : la position vient de /showlocation, le partage tient dans un code, sans serveur

Statut : acceptée (27 décembre 2026, Nate : « tu peux checker et ajouter ça bien comme il faut au nouveautés », conception laissée à Claude)

## Contexte

La version 0.2.5 de Citizen Spooner apporte un volet social : repères partagés, dernière mort, dangers signalés, balises d'aide, amis et groupes, le tout par son propre serveur. Nate veut l'équivalent dans le Copilote. Deux limites : la télémétrie ne donne qu'un lieu nommé, pas de coordonnées ; la licence du SDK (section 5) garde la télémétrie sur le PC du joueur et interdit de la regrouper ou de suivre d'autres joueurs.

## Décision

- **La position vient du joueur** : il tape `/showlocation` dans le jeu, qui copie ses coordonnées. L'app les lit sur un clic, ou d'elle-même si le joueur l'allume (coupé d'origine). Le code Rust ne laisse passer que ce format exact ; tout autre texte copié est oublié aussitôt. L'app ne tape jamais la commande.
- **Un repère se range dans l'astre, rotation défaite.** Les planètes tournent dans le repère du système : sans cela, un repère au sol glisserait de plusieurs centaines de kilomètres en une heure. Durées et angles de rotation : `rotations.json`, relevés de la communauté, confiance moyenne.
- **Le partage est un code texte autonome**, à coller sur Discord. Ni serveur, ni compte. Le message se lit aussi sans le Copilote. Le lieu écrit dans le message est recalculé depuis les coordonnées, jamais pris dans la télémétrie. Si le système reste inconnu, le joueur le choisit.
- **Ce qui vient de la télémétrie ne se partage pas** : une mort sans position récente se pose au dernier lieu annoncé, marquée approximative, sans bouton de copie.
- **Un code reçu est un texte étranger** : somme de contrôle, valeurs bornées, astre connu, textes nettoyés. Un danger ou un appel s'éteint une heure après sa création.
- **Un danger prévient** quand il est à moins de 2 000 km de la route réglée dans le jeu ou tracée sur la Carte. Le calcul se fait sur le PC du receveur.

## Écartés

- Groupes, amis, organisations et positions en direct : il faudrait un serveur et transmettre des données de jeu entre joueurs, ce que la licence du SDK ne permet pas.
- Notes entre joueurs et réputation : même serveur, et des données sur des personnes.
- Taper `/showlocation` à la place du joueur : automatisation interdite.
- Reprendre le code ou les codes de partage de Spooner : sa licence ne le permet pas, seules les idées sont reprises.

## Conséquences

- Une rotation fausse décale les lieux de la carte par rapport à la position, pas un repère gardé puis retrouvé, tant que la durée du tour est juste. `rotations.json` est à recontrôler à chaque patch.
- La distance ne se met à jour qu'à chaque `/showlocation` : le HUD dit l'âge de la mesure après deux minutes.
- **À confirmer en jeu** : tout. Rien n'a encore été essayé avec le jeu.
