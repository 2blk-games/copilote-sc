# 0040 · L'app dit s'il vaut la peine de changer de version de Joystick Gremlin ou de HidHide, sans jamais l'installer

Statut : acceptée (27 décembre 2026, idée du tableau de bord retenue par Nate, conception laissée à Claude)

## Contexte

Joystick Gremlin et HidHide ne préviennent pas eux-mêmes le joueur, et une nouvelle version n'est pas toujours une bonne nouvelle : la 16.0 de Gremlin a été corrigée deux fois en sept semaines. « Une version existe » ne suffit donc pas : il faut dire ce qu'elle apporte et ce qu'elle risque de casser.

## Décision

- **Un avis et un lien, jamais d'installation.** L'app ouvre la page officielle, le joueur fait le reste. Elle l'aide avant (copier le profil) et après (désigner le nouveau programme, car chaque Gremlin a son dossier).
- **Version installée** : lue dans `version.json` à côté de Gremlin, et par `HidHideCLI --version`. Illisible, l'app le dit et ne conseille rien.
- **Version publiée** : `releases/latest` sur GitHub, une fois par jour au plus, ou sur un clic. Pas les étiquettes git : HidHide en a jusqu'à 1.7, alors que sa dernière version publiée relevée est la 1.5.230.
- **L'avis vient de nos notes**, `donnees/outils-joystick.json` : ce que change chaque version, avec sa source et la date de lecture. Une version sans note est annoncée comme telle.
- **Dix jours d'attente** : une version plus jeune est annoncée avec le conseil d'attendre.
- **Le changement d'emplacement suit.** Désigner le nouveau Gremlin l'autorise dans HidHide sur le même clic, si les sticks y étaient déjà cachés avec l'ancien, et le rouvre s'il était ouvert. Un Gremlin ouvert depuis un autre dossier est reconnu seul ; son autorisation dans HidHide attend un clic. L'ancien reste autorisé, pour pouvoir y revenir. Ajouté après le premier essai de Nate (27 décembre 2026) : il avait suivi l'avis, et l'écran semblait en panne.
- **Jamais bloquant** : l'avis s'affiche sous l'étape du Lancement, sans l'empêcher. « Ne plus me parler de la X » le fait taire pour cette version ; Paramètres › Fonctions coupe la recherche. Sans joystick, rien n'apparaît et rien n'est demandé à GitHub.

## Écartés

- Télécharger ou installer à la place du joueur : HidHide est un pilote, et Gremlin tourne peut-être.
- Afficher les notes de version de GitHub : en anglais, longues, et sans avis.

## Conséquences

- À chaque nouvelle version, ajouter sa note dans `donnees/outils-joystick.json` (veille du vendredi).
- GitHub reçoit une demande sans identifiant ni donnée du joueur.
- À confirmer sous Windows : la version lue par `HidHideCLI`, vue seulement dans son code source.
