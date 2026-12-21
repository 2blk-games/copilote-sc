# Journal des versions

## 0.1.0 · phase 0 (non publié)

Validée pour le jeu : 5.0.0 par tests seulement (pas encore d'essai en jeu).

- App Tauri 2 avec moteur en fond : lecture continue du Game.log, télémétrie officielle (SDK CIG `sc-5.0.4`), journal SQLite sans doublon.
- Assistant de configuration, écran Paramètres, page de confidentialité intégrée.
- Tableau de bord à 4 tuiles et fenêtre séparée pour le 2e écran (composants de `@copilote/ui`).
- Écran Journal et import des anciens journaux (`logbackups`).
- Trading : page v1 intégrée ; moteur de routes porté en TypeScript (`@copilote/trading`) avec tests de parité.
- CI : tests Rust et TypeScript, installeur NSIS Windows.

## Non publié

- Conception initiale : architecture, décisions (ADR), routine de patch, registre des sources, arborescence.
