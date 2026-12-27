# 0026 · Raccourcis clavier en jeu : touches confiées à Windows, qui ne pilotent que les fenêtres de l'app

Statut : acceptée, 24 décembre 2026 ; complétée le même jour après le premier essai en jeu de Nate (voir « Le jeu coupe les raccourcis de Windows »)

## Contexte

Nate veut des raccourcis clavier pour poser l'interface sur le jeu ou ouvrir l'app pendant une partie. L'ADR 0004 prévoyait déjà une touche pour le HUD. Le jeu a le clavier : il faut des touches que Windows remet à l'app même quand elle est derrière. L'anti-triche et la licence CIG excluent d'agir dans le jeu ou d'y simuler une touche.

## Décision

- Les touches sont déclarées à Windows (`RegisterHotKey`, par `tauri-plugin-global-shortcut`). L'app ne reçoit que ces touches-là, jamais le reste de la frappe : pas d'écoute du clavier.
- Un raccourci ne pilote que les fenêtres du Copilote. Il ne déclenche aucune action du jeu (l'ADR 0006 garde le cadenas et le bouton).
- Quatre raccourcis : mettre le Copilote devant (un second appui rend le clavier au jeu), afficher ou masquer le HUD, ouvrir la recherche, ouvrir la Carte.
- Touches d'origine : Alt + Inser, Alt + Suppr, Alt + Pause. Ni Inser, ni Suppr, ni Pause ne servent dans les 745 commandes réglables de la 5.0, et Alt seule n'y a pas de rôle, contrairement à Ctrl et Maj. Un test le revérifie sur `commandes.json` à chaque patch. La Carte n'a pas de touche d'origine.
- Chaque touche se change en la pressant dans Paramètres. L'écran refuse celles qui gêneraient les autres programmes (lettre seule, copier-coller, Alt Gr), et prévient quand le jeu s'en sert déjà ou qu'un autre programme l'a prise.
- Le passage devant se fait par des appels directs à Windows, pas par `set_focus` de Tauri : quand Windows refuse, `set_focus` simule un appui sur Alt, que le jeu recevrait.

## Conséquences

- Tant que l'app est ouverte, ces touches ne servent plus aux autres programmes, même hors du jeu.
- Le jeu reçoit aussi la touche : d'où le choix de touches libres.
- En plein écran exclusif, le jeu se réduit quand l'app passe devant ; le retour le rétablit.
- Un bouton de stick peut servir de raccourci si Joystick Gremlin y pose la même touche. Depuis l'ADR 0031, l'app lit aussi les boutons elle-même.

## Le jeu coupe les raccourcis de Windows (24 décembre 2026)

Premier essai de Nate (0.11.9) : rien ne se passe en jeu. Relevé sur son PC, jeu ouvert : les trois touches sont bien réservées par l'app auprès de Windows (erreur 1409 pour tout autre programme), et ni le jeu ni l'app ne tournent en administrateur. D'autres apps pour Star Citizen décrivent le même blocage ([Subliminal](https://subliminal.gg/blueprints/changelog), version 0.1.25 ; [Quartermaster](https://github.com/NickHolmes-de/quartermaster/issues/639)). Windows offre ce réglage aux jeux (`RIDEV_NOHOTKEYS`) : tant qu'ils ont le clavier, `RegisterHotKey` ne remet plus rien.

- **Un guet en plus** (crate `raccourcis`) : toutes les 15 ms, l'app demande à Windows l'état des touches choisies (`GetAsyncKeyState`), et d'elles seules. Le premier chemin reste : il sert hors du jeu et dit quand une touche est prise. Un appui arrivé par les deux ne compte qu'une fois.
- **Écartés** : le crochet clavier global (`WH_KEYBOARD_LL`) et la lecture brute en arrière-plan (`RIDEV_INPUTSINK`), qui font passer toute la frappe du joueur par l'app.
- **Passer devant** : sans `WM_HOTKEY`, Windows peut refuser le clavier à l'app. Elle se rattache alors un instant à la file du programme de devant (`AttachThreadInput`) ; en dernier recours, elle se pose par-dessus le jeu sans le clavier. Toujours aucune touche simulée.
- **Trace** : chaque appui va au journal (genre `raccourci` : par quel chemin, clavier obtenu ou non).
- **Vérification** : `crates/raccourcis/examples/faux_jeu.rs`, lancé par la CI sur un vrai Windows, joue un faux jeu qui coupe les raccourcis. Windows n'y refuse jamais le passage devant : les deux secours ne sont pas éprouvés. À confirmer dans Star Citizen.
