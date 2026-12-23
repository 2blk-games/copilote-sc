# Base de connaissance

Guides rédigés (missions, Wikelo, crafting, minage), un fichier Markdown par sujet. En-tête obligatoire :

```yaml
---
titre: Missions Wikelo
verifie_pour: 5.0.0
verifie_le: 2026-12-21
depend_de:
  donnees: [lieux]
sources:
  - https://exemple.org/page-consultee
---
```

Règle : une information n'entre ici que vérifiée pour la version PU en cours, avec sa source. Le statut (à jour, à revérifier…) est calculé comme pour les fonctionnalités : voir `docs/tracabilite.md`.
