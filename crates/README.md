# crates/

Moteur en Rust, une crate par connecteur : `gamelog` (lecture continue du Game.log, règles déclarées dans `gamelog/regles/`), `journal` (SQLite et vues), `modele3d` (allège un modèle 3D exporté du jeu et y repère les systèmes du vaisseau, habille le personnage du joueur, ADR 0029, 0033 et 0035), `telemetrie` (autour de `sc-telemetry-client` de CIG), `telephone` (panneau envoyé à un téléphone du réseau local, en WebTransport ou en HTTPS, ADR 0020). À venir : `fichiers-jeu` (actionmaps, layouts), `sources` (UEX, Wiki… avec cache et limites de débit).
