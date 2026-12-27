# Traçabilité par patch

Chaque chose qu'on construit (fonctionnalité, règle de lecture du Game.log, donnée, guide) dit pour quelle version du jeu elle a été vérifiée et de quoi elle dépend dans le jeu. À chaque patch, un script compare ce qui a changé dans le jeu avec ces dépendances et marque « à revérifier » uniquement ce qui est touché. Le statut est toujours calculé, jamais écrit à la main.

C'est le principe des catalogues de logiciels comme [Backstage](https://backstage.io/docs/next/features/software-catalog/descriptor-format) (un fichier de métadonnées par composant : cycle de vie, propriétaire, dépendances), appliqué à un jeu qui change tous les trois mois.

## 1. Les quatre objets suivis

| Objet | Où vit sa fiche | Champs de traçabilité |
| --- | --- | --- |
| Fonctionnalité | `fonctionnalite.yaml` dans le dossier du module (une entrée par fonctionnalité) | `cree_pour`, `verifie_pour`, `verifie_le`, `verifie_par`, `depend_de`, `tests`, `cycle` |
| Règle Game.log | `crates/gamelog/regles/*.yaml` | `vu_en` (versions où la ligne a été observée ; vide seulement avec `a_confirmer`, qui dit pourquoi), `exemple` (ligne réelle anonymisée), `verifie_pour` |
| Donnée de patch | Chaque enregistrement de `donnees/patchs/<version>/` | `source`, `lu_le`, `version_jeu`, `confiance` |
| Guide | En-tête de `connaissance/**/*.md` | `verifie_pour`, `verifie_le`, `sources`, `depend_de` |

## 2. Fiche d'une fonctionnalité

```yaml
# packages/trading/fonctionnalite.yaml
- id: trading.routes
  nom: Score des routes de trading
  cycle: stable            # experimental | stable | obsolete
  cree_pour: 5.0.0         # version du jeu quand elle a été écrite
  verifie_pour: 5.0.0      # dernière version du jeu où elle a été vérifiée
  verifie_le: 2026-12-21
  verifie_par: [tests, jeu] # tests = fixtures du patch ; jeu = essai réel noté dans la PR
  depend_de:
    telemetrie: [actor.state.uec_balance, actor.state.location]
    gamelog: [achat_marchandise, vente_marchandise]
    donnees: [marchandises, terminaux]
    sources: [uex]
  tests: [packages/trading/tests/routes.test.ts]
```

Les identifiants de `depend_de` sont des noms stables : chemins de champs du schéma de télémétrie, `id` des règles Game.log, types de paquet de données, `id` de `donnees/sources.yaml`.

## 3. Empreintes de patch

Pour chaque version du jeu, `outils/` produit `donnees/patchs/<version>/empreintes.json` : une empreinte (hash) par dépendance possible.

- **Télémétrie** : la liste des champs du `types.proto` du SDK correspondant, champ par champ.
- **Game.log** : pour chaque règle, le résultat de la règle sur les lignes réelles du patch (trouvée, format identique, format changé, absente).
- **Données** : le contenu de chaque type de paquet (vaisseaux, armes, marchandises…).
- **Sources** : la version du jeu que chaque source déclare couvrir.

Comparer les empreintes de deux versions donne la liste exacte des dépendances qui ont changé.

## 4. Statut calculé

| Statut | Règle |
| --- | --- |
| À jour | `verifie_pour` = version du jeu en cours |
| À revérifier, ciblé | au moins une dépendance de `depend_de` a changé d'empreinte depuis `verifie_pour` |
| À revérifier, général | nouvelle version majeure ou mineure (x.Y) depuis `verifie_pour`, même sans changement détecté |
| Probablement bon | simple correctif (x.y.Z) et aucune dépendance changée |
| Cassé | un test de la fonctionnalité échoue sur les fixtures du nouveau patch |
| Obsolète | `cycle: obsolete` : masquée dans l'app, gardée pour l'historique |

Revérifier = une PR qui passe `verifie_pour` à la nouvelle version et `verifie_le` à la date, et qui dit comment (tests sur fixtures du patch, essai en jeu, ou les deux). L'historique Git de la fiche donne toute la traçabilité.

## 5. Où on le voit

- **Dans le dépôt** : `docs/etat-patch.md`, régénéré par la CI, un tableau de toutes les fonctionnalités, règles, guides et types de données avec leur statut.
- **À chaque patch** : le script ouvre une issue GitHub « Vérification 5.1.0 » avec une case à cocher par objet à revérifier, et le label `patch:5.1.0` suit les PR qui la traitent. Une étiquette Git `jeu-5.1.0` marque le commit où tout est revérifié.
- **Dans l'app, fait** : le contrôle après une mise à jour du jeu (ADR 0025), par composant, dans Paramètres › Après une mise à jour.
- **Dans l'app, prévu** : une page « État par patch » et un badge discret sur chaque écran dont la fonctionnalité est à revérifier ; un guide à revérifier porte un bandeau.
- **Dans `CHANGELOG.md`** : chaque version de l'app indique pour quelle version du jeu elle a été validée.

## 6. Contrôles de la CI

- Échec si un module n'a pas de `fonctionnalite.yaml`, si une fiche ne respecte pas `donnees/schemas/fonctionnalite.schema.json`, ou si un `depend_de` cite un identifiant inconnu.
- Avertissement (pas d'échec) si une PR modifie le code d'une fonctionnalité sans toucher sa fiche.
