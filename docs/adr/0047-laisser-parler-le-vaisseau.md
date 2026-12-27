# 0047 · Laisser parler l'ordinateur de bord : le Copilote se tait sur ce que le vaisseau dit déjà

Statut : acceptée (27 décembre 2026, Nate : « ça duplique un petit peu avec l'interface de l'app », solution laissée à Claude)

## Contexte

L'ordinateur de bord du vaisseau annonce lui-même le train d'atterrissage, le carburant, le posé. Avec les annonces du Copilote, le joueur entend deux fois la même chose. Les fichiers du jeu (5.0.205) donnent la liste de ses 101 annonces, le niveau de bavardage à partir duquel chacune se dit, et les voix reliées chez les 16 fabricants. Le jeu a aussi deux réglages : la verbosité (cinq niveaux) et le volume de cette voix. En revanche, ni la télémétrie ni le Game.log ne disent ce que le vaisseau vient de prononcer.

## Décision

- **Une case, allumée d'origine** : « Ne pas répéter ce que dit déjà le vaisseau ». Une annonce recochée à la main se dit quand même.
- **La liste vient du paquet du patch** (`ordinateur-de-bord.json`), jamais du code. Une annonce n'y entre que si le vaisseau a une vraie voix pour elle chez tous les fabricants, et un déclencheur clair.
- **Un danger ne se tait pas sur un doute.** Coque critique, surchauffe : le vaisseau a une annonce, mais son seuil est inconnu, donc le Copilote continue. Missile verrouillé : le vaisseau n'a qu'un son.
- **Le réglage du jeu compte.** L'app lit la verbosité et le volume dans `attributes.xml` : si le joueur fait taire le vaisseau, le Copilote reprend ses annonces. Elle n'écrit pas ces réglages, elle dit où ils sont.
- **Commandes vocales** : quand le vaisseau annonce lui-même l'effet (le train), le Copilote confirme par un petit son. Un échec se dit toujours.
- **Aide à l'atterrissage** : hauteurs, descente trop rapide, train oublié et douceur restent, le vaisseau n'a rien d'équivalent. Seul « Posé » se tait.

## Écartés

- Couper ces annonces pour de bon : ceux qui préfèrent le français, ou qui ont coupé la voix du vaisseau, les perdraient.
- Changer la verbosité du jeu depuis l'app : un réglage de plus écrit dans ses fichiers, pour un choix qui prend dix secondes dans le menu.

## Conséquences

- Le vaisseau parle anglais : laisser le train et le carburant au vaisseau, c'est les entendre en anglais.
- Les valeurs 0 à 4 de la verbosité sont déduites de l'ordre des niveaux. **À confirmer en jeu.**
- La liste est à relire à chaque mise à jour du jeu.
