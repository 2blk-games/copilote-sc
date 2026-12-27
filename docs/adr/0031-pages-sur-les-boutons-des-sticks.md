# 0031 · Les pages du Copilote sur les boutons des sticks : l'app les lit elle-même et n'envoie rien au jeu

Statut : acceptée, 27 décembre 2026

## Contexte

Nate veut ouvrir les pages du Copilote (Trading, Minage…) depuis les boutons encore libres de ses deux SOL-R 2. Ses sticks passent par Joystick Gremlin, qui les renvoie au jeu sous la forme de deux manettes virtuelles (vJoy) ; HidHide cache les vrais. Son profil envoie déjà une dizaine de boutons que le jeu n'utilise pas.

## Décision

- **L'app lit les boutons elle-même**, par Raw Input avec `RIDEV_INPUTSINK` : Windows les lui remet même quand le jeu est devant ([RAWINPUTDEVICE](https://learn.microsoft.com/windows/win32/api/winuser/ns-winuser-rawinputdevice)). Seules les manettes sont demandées, jamais le clavier ni la souris. Sans bouton choisi, l'app se désabonne.
- **Rien n'est modifié ailleurs** : ni le profil Joystick Gremlin, ni les commandes du jeu. Aucune touche simulée, aucune action envoyée au jeu : un bouton ne pilote que les fenêtres du Copilote, et seulement sur un geste du joueur.
- **La page se pose sur le jeu sans prendre le clavier**, pour que le joueur continue de piloter. Le même bouton la referme. Alt + Inser lui donne le clavier. Si la fenêtre du 2e écran est ouverte et sait montrer la page, c'est elle qui change.
- **Boutons d'origine** : ceux du stick droit, avec le modificateur sous le petit doigt gauche. Ils ne sont posés que si le profil du joueur les émet et que son jeu ne s'en sert pas ; sinon la ligne reste vide. Trois commandes sont évitées exprès, car sans le modificateur elles font quelque chose de gênant : l'interrupteur 2 (sortie d'urgence, tourelles), l'interrupteur 1 (tourelles) et les gâchettes.
- **Réglage** : chaque bouton se change en le pressant, se retire, et un interrupteur coupe tout. Le bouton retenu est le premier relâché : un levier tenu avec lui l'est après.
- **Une seule lecture pour l'app** : Windows ne garde qu'un abonné par programme et par sorte d'appareil. La voix (bouton à tenir pour parler) passe par la même, avec le geste `tenu`. Une manette débranchée relâche ses boutons.

## Écartés

- `joyGetPosEx` (déjà utilisé par l'écran Lancement) : 32 boutons au plus, or les boutons libres sont au-delà de 41.
- Faire envoyer une touche du clavier par Joystick Gremlin : il faudrait modifier le profil du joueur, et le jeu recevrait aussi la touche.
- DirectInput en arrière-plan : possible, mais à interroger sans arrêt.

## Conséquences

- Le jeu reçoit aussi le bouton, d'où l'avertissement quand il s'en sert.
- Les numéros suivent l'ordre des vJoy dans Windows (`js1`, `js2`), comme le jeu. Un stick lu sans vJoy porte ses numéros USB ; l'app ne sait alors pas dire si le jeu s'en sert.
- **Vérifié** : règles d'appui et conflits par tests ; pose sans clavier et abonnement sur un vrai Windows en CI (`faux_jeu.rs`) ; les vJoy visibles par Raw Input sur le PC de Nate. **À confirmer dans Star Citizen** : la lecture pendant le jeu et le pilotage sous la page.
