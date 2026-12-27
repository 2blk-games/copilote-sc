# 0038 · La licence du SDK et une notice sont montrées avant l'installation

Statut : acceptée (27 décembre 2026, proposée par la veille des autres apps et le fil d'intégration ; à confirmer par Nate)

## Contexte

La licence du SDK de Star Citizen (« Star Citizen Developer Terms and Licence », lue le 27 décembre 2026 dans le dépôt `cig-oss/starcitizen-sdk`, tag `sc-5.0.4`) demande :

- section 1 : joindre la licence et ses notices à chaque exemplaire, et dire ce qui a été modifié ;
- section 3 : dire clairement que le projet est indépendant, ni approuvé ni soutenu par RSI ou Cloud Imperium Games ;
- section 4 : avant l'installation, expliquer ce que fait l'outil, ses limites et l'usage des données, et donner un contact pour l'aide et la confidentialité.

Jusqu'à la 0.12.0, l'installeur ne montrait rien de cela et l'app ne livrait pas la licence.

## Décision

- Un seul fichier, `app/src-tauri/licences/A-LIRE-ET-LICENCE.txt` : la notice en français (ce que fait l'app, limites, données, contact, indépendance), puis la notice et la licence du SDK, en anglais, telles que fournies.
- L'installeur le montre comme page de licence (`bundle.licenseFile`) et le pose dans le dossier de l'app (`bundle.resources`).
- Le contact est la page des signalements GitHub du dépôt, pas une adresse personnelle.
- Le SDK est utilisé sans modification : la notice le dit.

## Conséquences

- À chaque changement de tag du SDK, recopier `NOTICE` et `LICENSE` dans ce fichier et relire les sections 1, 3, 4 et 5.
- La notice résume `docs/confidentialite.md` : toute nouvelle donnée lue, gardée ou envoyée se dit aux deux endroits.
- **À regarder avec Nate** : la section 4 interdit de « changer les fichiers du jeu ». L'app écrit, sur un clic et jeu fermé, dans le profil du joueur (`attributes.xml`, `user.cfg`) et installe des traductions (`global.ini`), ce que CIG tolère de longue date pour les joueurs. La lecture de cette phrase pour une app reliée au jeu n'est pas tranchée ici.
- À vérifier sous Windows : la page s'affiche bien dans l'installeur, accents compris.
