# Routine à chaque nouvelle version du jeu

À dérouler à chaque patch (majeur ou mineur) et à chaque nouvelle version du SDK CIG.

1. **Détection** : l'app repère toute nouvelle version, correctifs compris, par le numéro exact de `build_manifest.id`, et contrôle ses composants (ADR 0025, Paramètres › Après une mise à jour). Commencer par lire ce contrôle : il dit si les fiches ont changé et ce qui ne répond plus. Si les fiches n'ont pas changé, sauter l'étape 2 et ajouter la version à `verifiees` dans `constructions.json`.
2. **Données** : lancer (ou attendre) le workflow `donnees.yml`. Il ouvre une PR avec le nouveau paquet et un rapport de diff : vaisseaux, armes, boucliers, composants, prix, actions de binding ajoutés, supprimés, modifiés.
   Mettre à jour `constructions.json` : version exacte et empreintes SHA-256 des fichiers lus.
   Graphismes : extraire `sys_spec_*.cfg` de `Data.p4k` et lancer `python3 atelier/graphismes/comparer_sys_spec.py <dossier>`. Sans différence, ajouter la version à `constructions` dans `graphismes.json` ; sinon relire les niveaux qui ont changé.
   Températures : relancer `atelier/climats/extraire_climats.py`, puis comparer quelques valeurs avec celles relevées en jeu.
   Radar de minage : relancer `atelier/minage/extraire_signatures.py`.
   Bugs connus : repartir de la page de CIG du nouveau patch pour `bugs-connus.json` ; après un correctif, marquer `corrige_le` et mettre à jour `page_du` et `lu_le`.
   Hangars exécutifs : revoir la durée du cycle et le point de départ de `hangars-executifs.json` ; dans le doute, retirer le fichier du paquet.
3. **Sources en retard** : noter dans la PR chaque source encore sur l'ancienne version (champ `version_jeu`), avec la date du constat.
4. **SDK CIG** : `sdk-cig.yml` signale une nouvelle release de `cig-oss/starcitizen-sdk`. Mettre à jour la dépendance, relire `SCHEMAS.md` (passage éventuel en `v2`), relancer les tests sur les enregistrements de télémétrie.
5. **Game.log** : rejouer les fixtures ; ajouter des extraits du nouveau patch (anonymisés) pour toute ligne nouvelle ou changée.
6. **Bindings** : comparer la liste des actions du nouveau paquet à l'ancienne ; le module HOSAS liste les binds de Nate touchés.
7. **Traductions** : relancer `outils/traductions/mesurer.py` sur le nouveau texte anglais, mettre à jour `crates/traduction/catalogue.yaml` (mesures, traduction conseillée), puis `cargo test -p traduction -- --ignored` pour vérifier les téléchargements.
8. **Traçabilité** : produire `empreintes.json` du nouveau patch, lancer le calcul des statuts (voir `tracabilite.md`) ; il ouvre l'issue « Vérification <version> ». Revérifier chaque objet coché, dans des PR au label `patch:<version>`, en passant `verifie_pour` et `verifie_le` à jour. Poser l'étiquette `jeu-<version>` quand l'issue est close.
9. **Fusion** : Nate fusionne ; l'app reçoit le paquet par sa mise à jour normale.

Test d'acceptation : le passage 4.10.3 → 5.0.0, rejoué en phase 1.
