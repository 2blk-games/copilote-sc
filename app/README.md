# app/

Application Tauri 2.

- `src-tauri/` (Rust) : démarrage, fenêtres, commandes appelées par l'interface (`src/lib.rs`), moteur en fond (`src/moteur.rs`), fusion Game.log + télémétrie en `EtatDirect` (`src/etat.rs`), réglages (`src/config.rs`), coffre Windows pour le mot de passe saisi à la main (`src/secret.rs`).
- `src/` (Svelte 5) : `App.svelte` (menu ou fenêtre `#/tableau` du 2e écran), un fichier par écran dans `vues/`, l'état en direct dans `lib/etat.svelte.ts`. L'habillage vient de `@copilote/ui`.
- `public/trading-v1/` : la page v1 telle quelle (moins son lien vers Google Fonts), en attendant l'écran Trading de la phase 1.

## Budget de performance

Le moteur se réveille au plus 4 fois par seconde, lit le Game.log deux fois par seconde (seulement les octets ajoutés), regarde la dernière trame de télémétrie (le jeu en envoie 20 par seconde) et ne prévient l'interface que si l'état visible a changé. Les nombres sont arrondis (secondes, kilomètres) pour éviter des redessins inutiles.

## Fenêtres

- `principale` : menu et écrans.
- `tableau` : tableau de bord seul, ouvert par « Ouvrir sur le 2e écran », à glisser sur l'écran 2 puis passer en plein écran.
