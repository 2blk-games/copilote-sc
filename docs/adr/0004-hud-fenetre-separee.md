# 0004 · HUD en fenêtre transparente séparée, sans injection

Statut : acceptée, première version construite le 23 décembre 2026 (pas encore essayée en jeu)

## Contexte

Nate veut un HUD sur le jeu « ultra optimisé ». Le jeu doit garder ses images par seconde, et l'anti-triche comme la licence CIG excluent toute intervention dans le processus du jeu.

## Décision

- Le HUD est une fenêtre Tauri séparée : transparente, toujours au premier plan, traversée par la souris, hors barre des tâches, affichée ou masquée par raccourci clavier.
- Condition : jeu en « Borderless Windowed ». Aucune injection (pas de hook DirectX).
- Le moteur n'envoie au HUD que les valeurs qui changent, au plus 4 fois par seconde (la télémétrie arrive à 20 Hz). Pas d'animation continue, ni ombre, ni flou.
- Masquage automatique quand le jeu n'est pas au premier plan, et pendant les menus et le mobiGlas.
- Cible : moins de 1 % de processeur, aucune baisse d'images par seconde mesurable (mesure avec « Game Telemetry Debug Info », HUD allumé puis éteint).

## Conséquences

- Si la vue web transparente coûte trop, le module HUD est remplacé par un rendu natif en Rust sans toucher au reste.
- En plein écran exclusif, le HUD n'est pas disponible : l'app le dit clairement.

## Première version (23 décembre 2026)

- `app/src-tauri/src/hud.rs` : commande `regler_hud` (fenêtre `hud`, créée au premier affichage, transparente, sans cadre ni ombre, toujours devant, hors barre des tâches, sans focus, traversée par la souris). Elle se ferme avec la fenêtre principale.
- Position : un coin de l'écran principal et un écart au bord, choisis dans Paramètres. Pas de glisser à la souris : une fenêtre qui ne prend pas le focus se déplace mal, et le calcul par ancre reste juste quand la résolution change.
- Contenu : `app/src/vues/Hud.svelte` avec le composant `Hud` de `@copilote/ui`. Saut quantique, objectif de la mission, zone, puis le minuteur le plus proche et le prochain arrêt de la tournée. Une alerte (missile, boucliers, coque, oxygène, santé, carburant, fin de minuteur) remplace le reste cinq secondes quand elle se déclenche.
- Masquage : rien n'est dessiné hors partie (menu, chargement, jeu fermé) ni quand il n'y a rien à dire. L'app ne sait pas si le jeu est au premier plan : le HUD reste donc visible si on passe sur une autre fenêtre en pleine partie.
- Plein écran : d'après l'étude du 21 décembre, le « Plein écran » du jeu sous Windows 10 et 11 est composé par le bureau, et une fenêtre toujours devant s'affiche par-dessus. Ce n'est pas vérifié sur le PC ; « Fenêtré sans bordure » reste le secours, et l'écran Paramètres le dit.
- Droits : la fenêtre `hud` n'a que l'écoute d'événements (`core:event:allow-listen` et `allow-unlisten`, `app/src-tauri/capabilities/hud.json`) et une seule commande de l'app, `etat_courant` (`commande_permise` dans `lib.rs`). Elle ne peut ni régler le HUD, ni déclencher une action, ni lire la configuration, ni parler à l'assistant IA. `regler_hud` est réservée à la fenêtre principale.
- Si la fenêtre ne peut pas s'ouvrir, le réglage repasse à « non affiché » : au lancement sans message, dans Paramètres avec l'erreur.
- Tournée : la carte du patch n'est chargée dans le HUD que s'il y a des contrats de transport, pour annoncer le même arrêt que l'écran Session.
- Raccourci clavier pour afficher et masquer : fait le 24 décembre 2026 (ADR 0026). Après un appui, le HUD dit pendant quatre secondes qu'il est là, même hors partie.
- Pas encore fait : mesure du coût en processeur et en images par seconde, plan B en rendu natif.
