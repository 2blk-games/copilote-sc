# 0001 · App de bureau Tauri 2

Statut : proposée (21 décembre 2026)

## Contexte

La v1 est une page HTML ouverte dans Chrome. Elle ne peut pas parler gRPC (la télémétrie officielle de la 5.0 l'exige), n'accède aux fichiers du jeu que par l'API File System Access de Chrome, et ne peut pas afficher de fenêtre toujours au premier plan.

CIG publie le SDK de télémétrie en Rust (`cig-oss/starcitizen-sdk`), avec un Telemetry Viewer écrit en Tauri 2 (Rust + TypeScript + Vite) comme application de référence.

## Décision

App de bureau Windows en Tauri 2 :

- moteur en Rust : télémétrie (crates du SDK CIG), Game.log, fichiers du jeu, SQLite, appels aux API externes ;
- interface en Svelte 5 + TypeScript + Vite ;
- calculs métier en TypeScript pur dans `packages/`, sans dépendance à l'interface.

Electron est écarté : il faudrait un client gRPC Node maintenu par nous, et il embarque Chromium (plus lourd à côté du jeu).

## Conséquences

- On reprend les crates CIG telles quelles et on suit leurs versions (une par version du jeu).
- Le code de calcul de la v1 se porte presque tel quel dans `packages/trading`.
- Windows seulement : le jeu ne tourne que sous Windows.
- Il faut une CI qui construit l'exécutable Windows et publie des Releases pour l'updater.
