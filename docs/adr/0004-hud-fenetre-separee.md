# 0004 · HUD en fenêtre transparente séparée, sans injection

Statut : proposée (21 décembre 2026)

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
