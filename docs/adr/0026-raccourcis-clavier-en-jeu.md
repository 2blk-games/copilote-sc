# 0026 · Raccourcis clavier en jeu : touches confiées à Windows, qui ne pilotent que les fenêtres de l'app

Statut : acceptée, 24 décembre 2026 (pas encore essayée sous Windows ni en jeu)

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
- Le jeu reçoit peut-être aussi la touche : d'où le choix de touches libres.
- En plein écran exclusif, le jeu se réduit quand l'app passe devant ; le retour le rétablit.
- Un bouton de stick peut servir de raccourci si Joystick Gremlin y pose la même touche.
