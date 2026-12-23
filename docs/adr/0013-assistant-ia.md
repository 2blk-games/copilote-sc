# 0013 · Assistant : la recherche d'abord, l'IA sur un clic avec la clé du joueur

Statut : acceptée (23 décembre 2026). Nate a demandé le 22 décembre « une IA branchée directement dans l'application », avec ses crédits API, « avec une partie au maximum déterministique à l'intérieur de l'app pour éviter de brûler des tokens pour rien », et l'API pour les tâches plus complexes, sur des sources vérifiées. La conception détaillée est dans le document « Assistant IA du Copilote : conception » ; les réglages par défaut ci-dessous sont ceux retenus le 23 décembre.

## Contexte

La plupart des questions d'un joueur ont leur réponse dans les paquets de données de l'app : où trouver un minerai, quelle touche fait quoi, quel contrat donne un plan, où réparer au plus près. Une IA qui y répondrait coûterait de l'argent, attendrait le réseau et pourrait se tromper sur un chiffre que l'app connaît exactement. À l'inverse, une question libre (« quel minerai est le plus rentable près de moi en ce moment ? ») demande de croiser des fiches et parfois des prix du jour, que l'app n'a pas.

## Décision

Quatre étages, du gratuit au payant, dans une seule palette ouverte par Ctrl+K :

1. **Recherche de fiches** (`packages/assistant`, TypeScript pur) : lieux, matériaux, plans, échanges Wikelo, commandes, objets et vaisseaux, en français ou en anglais, fautes de frappe tolérées. Aucun réseau.
2. **Questions reconnues** : une table de formes écrite à la main (« où trouver X », « quelle touche pour X », « plan X », « où réparer ») donne une réponse calculée sur le PC, triée par distance depuis le lieu du joueur.
3. **IA sur les données de l'app** : sur un clic, la question part à l'API Claude avec la clé du joueur. Claude dispose de cinq outils en lecture seule (`chercher`, `lire_fiche`, `ou_trouver_materiau`, `lieux_avec_service`, `etat_donnees`) exécutés par l'app sur ses paquets, sans rien de ce qui concerne le joueur.
4. **IA avec recherche web** : l'outil de recherche de l'API, limité aux sites de `donnees/sources-web.yaml` et à trois recherches par question.

Réglages par défaut, tous modifiables dans Paramètres :

- **Clic obligatoire.** Rien ne part sans un clic sur « Demander à l'IA » ; taper une question ne dépense rien.
- **Modèle** : Claude Haiku 5.5 (« Économe »), Sonnet 5.6 et Opus 5.6 au choix.
- **Plafond** : 5 $ par mois, 0,50 $ par question, six allers-retours au plus. Le coût estimé et le coût maximal de la question sont affichés avant, le coût réel après, avec le total du mois. Le coût maximal de chaque appel est réservé dans la dépense du mois avant l'envoi, puis remplacé par le coût réel ; si la réservation ne peut pas être écrite, rien ne part.
- **Pas de contexte de jeu envoyé** : ni position, ni vaisseau, ni solde, ni pseudo, ni touches réglées, ni rangs de réputation, ni journal, ni télémétrie. Partent la question (et les échanges précédents d'une suite), les consignes, la description et les résultats des outils, et les pages des sites autorisés si la recherche web est activée.
- **Pas de distances non plus** : « à 0 km » donne le lieu exact, et l'ordre ou le choix des dix lieux les plus proches trahit la région. Les outils de l'IA travaillent donc sur un contexte créé une fois, vidé de la position, des touches et des rangs (`creerOutilsIa` dans `packages/assistant`). Le moteur Rust retire encore, avant l'envoi, tout champ de distance ou de position et retrie la liste (`crates/ia/src/confidentialite.rs`). « Le plus proche de moi » reste une question de la recherche gratuite : Claude y renvoie le joueur.

Côté code :

- `crates/ia` : la boucle d'appel (crate officielle `anthropic`), les prix, le registre de dépense du mois, la liste des sites. Testée contre une API simulée.
- `app/src-tauri/src/ia_app.rs` : les commandes Tauri `ia_*`, réservées à la fenêtre principale (`commande_permise` dans `lib.rs`) : ni le HUD, ni le 2e écran, ni un panneau détaché ne peuvent poser une question ou toucher à la clé. La clé est lue et écrite dans le coffre de Windows (compte `cle-api-claude`), jamais dans la configuration ni dans les journaux, et elle ne revient jamais dans l'interface. Les outils sont exécutés par l'interface, qui possède l'index, par un aller-retour d'événements.
- `app/src/composants/Palette.svelte` et `ReglagesIa.svelte` : la palette et ses réglages.
- Les réponses de l'IA sont gardées sur le PC par question, patch et modèle : reposer la même question est gratuit.

## Pourquoi c'est compatible avec nos règles

- Licence du SDK CIG : la télémétrie reste sur le PC, elle n'entre dans aucune requête. L'IA n'a aucun outil qui agit sur le jeu ou sur les réglages ; elle ne fait que lire des fiches.
- Aucun secret dans le dépôt : chacun met sa propre clé, dans le coffre de Windows.
- Les valeurs de jeu viennent des paquets du patch, avec leur version ; les consignes demandent à Claude de citer l'origine de chaque chiffre et de ne pas répondre de mémoire.

## Écarté

- **Tout confier à l'IA** : plus cher, plus lent, et moins sûr que les données de l'app pour les questions courantes.
- **Un modèle local** : la carte graphique sert au jeu.
- **Envoyer l'état de la partie** pour de meilleures réponses : contraire à la règle sur la télémétrie tant que le joueur ne l'a pas choisi ; reste une option à ouvrir plus tard, coupée par défaut.

## Limites connues

- Aucun appel réel à l'API n'a été fait avant la livraison (pas de clé dans l'atelier) : la boucle est vérifiée contre une API simulée.
- L'IA ne sait pas répondre à « près de moi » : c'est le prix de la règle sur la télémétrie.
- La réponse arrive d'un bloc (les étapes s'affichent, pas le texte au fil de l'eau).
- Une question arrêtée ou en erreur peut être comptée dans le total du mois : si l'appel a pu être traité, donc facturé, sa réservation (le coût maximal, plus élevé que le coût réel) reste inscrite. Un refus net de l'API ou une connexion jamais établie n'ajoute rien. Le total peut donc dépasser un peu la facture. La limite de dépense de la Console Claude reste le garde-fou de dernier recours.
- Pas de repli automatique sur un autre modèle quand Claude refuse une question : l'app le dit et s'arrête.
- Objets, vaisseaux et boutiques viennent de l'encyclopédie (`@copilote/encyclopedie`, branchée par `Contexte.sources`). Les prix sont des relevés UEX : sans eux, « où acheter » ne liste que le butin et le dit.
- Les prix par modèle sont écrits dans `crates/ia/src/tarifs.rs` (lus le 22 décembre 2026) ; s'ils changent, le coût affiché sera faux jusqu'à la mise à jour de l'app.
