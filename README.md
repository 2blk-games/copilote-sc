# Copilote SC

App compagnon personnelle pour Star Citizen : tableau de bord pour un 2e écran, livre de comptes, trading, missions, guides, mappings HOSAS, minage et vaisseaux. Elle tourne sur ton PC, sans serveur ni compte.

> Projet non officiel et indépendant, sans lien avec Cloud Imperium Games ni Roberts Space Industries. Star Citizen est une marque de Cloud Imperium Games.

## État

Phase 0 (socle) en préparation. Rien n'est encore installable.

| Phase | Contenu | Porte de sortie |
| --- | --- | --- |
| 0 · Socle | App Tauri, assistant de configuration, connecteurs télémétrie et Game.log, journal SQLite, CI Windows | Le jeu 5.0 apparaît en direct dans l'app |
| 1 · Remplacer la page v1 | Tableau de bord 2e écran, livre de comptes, trading porté de la v1, paquet de données 5.0.0 | La v2 fait au moins aussi bien que la v1 |
| 2 · Missions, guides, bindings | HUD sur le jeu, missions, guides Wikelo et crafting, mappings HOSAS | Missions et bindings gérés sans Stelliverse |
| 3 · Minage et vaisseaux | Minage à pied, ROC, vaisseau ; flotte et équipement | Minage et équipement gérés sans Stelliverse |
| 4 · Traduction et finitions | Traduction FR, mises à jour automatiques | Stelliverse désinstallé |

## Où lire quoi

- [docs/architecture.md](docs/architecture.md) : la conception complète.
- [docs/adr/](docs/adr/) : une décision par fichier, avec son pourquoi.
- [docs/routine-patch.md](docs/routine-patch.md) : que faire à chaque nouvelle version du jeu.
- [docs/donnees-et-sources.md](docs/donnees-et-sources.md) et [donnees/sources.yaml](donnees/sources.yaml) : d'où viennent les données.
- [docs/confidentialite.md](docs/confidentialite.md) : ce que l'app lit, garde et envoie.

## Pile technique

Tauri 2 (Rust) + Svelte 5, TypeScript et Vite. Télémétrie par le [SDK officiel de CIG](https://github.com/cig-oss/starcitizen-sdk). Base SQLite locale. Windows seulement.
