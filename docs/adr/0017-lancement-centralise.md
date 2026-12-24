# 0017 · Lancement centralisé : l'app prépare les outils autour du jeu, sur un clic

Statut : acceptée (23 décembre 2026). Demande de Nate : « je veux pouvoir directement lancer le copilote et lancer le setup », avec Joystick Gremlin, le bon profil, HidHide, la vérification que Star Citizen reçoit les bonnes entrées, puis le jeu.

## Contexte

Avant chaque partie, il faut brancher les sticks, les cacher au jeu, ouvrir Joystick Gremlin, charger le profil, l'activer, puis ouvrir le lanceur. L'ordre compte : le jeu ouvre les manettes et lit ses réglages en démarrant.

Lu dans le code source des deux outils le 23 décembre 2026 :

- **Joystick Gremlin** (R14.3, R15, dernière version 16.2) n'a pas d'interface de commande. Il accepte `--profile <fichier>`, `--enable` et `--start-minimized` au démarrage, et note le dernier profil ouvert dans `%USERPROFILE%\\Joystick Gremlin\\configuration.json`. Rien ne dit de l'extérieur si le profil est actif, et rien n'empêche d'en ouvrir deux à la fois.
- **HidHide** est livré avec `HidHideCLI.exe`, sans droits d'administrateur. Il cache des appareils à tous les programmes sauf ceux d'une liste. Le réglage reste après un redémarrage.

## Décision

- **Un écran Lancement**, premier du menu. Un bouton déroule les étapes dans l'ordre : sticks, HidHide, Joystick Gremlin, ce que voit le jeu, commandes du jeu, webcam, lanceur RSI. Chaque étape se choisit dans la liste pour être réglée seule, dans sa fiche (même gabarit que les autres écrans : situation en haut, liste à gauche, fiche à droite).
- **Une étape est un objet** `{ verifier, preparer, panneau… }` (`app/src/lancement/sequence.ts`). `verifier` ne change rien, `preparer` peut être rejoué. Un futur outil externe s'ajoute par un fichier et une ligne dans `etapes.ts`.
- **Joystick Gremlin se pilote par ses options officielles.** Changer de profil le ferme proprement puis le rouvre. S'il demande d'enregistrer une modification, l'app s'arrête et le dit ; la fermeture forcée est un bouton à part.
- **L'app n'écrit jamais dans un profil Joystick Gremlin.** Elle les liste, choisit celui du lancement, en fait une copie sous un nouveau nom, ou ouvre Gremlin pour le modifier.
- **HidHide se pilote par son outil officiel.** Joystick Gremlin est toujours autorisé avant de cacher ; si l'app ne sait pas où il est, elle refuse. Les vJoy ne sont jamais cachés. Les réglages posés par le joueur pour d'autres appareils ne sont pas touchés. L'état est relu après chaque écriture, car l'outil ne signale pas ses échecs.
- **L'app ne s'ajoute pas à la liste de HidHide.** Elle voit donc les mêmes manettes qu'un programme ordinaire comme le jeu, ce qui fait la preuve : elle essaie d'ouvrir les vrais sticks et lit les vJoy en direct.
- **Lancer à l'ouverture du Copilote** est une option, éteinte d'origine. Elle ne fait rien si le jeu tourne, et ne touche jamais aux réglages du jeu sans clic.

## Compatibilité avec la licence du SDK

Rien n'est envoyé au jeu : l'app ouvre des programmes du joueur et règle ses périphériques. Le lanceur RSI est ouvert, mais « Launch Game » reste un geste du joueur.

## Limites

- Premier essai sur le PC de Nate le 23 décembre 2026 au soir : HidHide, les vJoy, les commandes et le lanceur sont bien lus. L'ouverture de Gremlin par l'app reste à voir.
- La liste d'appareils d'un profil Joystick Gremlin contient aussi d'anciens sticks et les vJoy : seuls ceux qui ont une action sont attendus. Un stick manquant est signalé sans arrêter la préparation, et le joueur peut dire qu'il ne s'en sert pas.
- Des vJoy visibles ne prouvent rien : l'essai n'est « prêt » que si Gremlin est ouvert et qu'un geste est arrivé sur chaque vJoy.
- « Gremlin ouvert avec le bon profil » ne prouve pas que le profil est actif : seul l'essai des sticks le montre.
- Windows ne donne que les 32 premiers boutons et 6 axes d'un vJoy à cet essai.
- Un stick caché ne marche plus dans un jeu joué sans Gremlin tant qu'on ne l'a pas remontré.
- Le lanceur RSI peut tourner sans fenêtre. L'app regarde donc sa fenêtre, pas seulement son programme, et le relance pour qu'il la rouvre. Ce dernier point suppose que le lanceur réagit comme à un double-clic sur son raccourci : à confirmer chez Nate.
