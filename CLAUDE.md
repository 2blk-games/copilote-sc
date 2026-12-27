# Règles de travail dans ce dépôt

- Langue : tout en français (code commenté en français, docs, messages de commit, PR). Identifiants de code en anglais ou en français, mais cohérents dans un même dossier.
- La conception de référence est `docs/architecture.md`. Toute PR qui change un choix met à jour cette page et, si c'est une décision, ajoute un ADR dans `docs/adr/`.
- Un module ne dépend jamais d'un autre module : il lit le journal d'événements et les données du patch. Le code partagé va dans `packages/domaine/` ou dans une crate de `crates/`.
- Toute valeur de jeu porte `source`, `lu_le`, `version_jeu`, `confiance`. Ne jamais coder en dur une valeur de jeu dans un module : elle vient d'un paquet `donnees/patchs/<version>/`.
- Traçabilité par patch (`docs/tracabilite.md`) : chaque module a un `fonctionnalite.yaml` ; toute fonctionnalité, règle Game.log et guide porte `cree_pour`, `verifie_pour`, `verifie_le`, `depend_de`. Revérifier une fonctionnalité = passer `verifie_pour` et `verifie_le` à jour dans la PR et dire comment (tests, jeu). Le statut n'est jamais écrit à la main.
- Une information de jeu doit être vérifiée pour la version PU en cours avant d'entrer dans `connaissance/` ou `donnees/`, avec sa source et sa date. Le jeu change vite : dans le doute, ne pas l'écrire.
- Licence du SDK CIG (sections 4 et 5) : aucune action envoyée au jeu sans geste du joueur, jamais d'automatisation ; la télémétrie reste sur le PC ; rien n'est regroupé entre joueurs ; l'app reste non officielle et ne reprend pas les visuels de CIG.
- Test puis public (ADR 0037). `main` = version publique. Une PR qui change quelque chose pour le joueur vise la branche d'assemblage du lot en cours et ajoute sa fiche `nouveautes/<id>.json` (copier une fiche existante, `confirme_le`, `corriger`, `publie_dans` et `version_test` à `null`, étapes d'essai faisables par Nate sans contexte). Ne pas écrire dans `CHANGELOG.md` : il est tiré des fiches.
  - Sortir une version de test : commit de tête `[essai]` sur la branche d'assemblage, puis ne plus pousser pendant 30 minutes.
  - Quand Nate répond sur le tableau de bord : recopier dans la fiche, `confirme_le` (date) ou `corriger` (son mot) ; remettre `corriger` à `null` une fois corrigé.
  - Publier pour tous : monter le numéro (`Cargo.toml`, `app/package.json`, `tauri.conf.json`), `node outils/versions/nouveautes.mjs publier <numéro>`, fusionner dans `main` avec `[version]`. Une nouveauté non confirmée se retire du lot ; `[sans-essai]` seulement si Nate le demande.
- Jamais de secret dans le dépôt : ni mot de passe de télémétrie, ni jeton UEX. Ils vont dans le coffre de Windows.
- Fixtures de test : extraits réels de Game.log et enregistrements de télémétrie, pseudo et identifiants retirés.
- Tests : `cargo test` pour `crates/`, Vitest pour `packages/`. Relancer seulement ce qui a échoué pendant une correction.
