# 0044 · Les bugs reconnus par CIG sont rappelés au moment où ils comptent

Statut : acceptée (27 décembre 2026, Nate : lancer toutes les idées du tableau des nouveautés)

## Contexte

CIG tient une page des bugs connus de la 5.0, en anglais, longue, que personne ne relit avant de décoller. Certains coûtent un vaisseau ou une soute : le saut accepté à travers l'étoile, le tram de Lorville, une mission qui ne se valide pas. La page change au fil des correctifs, plus souvent que l'app.

## Décision

- **Une liste dans le paquet du patch** (`bugs-connus.json`), écrite avec nos mots, datée du jour où CIG a modifié sa page, avec le lien. Seuls les bugs que CIG reconnaît y entrent. Un bug corrigé reçoit `corrige_le` : il n'avertit plus, et reste lisible comme corrigé.
- **Trois niveaux de présence.** Ce qui concerne le joueur maintenant (vaisseau, lieu, mission, trajet) s'affiche en entier sur l'écran du sujet. Le reste tient en une ligne à déplier. Quelques bugs graves préviennent une fois par partie : bulle, ligne du HUD, voix si elle est allumée.
- **L'étoile se calcule.** L'app regarde si la ligne droite du prochain saut passe par l'étoile, marge de 5 % comprise, et propose l'étape qui rallonge le moins.
- **Tout se coupe** : un bug d'un clic, les avertissements, la présence sur les écrans, la lecture en ligne. Les bugs masqués se remontrent dans Paramètres › Bugs du jeu.
- **La liste se relit en ligne une fois par jour**, sur la branche publique du dépôt (GitHub), sans rien envoyer. Une réponse est contrôlée champ par champ avant de servir ; plus ancienne, mal formée ou d'un autre patch, elle est ignorée. L'adresse à ouvrir reste limitée aux sites de CIG.

## Conséquences

- La veille du vendredi met la liste à jour sur `main` : les joueurs l'ont le lendemain, sans nouvelle version.
- La politique de sécurité de l'app autorise `raw.githubusercontent.com` en lecture.
- Au changement de patch, `bugs-connus.json` repart de la nouvelle page de CIG.
- La marge autour de l'étoile est un choix prudent : elle peut avertir pour rien, jamais bloquer.
