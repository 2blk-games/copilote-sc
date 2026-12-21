# Base de connaissance

Guides rédigés (missions, Wikelo, crafting, minage), un fichier Markdown par sujet. En-tête obligatoire :

```yaml
---
titre: Missions Wikelo
valide_pour: ">=5.0.0 <5.1.0"
verifie_le: 2026-12-21
sources:
  - https://exemple.org/page-consultee
---
```

Règle : une information n'entre ici que vérifiée pour la version PU en cours, avec sa source. Une fiche dont `valide_pour` ne couvre plus le jeu est affichée « à revérifier » dans l'app.
