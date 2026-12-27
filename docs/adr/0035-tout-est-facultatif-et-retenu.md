# 0035 · Tout est facultatif, retenu, et rien n'est réécrit dans le jeu sans un clic

Statut : acceptée (27 décembre 2026, demande de Nate : « que tout soit paramétrable, et que rien ne soit obligatoire et que rien ne soit reforcé dans les systèmes du jeu à chaque fois », conception laissée à Claude)

## Contexte

L'app va servir à d'autres joueurs, sur d'autres PC : sans joystick, sans webcam, sans voix. Trois défauts gênaient :

- « Préparer et lancer » réécrivait la ligne de télémétrie dans `user.cfg` dès qu'elle manquait, même retirée exprès ;
- les choix de l'interface vivaient dans le stockage du navigateur intégré (WebView2), qui disparaît avec son cache ;
- quelques valeurs d'origine venaient du PC de Nate (dossier de données, lieux d'installation du jeu).

## Décision

- **Le lancement n'écrit jamais dans les fichiers du jeu.** L'étape « Lien avec le jeu » constate et propose deux gestes : l'activer, ou jouer sans. Un test le tient pour toutes les étapes.
- **Chaque étape du lancement peut être laissée de côté**, et reste ainsi jusqu'à ce que le joueur la reprenne.
- **Un seul endroit pour tout couper** : Paramètres › Fonctions. Ce que le joueur utilise (joystick, webcam, voix), les écrans du menu, ce que le Copilote fait seul, et la liste de ce qui touche aux fichiers du jeu. Un écran retiré du menu s'ouvre encore par la recherche. Couper une fonction garde ses réglages.
- **Les choix vont dans `preferences.json`**, à côté de `config.json`, écrits à chaque changement et relus avant l'affichage. Les écrans continuent d'utiliser `localStorage` : `app/src/lib/memoire.ts` le double pour les clés `copilote.*`. Un fichier illisible est mis de côté, pas effacé. Le HUD n'y a pas accès.
- **Les réglages de Paramètres s'enregistrent seuls.** Chaque changement relit la configuration, y fusionne le champ touché et l'écrit, à la suite des autres.
- **Une nouvelle question ne revient pas aux anciens.** La voix est proposée au premier démarrage seulement. Choisie, elle commence en niveau « discret » et sans micro.
- **Rien de propre à un PC par défaut.** Les données vont dans le dossier de l'app, sauf si l'ancien `D:\Jeux\Copilote SC` existe. Le jeu se cherche dans le journal du lanceur RSI, puis dans les emplacements habituels de chaque lecteur.

## Écartés

- Des profils (« complet », « léger ») : un choix de plus à comprendre, alors que trois questions suffisent.
- Rétablir les réglages du jeu qui ont changé : c'est justement ce que le joueur ne veut pas.
- Mettre les choix dans la base SQLite : son dossier est lui-même un réglage.

## Conséquences

- Un écran neuf s'ajoute à `app/src/lib/modules.ts`, une automatisation neuve à `reglages.auto`, sinon elle ne se coupe pas.
- Une clé de réglage doit commencer par `copilote.` pour être gardée. Aucun secret n'y va : le coffre de Windows reste leur place.
- **À confirmer sous Windows** : le format du journal du lanceur RSI, et la reprise des choix après une mise à jour.
- Restent propres au matériel de Nate : le dessin des sticks (SOL-R 2 seulement) et les hologrammes, qui demandent StarBreaker.
