# Architecture de Copilote SC 2

> Document vivant de conception. Version d'origine (21 décembre 2026) : le Claude Doc « Copilote SC 2 : conception de l'app compagnon ». Ce fichier fait foi pour la suite : toute PR qui change un choix met cette page à jour.

## En bref

La nouvelle app compagnon sera une application de bureau Windows en Tauri 2 (Rust + interface web), installée localement, sans serveur ni compte. Ce choix suit CIG : depuis la 5.0, le SDK officiel de télémétrie est écrit en Rust et son application d’exemple est elle-même une app Tauri 2.

- **Format** : app de bureau Tauri 2. La page HTML actuelle ne peut ni parler gRPC, ni lire et écrire librement les fichiers du jeu.
- **Trois entrées côté PC** : la télémétrie officielle (solde, mission suivie, position, juridiction, quantum, vaisseau), le Game.log (achats, ventes, kiosques, sauts) et les fichiers de profil (bindings, mot de passe de télémétrie).
- **Un journal d’événements unique** en SQLite local : chaque tracker (transactions, missions, sessions, minage) est une vue calculée sur ce journal.
- **Des modules indépendants** branchés sur ce cœur : trading (repris de la page actuelle), minage, missions et réputation, guides (Wikelo, crafting), vaisseaux et équipement, mappings HOSAS.
- **Des données de jeu versionnées par patch** : chaque valeur porte sa source, sa date et la version du jeu. Quand le jeu change de version, l’app le voit et signale ce qui est à revérifier.
- **Un dépôt GitHub unique** avec la doc d’architecture, des décisions écrites (ADR) et une routine de patch outillée par GitHub Actions.

## Ce que la 5.0 change : la télémétrie officielle

CIG publie depuis la 5.0 (sortie LIVE le 18 décembre 2026) un SDK officiel qui lit en direct l’état de notre propre client de jeu. Il est sur GitHub dans l’organisation [cig-oss](https://github.com/cig-oss) : [starcitizen-sdk](https://github.com/cig-oss/starcitizen-sdk) (schémas, crates Rust, Telemetry Viewer en Tauri 2) et [sc-stardeck-plugin](https://github.com/cig-oss/sc-stardeck-plugin) (plugin Stream Deck en Rust). Doc officielle : [developers.robertsspaceindustries.com](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/).

- **Transport** : service gRPC `GameTelemetryService` sur `127.0.0.1:2942`, environ 20 images par seconde, mot de passe obligatoire (`authorization: Bearer <passphrase>`).
- **Activation** : Options > Comms, FOIP, VR & Head Tracking > Game Telemetry, ou `server.game.telemetry.enabled = 1` dans `user.cfg`. Le mot de passe est enregistré dans `Profiles\default\attributes.xml` (attribut `GameTelemetryPassphrase`), à côté d’`actionmaps.xml` : StarDeck le lit tout seul, nous ferons pareil.
- **Ce qu’on reçoit pour le joueur** : solde aUEC (`uec_balance`), position complète (système, planète, lune, lieu), juridiction et zone d’armistice, CrimeStat, pseudo, mission suivie (identifiant, titre, donneur, objectif en cours, objectifs faits/total, échéance), vitaux et environnement.
- **Pour le vaisseau** : vol, énergie, boucliers, portes, mode maître, quantum (destination, temps restant, distance restante), armes, contre-mesures, tourelle.
- **Événements** : apparition, mort, à terre, réapparition, entrée et sortie de siège.
- **Actions** : `ListTriggerableActions` puis `TriggerGameAction` (193 actions dans la liste StarDeck : lumières, mobiGlas, casque…), seulement si le joueur active « Game Telemetry Actions ».
- **Ce qui manque** : pas de transactions, pas de réputation, pas d’inventaire, pas de stock de kiosque. Le Game.log reste donc indispensable pour les achats et ventes.
- **Stabilité** : le schéma `sc.game.telemetry.v1` peut gagner des champs à chaque patch ; une rupture passera en `v2`. Un SDK sort par version du jeu.

Deux vieux problèmes de la page actuelle se règlent : le solde n’a plus à être saisi à la main, et le lieu exact ne dépend plus des codes du Game.log. Le suivi des missions devient possible pour la mission suivie (une seule à la fois).

## Format de l’app : Tauri 2

Tauri 2 l’emporte parce qu’il réutilise directement le SDK officiel en Rust, reste léger à côté du jeu et garde une interface web, donc la logique de la page actuelle se reprend.

| Critère | Tauri 2 (retenu) | Electron | Page HTML actuelle |
| --- | --- | --- | --- |
| Télémétrie gRPC | Crates officielles CIG, sans adaptation | Client gRPC Node à maintenir soi-même | Impossible (pas de gRPC dans un navigateur) |
| Fichiers du jeu (Game.log, actionmaps, user.cfg) | Lecture et écriture libres, surveillance de fichiers | Libres | Chrome seulement, autorisation à redonner |
| Mémoire à côté du jeu | Environ 50 à 100 Mo (WebView2 de Windows) | Environ 200 à 400 Mo (Chromium embarqué) | Un onglet de Chrome |
| Fenêtre 2e écran, toujours au premier plan, icône de barre des tâches | Oui | Oui | Non |
| Mise à jour de l’app | Updater intégré via GitHub Releases | Idem | Copier le fichier |
| Référence existante | Telemetry Viewer de CIG (Tauri 2, Rust, TypeScript, Vite) | Aucune | Copilote SC v1 |

Pile retenue :

- **Côté Rust** (le « moteur ») : télémétrie, lecture en continu du Game.log, fichiers du jeu, base SQLite, appels aux API externes avec cache. Tout ce qui tourne en fond vit ici, même fenêtre fermée.
- **Côté interface** : TypeScript + Svelte 5 + Vite. Svelte encaisse bien 20 mises à jour par seconde sans ramer sur un 2e écran.
- **Calculs métier** (score de routes, modèle de temps, prix prudents) : en TypeScript pur, sans dépendre de l’interface, testés avec Vitest. C’est là que le code de la page actuelle est porté presque tel quel.
- **Windows d’abord** : le jeu ne tourne que sous Windows, inutile de viser autre chose.

## Architecture d’ensemble

```mermaid
flowchart TB
  subgraph PC["Sur ton PC"]
    T["Télémétrie gRPC<br/>solde, lieu, mission, vaisseau"]
    L["Game.log<br/>achats, ventes, missions, sauts, version"]
    F["Fichiers de profil<br/>actionmaps.xml, attributes.xml, user.cfg"]
  end
  W["Sources en ligne<br/>UEX, Star Citizen Wiki API, sources communautaires"]
  M["Moteur Rust<br/>connecteurs, cache et limites des API, surveillance des fichiers"]
  J[("Journal d'événements (SQLite)<br/>les trackers sont des vues calculées dessus")]
  P[("Données du patch (ex. 5.0.0)<br/>chaque valeur : source, date, version")]
  subgraph MOD["Modules indépendants, un dossier chacun"]
    m1[Tableau de bord] --- m2[Livre de comptes] --- m3[Trading] --- m4[Missions]
    m5[Guides] --- m6[Mappings HOSAS] --- m7[Minage] --- m8[Vaisseaux]
  end
  UI["Interface Svelte<br/>fenêtre principale, tableau de bord 2e écran, HUD sur le jeu (option)"]
  T --> M
  L --> M
  F --> M
  W --> M
  M --> J
  M --> P
  J --> MOD
  P --> MOD
  MOD --> UI
```

Les connecteurs transforment ce qu’ils lisent en événements datés ; les modules lisent ces événements et les données du patch, jamais les fichiers du jeu ni les autres modules. Seuls deux chemins vont dans l’autre sens, toujours sur un clic de ta part : une action envoyée au jeu par la télémétrie, et un nouveau layout de bindings écrit jeu fermé.

## Entrées côté PC et assistant de configuration

L’app lit trois sources sur ton PC et les fusionne en un seul flux d’événements datés. Chaque source a son « connecteur », qui peut tomber sans casser les autres.

| Connecteur | Ce qu’il apporte | Quand il sert |
| --- | --- | --- |
| Télémétrie (gRPC) | Solde, lieu, juridiction, mission suivie, quantum, vaisseau, événements de vie | Jeu lancé et télémétrie activée |
| Game.log | Achats et ventes de marchandises, achats en boutique, missions acceptées et terminées (ou abandonnées), plans de craft reçus, kiosques, sauts quantum, vaisseau piloté, version du jeu | Toujours, y compris relecture des anciens journaux (`logbackups`) |
| Fichiers de profil | `actionmaps.xml` et layouts exportés, `attributes.xml` (mot de passe télémétrie, FOIP et suivi de la tête, graphismes), `user.cfg` | Au démarrage et quand le fichier change |

Quand télémétrie et Game.log disent la même chose (un lieu, un saut), la télémétrie gagne ; le Game.log sert de secours quand elle est coupée.

### Assistant au premier lancement

1. **Dossier du jeu** : détection automatique (processus en cours, emplacements habituels), sinon sélection manuelle. Chez toi : `D:\Jeux\Roberts Space Industries\StarCitizen`.
2. **Canal** : LIVE, PTU ou les deux. Chaque canal a ses propres données et son propre journal.
3. **Game.log** : vérification qu’il existe, lecture de la version du jeu, proposition d’importer l’historique de `logbackups` (tes runs depuis décembre).
4. **Télémétrie** : explication en clair, puis au choix « je l’active dans le menu du jeu » ou « ajoute les lignes à `user.cfg` pour moi » (avec sauvegarde du fichier). Mot de passe lu dans `attributes.xml`, ou collé à la main. Test de connexion.
5. **Actions vers le jeu** : désactivées par défaut ; à activer seulement si tu veux des boutons qui pilotent le jeu.
6. **Dossier de données de l’app** : celui de l’app dans le profil Windows par défaut (l’ancien `D:\Jeux\Copilote SC\` est repris s’il existe, ADR 0036). Il contiendra la base, les sauvegardes et un export lisible par Claude.
7. **Profil joueur** : vaisseaux possédés, vaisseau de cargo par défaut (Hermes 288 SCU), règles de risque (Stanton par défaut, Pyro et Nyx exclus sauf gros rendement pour une mise faible), mise maximale.
8. **Sources en ligne** : liste des services contactés (UEX, Star Citizen Wiki…) avec un interrupteur par source, et jeton UEX facultatif.

Tous ces réglages restent modifiables dans un écran Paramètres, et l’assistant se relance seul si le dossier du jeu bouge ou si un nouveau canal apparaît.

## Modules fonctionnels

Chaque module est un dossier à part qui lit le journal d’événements et les données de jeu, et n’appelle jamais un autre module directement. On peut en ajouter, en couper ou en réécrire un sans toucher aux autres.

| Module | Ce qu’il fait | Entrées utilisées | Phase |
| --- | --- | --- | --- |
| Tableau de bord | Fenêtre 2e écran : lieu, solde, mission suivie, quantum, alertes (juridiction, CrimeStat, oxygène) | Télémétrie | 1 |
| Livre de comptes | Chaque achat, vente, récompense et dépense ; profit par session, par run, par activité ; aUEC/h réels | Game.log + variations du solde télémétrie | 1 |
| Trading | Routes, soute mixte, enchaînements, prix prudents, modèle de temps (portés de la page actuelle) | UEX + livre de comptes | 1 |
| Missions et réputation | Historique de toutes les missions (acceptée, objectifs, fin ou abandon lus dans le Game.log), récompense déduite de l’écart de solde autour de la fin, fiches par donneur et par guilde | Télémétrie + fiches de connaissance | 2 |
| Guides | Fiches propres et datées : Wikelo, crafting, chaînes de missions, avec étapes à cocher et liens vers les ressources | Base de connaissance du dépôt | 2 |
| Mappings HOSAS | Lecture, visualisation et modification des bindings SOL-R 2 (détail plus bas) | Fichiers de profil + données de patch | 2 |
| Minage | Quoi miner et où, raffineries, où revendre ; minage à pied, ROC, vaisseau | Données de patch + UEX + sources minage | 3 |
| Vaisseaux et équipement | Flotte, fiches, comparateur, équipement conseillé, où acheter les composants | Données de patch + UEX | 3 |
| Traduction FR | Installe et met à jour une traduction française communautaire du jeu | Fichiers du jeu + source de traduction | 4 |
| Export pour Claude | Écrit un résumé lisible (JSON et Markdown) des sessions dans le dossier de l’app, pour que je puisse analyser tes runs | Journal | 1 |

Les onglets de Stelliverse (l’app que tu appelles Steadyverse) que tu utilises sont tous couverts : traduction, missions, vaisseaux, minage, où revendre, lien UEX. Son code est fermé, on n’en reprend que les idées. En revanche on peut reprendre du code ou des règles de projets ouverts : Quantum Wake (Apache 2.0) pour les règles de lecture du Game.log 5.0, Nexus (MIT) pour fusionner des contrats en tournée, Wikelo Planer (BSD-3) pour le planificateur Wikelo, Joystick Diagrams et Star Controls comme modèles pour l’affichage des bindings.

## Second écran et HUD sur le jeu

Le 2e écran est la vue principale de l’app ; le HUD sur le jeu est une petite fenêtre à part, optionnelle, conçue pour ne presque rien coûter. Pas de Stream Deck pour l’instant : l’API d’actions le permettrait plus tard, et CIG publie déjà son propre plugin.

### Tableau de bord 2e écran

- Une fenêtre détachable, plein écran sur l’écran 2, thème sombre, gros caractères lisibles à un mètre.
- Identité visuelle « Verrière » ([ADR 0011](adr/0011-identite-verriere.md), qui remplace « Laiton ») : fond bleu nuit, tuiles en verre sombre à fine bordure, un seul accent bleu glacier et trois couleurs d'état (vert, ambre, rouge), une seule police (Archivo). Une tuile porte une mesure : grand chiffre, unité, barre, mot d'état. Les couleurs et les formes des contrôles ont une seule source, `packages/ui/src/styles/`. L'accent peut suivre la marque du vaisseau, coupé d'origine ([ADR 0041](adr/0041-couleur-selon-la-marque.md), `app/src/lib/couleurs.ts`) : un écran écrit donc `var(--c-accent)` ou `rgba(var(--rvb-accent), …)`, jamais la valeur.
- Quatre tuiles fixes au plus : lieu et juridiction, mission suivie et objectif en cours, quantum (destination, temps restant), solde et gain de la session.
- Un panneau qui change selon ce que tu fais, détecté par la télémétrie (siège, mode opérateur) : trading (route en cours, où vendre), minage, mission, à pied.
- **Partager** : un bouton produit une image ou un résumé de session (route, profit, durée) à coller dans Discord. Un téléphone ou une tablette peut servir de panneau tactile par le réseau local ([ADR 0020](adr/0020-panneau-sur-telephone.md)), mais c’est désactivé par défaut : la licence CIG demande de garder la télémétrie sur ton PC et tes périphériques, et interdit de la diffuser à d’autres joueurs.

### HUD sur le jeu

- **Condition** : le jeu doit être en mode « Borderless Windowed » (fenêtre sans bordure). En plein écran exclusif, aucune fenêtre ne peut se superposer au jeu. Quantum Wake, qui a un HUD du même genre, pose la même condition ([README](https://github.com/peans99/QuantumWake)).
- **Fenêtre** : transparente, toujours au premier plan, traversée par la souris (tes clics vont au jeu), absente de la barre des tâches. Un raccourci clavier l’affiche ou la masque, un autre la réduit à une bande de deux ou trois lignes.
- **Jamais dans le jeu** : aucune injection dans le rendu du jeu (pas de hook DirectX), seulement une fenêtre Windows posée par-dessus. C’est la seule façon sûre vis-à-vis de l’anti-triche et de la licence.
- **Contenu** : un à trois éléments que tu choisis (temps restant du quantum, objectif de mission, alerte de juridiction, CrimeStat ou armistice, oxygène). Une alerte qui clignote reste une seule alerte pendant deux secondes au lieu de s’allumer et s’éteindre.
- **Masquage automatique** : quand le jeu n’est pas au premier plan, et pendant les menus et le mobiGlas (état donné par la télémétrie).

### Budget de performance du HUD

- Le moteur Rust reçoit la télémétrie à 20 images par seconde, mais n’envoie au HUD que ce qui a changé, au plus 4 fois par seconde. Rien ne change, rien n’est redessiné.
- Pas d’animation continue, pas d’ombre ni de flou (coûteux sur une fenêtre transparente), police système, une seule petite vue web.
- Objectif à vérifier sur ton PC : moins de 1 % de processeur et aucune baisse d’images par seconde mesurable. On le mesure avec l’option « Game Telemetry Debug Info », qui ajoute les statistiques de performance du jeu à chaque image, HUD allumé puis éteint.
- Si la vue web transparente coûte trop, plan B : un HUD dessiné directement en Rust, sans navigateur. Le module HUD est isolé pour permettre ce remplacement sans toucher au reste.

## Données versionnées par patch

Toute valeur de jeu que l’app affiche dit d’où elle vient, quand elle a été lue et pour quelle version du jeu elle vaut. C’est ce qui permet de suivre un rééquilibrage tous les trois mois sans tout réécrire.

| Type de donnée | Exemples | Où elle vit | Rafraîchissement |
| --- | --- | --- | --- |
| Valeurs fixes d’un patch | Vaisseaux, armes, boucliers, composants, lieux, actions de binding | Paquet `donnees/patchs/<version>/` dans le dépôt | À chaque patch, par PR |
| Valeurs vivantes | Prix, stocks, routes UEX | Cache local de l’app, avec âge affiché | En direct (UEX : cache 30 min) |
| Connaissance rédigée | Guide Wikelo, crafting, chaînes de missions, conseils | `connaissance/*.md`, avec `verifie_pour`, `verifie_le`, sources et dépendances | Revue à chaque patch |
| Tes données | Achats, ventes, missions, sessions, bindings | Journal SQLite sur ton PC | En continu |

```mermaid
flowchart LR
  S["Sources externes<br/>UEX, Star Citizen Wiki,<br/>données communautaires, notes de patch"] --> A["Adaptateurs<br/>un par source, validation du schéma,<br/>source et date ajoutées"]
  A --> PR["PR sur GitHub<br/>nouveau paquet + rapport de diff"]
  PR --> PQ[("Paquet du patch<br/>donnees/patchs/5.0.0/<br/>figé une fois publié")]
  PQ --> APP["App Copilote SC<br/>charge le paquet de la version en cours"]
  V["Version du jeu<br/>lue dans le Game.log"] --> APP
```

Chaque enregistrement d’un paquet porte quatre champs : `source`, `lu_le`, `version_jeu`, `confiance`. Quand deux sources se contredisent, le paquet garde les deux et l’app montre l’écart au lieu de choisir en silence. Une source qui ferme ne casse rien : son adaptateur passe en panne, la dernière valeur reste affichée avec sa date.

Limite constatée le 21 décembre : l’API Star Citizen Wiki est encore en 4.10.3, trois jours après la sortie de la 5.0, et aucune source de missions ou de crafting n’a d’API. Le paquet 5.0.0 ne pourra donc pas être complet tout de suite. Pour combler ce retard, le dossier `outils/` peut accueillir un extracteur local des fichiers du jeu (`Data.p4k`, avec unp4k ou StarBreaker, sous licence MIT), lancé à la main sur ton PC, dont la sortie passe par la même PR et le même rapport de diff.

## Navigation (v0.10, 23 décembre 2026)

Douze écrans en quatre groupes (ADR 0014) : **En jeu** (Lancement, Tableau de bord, Missions, Session avec le Journal), **Métiers** (Trading avec les Livraisons par trajet, Minage avec le minage à pied et au ROC, Plans), **Vaisseau** (Hangar, Commandes), **Savoir** (Carte, Encyclopédie), puis Paramètres (avec la Traduction du jeu). Un écran ouvre une vue par `aller(module, vue)` (`app/src/lib/navigation.svelte.ts`) ; les anciens noms (`journal`, `traduction`, `livraisons`) y sont renvoyés. Les marges d'une page sont des jetons (`--page-haut`, `--page-cote`, `--page-bas`, `--tuile-marge`) : une page ne les écrit plus en dur.

### Règles de finition de l'interface (24 décembre 2026)

Dans l'identité Verrière (ADR 0011), sans la changer :

- **Un seul aplat glacier par écran** : le bouton principal. Un onglet ou un filtre choisi s'éclaire (teinte, texte clair, seuil lumineux, `Onglets.svelte`) sans aplat.
- **Le voyant** : un trait lumineux dit ce qui est actif ou en marche. Glacier à gauche de l'écran ouvert dans le menu et de la page ouverte sur le téléphone, glacier sous l'onglet choisi, vert à gauche d'une touche du téléphone dont le jeu dit qu'elle est en marche.
- **Téléphone, verrou des actions** (ADR 0006, inchangé) : il se montre une fois, sur sa case. Fermé, les touches sont à plat ; ouvert, elles prennent leur relief (`app/src/telephone/Touche.svelte`).
- **Téléphone, libellés du jeu** : jamais coupés. La touche grandit (`Touche` avec `entier`), et `grouperActions` (`app/src/lib/actions.ts`) réunit les variantes d'une même fonction en un bloc, en coupant le libellé là où le jeu met lui-même « : », une parenthèse, ON/OFF ou un numéro. La tournée `outils/apercu/telephone.mjs` passe toutes les familles avec la vraie liste d'actions du patch et signale tout texte coupé.
- **Écran vide** : classe `.c-ecran-vide` (titre court, puis ce qu'il faut faire), au milieu de la place libre et sans carte. `.c-vide` reste pour une ligne vide dans une liste.
- **Nombres** : `formatNombre` écrit le vrai signe moins (U+2212) ; les champs de saisie relisent des montants positifs.
- **Mouvement** : un fondu de 0,16 s à l'arrivée d'un écran, 0,2 s sur le téléphone, coupé si le système demande moins de mouvement. Rien d'autre ne bouge seul.

Complétées le 27 décembre 2026 :

- **Bouton second** : `button.second` (teinte glacier, cadre fin) pour une action qui compte sans être celle de l'écran. Au Trading, seul le départ du goût du risque choisi est plein ; les deux autres départs et « Prendre cette route » sont seconds.
- **Sélection dans une liste** : une ligne choisie prend la teinte glacier et le voyant à gauche (`.ligne.choisie`, familles du Tableau › Actions) ; une carte choisie prend un cadre glacier. Jamais d'aplat.
- **Liste qui défile** : classes `.c-defile`, `.c-defile-bas` (tableau à en-tête collé) et `.c-defile-ligne` (rangée qui défile de côté) dans `packages/ui/src/styles/base.css`. Le bord se fond là où il reste à lire, d'après la position de défilement (`animation-timeline: scroll()`), sans mouvement propre. À poser sur une zone sans cadre, jamais sur une vitre ni sur la page entière. Sur le téléphone, où les barres sont cachées, c'est le seul signe qu'une liste continue.
- **Donnée absente dans un tableau** : un tiret en `.c-absent`, la phrase en bulle (`title`), jamais répétée à chaque ligne. Une valeur courte (rôle, genre, lieu) porte `.fixe` et ne se replie pas.
- **Navigation** (`app/src/lib/navigation.svelte.ts`) : la vue ouverte de chaque module est gardée dans le stockage local (`copilote.nav.v1`) et relue par `vueDe`, qui écarte une vue disparue. L'écran d'ouverture reste le tableau de bord. Le fil des écrans visités (`app/src/lib/historique.ts`) sert le retour et l'avance : boutons de côté de la souris, Alt + flèche. Changer d'écran ou de vue ramène la page en haut.
- **Clavier** : flèches gauche et droite, Début, Fin dans une rangée d'onglets (`Onglets.svelte`) ; flèches haut et bas, Début, Fin dans une liste de choix, par l'attache `fleches` de `@copilote/ui` (`<ul {@attach fleches}>`). Le choix suit le curseur. L'accueil de la recherche rappelle ces touches.
- **Texte coupé** : `direTexteEntier` (`app/src/lib/texte-entier.ts`, lancé par `main.ts` hors HUD) donne en bulle le texte complet de tout élément réellement coupé (points de suspension ou nombre de lignes limité) que la souris survole. Un `title` écrit à la main n'est jamais remplacé. Sur le téléphone, la règle reste de ne rien couper.
- **Barre d'enregistrement** : elle ne se colle au bas de l'écran que s'il y a des changements en attente (Graphismes, Webcam et tête).
- **Bouton second, suite** : « Régler cette étape » (Lancement) et « Corriger » (Webcam et tête) sont seconds, le plein restant à « Préparer et lancer » et à « Enregistrer dans le jeu ».

## Module mappings HOSAS SOL-R 2

Le module lit tes bindings réels, les montre sur tes deux SOL-R 2 modélisés en volume par l'app (ADR 0014 : on tourne le stick à la souris, chaque commande est une pièce cliquable) et propose des corrections, sans jamais écrire dans le jeu pendant qu’il tourne. Ton installation actuelle est la base : preset Subliminal « \[4.8.1\]\[LIVE\]\[ENH\] TM SOL-R 2 », Joystick Gremlin R15, vJoy 1 = stick gauche, vJoy 2 = stick droit.

Ce qu’il lit :

- `user\client\0\Profiles\default\actionmaps.xml` : les bindings actifs du jeu.
- Les layouts exportés dans `user\client\0\controls\mappings\` : celui du preset et les tiens.
- Le profil Joystick Gremlin du preset (XML) : quels boutons physiques deviennent quels boutons vJoy, selon le mode (SCM, Nav, Modifier). Lecture seule au début.
- La liste complète des actions du jeu pour le patch en cours (paquet de données), pour afficher les noms lisibles et repérer les actions non assignées.

Ce qu’il montre :

- Un schéma des deux manches : chaque bouton avec son action, par mode Gremlin et par contexte du jeu (vol, à pied, véhicule au sol, minage, tourelle).
- Les conflits (deux actions sur le même bouton dans le même contexte), les actions importantes sans touche, les axes inversés.
- L’écart entre tes bindings et le preset, et l’écart entre deux patchs.

Ce qu’il propose, toujours en aperçu avant d’écrire :

- Des corrections prêtes à appliquer, par exemple tes soucis du ROC : inversion « avancer/reculer » véhicules au sol pour vJoy 1, souris réassignée au bras et à la vue libre.
- Le résultat est écrit comme un nouveau layout dans `controls\mappings\` (que tu charges dans le jeu via Options > Contrôles), avec sauvegarde de l’ancien. Jamais d’écriture pendant que le jeu tourne.
- Une alerte à chaque patch : la 5.0 a supprimé cinq bindings de tourelle et les doublons de la liste, et fait basculer les modes opérateur au relâchement de la touche. Le module dira lesquels de tes binds sont touchés.

Point d’attention : la page Subliminal du preset SOL-R 2 indique encore la version 4.8.0 de mai 2026 et Joystick Gremlin R14 ou plus. Un layout pour la 5.0 n’est peut-être pas encore sorti ([page du preset](https://subs-curated-bindings.github.io/docs/joysticks/tm-sol-r-2/)). Le module servira justement à combler l’écart en attendant.

Écriture dans le profil Gremlin : plus tard, et seulement si la lecture et l’aperçu sont fiables.

## Règles CIG à respecter

Le SDK est sous la licence « Star Citizen Developer Terms » : usage gratuit et non commercial, ce qui colle à une app perso. Ses sections 4 et 5 deviennent des règles de conception ([LICENSE](https://github.com/cig-oss/starcitizen-sdk/blob/main/LICENSE)). Ses sections 1, 3 et 4 demandent aussi de joindre la licence à chaque exemplaire et de dire, avant l'installation, ce que fait l'app, ses limites, ses données et un contact : c'est la page montrée par l'installeur ([ADR 0038](adr/0038-licence-et-notice-avant-installation.md)).

- **Le joueur déclenche chaque action.** Un bouton de l’app peut envoyer une action au jeu, mais une mise à jour automatique de l’affichage ne doit jamais en déclencher. Donc : aucune automatisation, aucune macro, aucun bot.
- **La télémétrie reste sur ton PC.** Pas d’envoi vers un serveur, pas de base en ligne de type Supabase pour ces données. La base SQLite locale est conforme ; les appels sortants vers UEX ou le Wiki ne contiennent que des requêtes de prix et de données publiques.
- **Aucune donnée** d’autres joueurs, rien de regroupé entre joueurs. Les données de jeu viennent d’abord de sources communautaires publiées ; une extraction locale des fichiers du jeu reste un outil à part, hors de l’app connectée (voir la question ouverte en fin de document).
- **Expliquer avant d’installer** : l’assistant dit ce que l’app lit, ce qu’elle stocke, ce qui sort du PC. Une page « Données et confidentialité » le répète.
- **Nom et marques** : l’app ne s’appelle pas « Star Citizen » ni « SDK », et se dit non officielle. « Copilote SC » convient. Les visuels du dossier `assets` de CIG ne sont pas repris.
- **Mot de passe de télémétrie** : jamais dans le dépôt, jamais dans les journaux de l’app ; stocké dans le coffre de Windows.

L’export pour Claude reste un fichier local dans ton dossier ; c’est toi qui décides de me le faire lire.

### État de la phase 0 (21 décembre 2026)

Livré sur la branche `claude/project-thread-gkf38c` : crates `gamelog`, `journal`, `telemetrie` ; app Tauri avec moteur en fond, assistant, tableau de bord 4 tuiles et fenêtre 2e écran, écran Journal ; `packages/domaine` (type `EtatDirect`, miroir de `app/src-tauri/src/etat.rs`) et `packages/trading` (moteur de routes v1 porté). Pas encore faits : crates `fichiers-jeu` et `sources`, export pour Claude, HUD. Écart assumé : l'écran Trading affiche encore la page v1 dans un cadre ; il passera sur `@copilote/trading` en phase 1.

### État de la v0.2 (21 décembre 2026)

Idées reprises de l'analyse de Spooner Systems (idées seulement, aucun code ni visuel repris) :

- **Écrans en onglets** : Général, Vol, À pied, Minage, Trading, Carte, Actions, dans une barre en haut du tableau de bord. Un écran (`app/src/lib/ecrans.ts`) se décrit par un bandeau en haut, une pièce au centre, des tuiles à gauche et à droite, une rangée en bas ; l'écran Vol remplit la fenêtre. L'onglet suit la situation donnée par la télémétrie (à pied ou EVA → À pied ; pilote, tourelle, équipage → Vol), désactivable. Un choix à la main tient jusqu'au prochain changement de situation.
- **Panneaux** : chaque panneau (lieu, mission, quantum, solde, vaisseau, hologramme, instruments de vol, coque et boucliers, armes, leurres, énergie, commandes, journal, vitaux, actions) est une vue indépendante qui lit `EtatDirect`. On peut le masquer sur un écran (les autres prennent la place) ou le détacher dans sa propre fenêtre. Préférences d'affichage dans le stockage local de la vue web, partagées entre fenêtres.
- **Fenêtres sans focus** : le 2e écran et les panneaux détachés sont créés `focusable(false)` (WS_EX_NOACTIVATE sous Windows) : cliquer dedans laisse le jeu au premier plan. Un bouton « Clavier » rend le focus possible le temps de taper.
- **Échelle** : l'interface est dessinée pour 1600 × 900. `app/src/lib/echelle.ts` applique un `zoom` à la racine selon la taille de la fenêtre (entre 0,8 et 2,5 ; un panneau détaché ne descend pas sous 1) et publie `--echelle` et `--vh` ; dans les styles, une hauteur relative à la fenêtre s'écrit `calc(N * var(--vh, 1vh))`, jamais `Nvh`. Une toile 3D multiplie sa finesse par `echelleActuelle()` et ramène la position du pointeur à ses propres pixels.
- **Menu des actions** : `app/src/lib/actions.ts` range les actions annoncées par le jeu en familles (Vol, Énergie et lumières, Armes et défense…) puis par carte d'actions, et les nomme avec `donnees/patchs/<version>/commandes.json` (texte français du jeu, sinon anglais, sinon l'identifiant mis en forme). Favoris dans le stockage local de la vue web.
- **Actions officielles** : `ListTriggerableActions` et `TriggerGameAction` du SDK (ADR 0006). Verrouillé par défaut (appui long d'1 s), une action par appui, limite de 200 ms par action côté app, chaque envoi noté dans le journal (`action_envoyee`).
- **Mode démo** : une partie simulée de 3 minutes en boucle (crate `telemetrie`, module `demo`) qui passe par toutes les situations ; rien n'est écrit dans le journal.
- **Écran Vol** : le vaisseau en hologramme au centre, dans la bulle de son bouclier (une couleur par face selon son niveau), avec le conseil du copilote dessous. Les phrases (conseil, ligne d'état du pied d'écran) sont calculées par `packages/domaine/src/synthese.ts` depuis l'état en direct.
- **Commandes rapides** : les bascules et les réglages d'énergie de l'écran Vol envoient des actions officielles dont les identifiants viennent de `donnees/patchs/<version>/raccourcis.json`. Un bouton ne s'active que si le jeu annonce l'action ; le verrou est commun à toute l'app (`app/src/lib/commande.svelte.ts`). La réponse « ok » du jeu dit seulement qu'il a reçu l'action : l'app regarde pendant 5 secondes si l'état du vaisseau bouge, l'écrit au journal (`change`) et affiche « Sans effet visible » sinon. En 5.0, le jeu ouvre aux applications les interrupteurs (tout, moteurs, boucliers, armes), pas les priorités d'énergie ni les leurres : la liste relevée est dans `actions-telemetrie.json`. Pour ces actions, l'écran montre la commande du joueur, sur ses sticks ou au clavier (`app/src/lib/touches.ts`). L'app n'imite jamais une touche pour contourner cette liste : la licence du SDK n'autorise que les commandes ouvertes par CIG.
- **Alarmes et alertes** : les dix voyants du vaisseau (annonciateurs de la télémétrie) au pied du tableau de bord avec une phrase d'état, alerte missile par un cadre rouge fixe sans clignotement, alertes vocales en français (synthèse de Windows, 20 s minimum entre deux mêmes alertes, chacune désactivable).
- **Cacher des captures** : option qui exclut les fenêtres de l'app des captures et du streaming.
- Limite constatée dans le SDK `sc-5.0.4` : l'énergie n'est donnée qu'en allumé/éteint par système, pas en répartition.

### État de la v0.3 (21 décembre 2026)

- **Minage** : paquet `donnees/patchs/5.0.0/minage.json` (lasers, modules, gadgets, éléments, vaisseaux de minage) tiré du DataCore du jeu de Nate par le script `atelier/minage/extraire_minage.py`, hors de l'app. Calcul dans `packages/minage` : puissance requise = masse × 0,2, résistance effective selon les modules, gaz par laser, plusieurs lasers additionnés, gadget conseillé. La formule de casse est le modèle des outils communautaires (confiance moyenne). Le vaisseau vient de la télémétrie ; l'équipement monté n'y est pas, le joueur le règle une fois par vaisseau. La télémétrie ne donne **rien du scanner** (masse, résistance, vaisseau ciblé) : on tape les deux chiffres.
- **Onglets automatiques** : `ecranAuto` (`packages/domaine/src/declencheurs.ts`) choisit l'écran : mode opérateur minage → Minage ; combat, missiles ou alerte missile → Vol ; marchandise achetée depuis moins de 20 min et encore à bord → Trading ; à pied → À pied. La cargaison (`EtatDirect.commerce`) est estimée par les achats et ventes du Game.log.
- **Ce que le joueur utilise** (ADR 0018) : au premier démarrage, l'app demande joysticks, webcam et voix (`app/src/vues/PremierDemarrage.svelte`). `app/src/lib/outils.ts` dit quel écran dépend de quel outil ; le menu, la navigation, la recherche et les étapes du lancement s'y réfèrent.
- **Tout est facultatif et retenu** (ADR 0036) : Paramètres › Fonctions (`app/src/vues/Fonctions.svelte`) réunit ce que le joueur utilise, les écrans du menu (`app/src/lib/modules.ts`) et ce que l'app fait seule (`reglages.auto`). Les choix de l'interface sont doublés dans `preferences.json` (`app/src/lib/memoire.ts`, `app/src-tauri/src/memoire.rs`), relu avant l'affichage. `config.json` se change champ par champ (`app/src/lib/config.ts`). Aucune étape du Lancement n'écrit dans les fichiers du jeu, et chacune peut être laissée de côté.
- **Signaler un souci** (ADR 0042) : Paramètres › Un souci (`app/src/vues/Souci.svelte`). `app/src/lib/boite-noire.ts` retient en mémoire les quinze dernières minutes de l'app (écrans, liens, erreurs, jamais un relevé du jeu), `app/src-tauri/src/souci.rs` les messages du moteur (`signaler!`) et sa dernière panne. `rapport.ts` rédige le texte, le moteur en retire pseudo, session, adresses et clés, le joueur le relit puis l'enregistre. Alt + Arrêt défil garde un moment en jeu.
- **Réglages dans un fichier** (ADR 0043) : Paramètres › Sauvegarde et premier démarrage. La liste blanche `CHAMPS` (`app/src/lib/partage-reglages.ts`) dit tout ce qui peut sortir ou entrer, avec sa règle de validité ; `partage.svelte.ts` lit et écrit, `app/src-tauri/src/reglages_fichier.rs` ouvre les fenêtres de fichier de Windows.
- **Panneau sur téléphone** (ADR 0020) : `crates/telephone` envoie le panneau au téléphone par le réseau local (port 29420), en WebTransport depuis la page publique `site/telephone/` ou, en secours, en HTTPS, avec jumelage par QR code et flux d'état. Les pages suivent la situation (`packages/domaine/src/panneau-auto.ts`) ; `app/src-tauri/src/telephone_app.rs` le relie au moteur et tient la liste fermée des commandes. Côté page, `app/src/lib/pont.ts` cache la différence entre Tauri et le réseau : les mêmes modules lisent l'état et envoient les actions des deux côtés. Éteint par défaut.
- **Écran Lancement** (ADR 0017) : prépare la partie d'un clic, étape par étape. La séquence (`app/src/lancement/sequence.ts`) et les conclusions (`constats.ts`) sont pures et testées ; `etapes.ts` relie chaque étape au moteur. Côté Rust, `lancement.rs` trouve, ouvre et ferme Joystick Gremlin, liste ses profils, lit les manettes visibles (winmm) et ouvre le lanceur RSI ; `hidhide.rs` parle à `HidHideCLI.exe`. Réservé à la fenêtre principale. L'avis de version de Joystick Gremlin et de HidHide ([ADR 0040](adr/0040-versions-de-gremlin-et-de-hidhide.md)) compare la version installée à celle de GitHub (`versions_outils.rs`) et juge d'après `donnees/outils-joystick.json` (`app/src/lancement/versions.ts`) ; l'app n'installe rien.
- **Écran Commandes** (ADR 0012, 0015) : montre les deux SOL-R 2 en 3D et l'action de chaque bouton pour une situation de jeu et une couche à la fois. Le modèle 3D est celui de l'app HOTAS Uplink (DeltaWerks) ; sa licence interdit de le redistribuer, donc l'app ne le contient pas : sur un clic du joueur, le moteur (`modele_stick.rs`) le télécharge chez son auteur à une révision fixe, vérifie son empreinte et le range dans `<données>/modeles/`. `app/src/commandes/modele3d.ts` porte nos repères (le point de chaque commande sur le modèle) ; le stick gauche est le même modèle, poignée retournée à l'affichage. Sans le modèle, les étiquettes marchent quand même. Le paquet `packages/commandes` lit `actionmaps.xml` et le profil Joystick Gremlin du joueur (quel bouton physique envoie quelle entrée vJoy, dans quelle couche), les croise, cherche une action par son nom français ou anglais, et contrôle l'ensemble (action disparue du patch, entrée qu'aucun bouton n'envoie, écart à un profil de référence, sans compter ce qui est déjà le réglage d'origine du jeu). Les modifications (déplacer, ajouter, retirer) s'accumulent puis partent dans un nouveau `controls/mappings/layout_<nom>.xml` que le joueur charge en jeu ; l'app n'écrit jamais `actionmaps.xml` ni le profil Joystick Gremlin, et garde une copie des commandes dans `controls/sauvegardes-copilote/`. Le côté Rust ne fait que lire et écrire les fichiers, compter les sticks Thrustmaster en USB et voir si Joystick Gremlin tourne. Noms, touches par défaut et façon d'appuyer des 745 commandes : `donnees/patchs/5.0.0/commandes.json`, tiré de `Data/Libs/Config/defaultProfile.xml` et des `global.ini` (`atelier/commandes/`).
- **Groupe / flotte** : écarté pour l'instant (choix de Nate du 21/12) : la licence du SDK interdit de sortir la télémétrie du PC et de la regrouper entre joueurs.

### État de la v0.4 (21 décembre 2026)

- **Lecture du scan de minage** (`crates/scanner`) : capture de l'écran principal et OCR de Windows, hors ligne, 1 lecture toutes les 1,5 s seulement si le joueur l'a activée et que le mode minage est actif. Rien n'est lu dans la mémoire ni les fichiers du jeu. Même principe que la lecture d'écran de Spooner (idée seulement).
- **Gisements** : paquet `donnees/patchs/5.0.0/gisements.json` (47 zones, 71 gisements : minerais en vaisseau, gemmes au ROC et à pied, plantes), tiré du DataCore par `atelier/minage/extraire_gisements.py`, hors de l'app. Recherche dans `packages/minage` (`chercherMateriau`, `ouTrouver`, `contenuZone`) : nom français ou anglais, classement par part puis par distance, la distance étant fournie par l'appelant à partir de la carte. Une part dit quel gisement sort quand le jeu en place un, pas combien on en croise.
- **Minage à pied et au ROC** (ADR 0019) : onglet de l'écran Minage (`app/src/minage/AuSol.svelte`). `packages/minage/src/recolte.ts` donne les gemmes d'un mode (`gemmesAuSol`) et la valeur moyenne d'un SCU sur chaque planète et lune (`evaluerAstres` : parts du paquet des gisements × prix de vente fournis par l'app, `prixDeReference` = médiane des cinq meilleurs acheteurs). Les prix et les acheteurs sont ceux qu'UEX a déjà donnés au Trading (`app/src/lib/marche.svelte.ts`, même réglage de zones) ; sans UEX l'écran montre les parts sans classement. L'astre où se trouve le joueur est choisi d'office quand le lieu en direct le nomme. Ni conditions de surface ni contenance du ROC : pas de source vérifiée pour la 5.0.
- **Encyclopédie** : paquets `donnees/patchs/5.0.0/catalogue.json` (8 431 objets et vaisseaux qui ont un nom dans le jeu, avec leur description) et `butin.json` (225 tables de butin, 270 familles d'objets), tirés du DataCore par `atelier/encyclopedie/extraire_catalogue.py`, hors de l'app. `packages/encyclopedie` construit un seul index sur ces paquets et sur ceux des gisements, de la carte et des missions, sans dépendre des autres paquets de code : `chercher` (français ou anglais, sans accents, une faute tolérée), `lireFiche` (détail court, 2 Ko au plus, pour l'assistant, ou complet pour l'écran) et `ouTrouver` (boutiques, tables de butin, gisements). Les fiches ont un identifiant préfixé par leur genre (`objet:<uuid du jeu>`, `materiau:ouratite`, `lieu:<id de la carte>`). L'écran « Encyclopédie » (`app/src/vues/Encyclopedie.svelte`) charge les paquets à sa première ouverture ; la palette et l'assistant l'ouvrent sur une fiche par `ouvrirFiche` (événement `copilote:fiche`).
  - Les fichiers du jeu ne contiennent ni prix ni inventaire de boutique. L'app les demande à UEX (`app/src/lib/uex.ts`, lecture sans jeton, gardés dans IndexedDB et redemandés au bout d'une heure tant qu'un écran qui les montre est ouvert) et les rapproche du catalogue par l'identifiant du jeu, sinon par le nom ; pour un vaisseau, le nom passe avant, car UEX donne parfois le même identifiant à deux modèles. Chaque prix est affiché avec la date de son relevé, signalée passé un mois. Ce sont des relevés de joueurs, pas les prix du serveur : ni la télémétrie ni les fichiers du jeu ne les donnent.
  - `ventes` et `fichesDeClasse` donnent les boutiques d'un objet désigné par son nom de fichier ; `app/src/lib/ventes.svelte.ts` et les composants `Prix`, `Achat` et `EtatPrix` les montrent dans le Hangar comme dans l'Encyclopédie.
  - Butin : la part d'une famille dans une table est lue dans le jeu ; la chance par objet est estimée, et le lien entre une table et un lieu précis n'est pas dans le DataCore. L'écran le dit.
  - Livraisons : `livraisons.json` (630 contrats de transport de fret, 106 lieux nommés), tiré du DataCore par `atelier/encyclopedie/extraire_livraisons.py`. Pour chaque contrat le jeu donne des conditions sur le lieu de retrait et de livraison (étiquettes, marchandises produites ou consommées, proximité) ; le script les applique aux lieux de mission. `tournees` regroupe les contrats qui peuvent passer par un lieu selon ce qu'ils ont à l'autre bout. Ce sont des lieux possibles : le serveur tire le trajet réel et fixe la paie. La tournée des contrats acceptés reste dans l'écran Session.
- **Carte** : paquets `donnees/patchs/5.0.0/carte.json` (32 astres, 875 lieux, services, ressources) et `ceintures.json`, tirés des fichiers du jeu par `atelier/carte/extraire_carte.py`, hors de l'app. Recherche et trajet dans `packages/carte`, dessin à la demande dans `app/src/carte` (aucune image calculée quand rien ne bouge). La télémétrie donne le **nom** du lieu, pas de coordonnées : « Tu es ici » désigne donc un lieu connu. Programmes graphiques : bornes de boucle non constantes et compilation en arrière-plan obligatoires, car Direct3D fige sinon la fenêtre ; un essai sous Linux ne le voit pas, mesurer sur Windows avec `outils/diagnostic/mesurer-gels.mjs`.
- **Route dans le jeu** : `TriggerGameAction` n'accepte qu'un nom d'action et une durée, donc l'app **ne peut pas poser la destination**. Sur un appui d'1 s (ADR 0006), elle ouvre la carte du jeu (`v_starmap`) et copie le nom à chercher ; la destination quantum lue ensuite dans la télémétrie confirme que la route est réglée. Aucune frappe simulée. Le trajet tracé (ADR 0022, `packages/carte/src/guidage.ts` et `app/src/lib/guidage.svelte.ts`) reste actif dans toute l'app et avance d'étape avec la télémétrie ; il s'affiche aussi dans la tuile quantum, sur le HUD et sur le téléphone. La télémétrie donne les noms affichés par le jeu : l'app les reconnaît en lisant, dans la traduction installée, les textes désignés par `cle_nom` dans `carte.json`.
- **Hologrammes** : générés hors de l'app par `atelier/hologrammes/hologrammes.py` (StarBreaker, sans intérieur ni matériaux) dans `<dossier des données>/hologrammes/` avec un `index.json` (classe, nom anglais). L'app lit seulement ce dossier et rend le .glb en three.js. Les modèles ne vont jamais dans le dépôt ni l'installeur. Même rendu pour trois objets (`app/src/lib/hologramme.ts`) : le vaisseau piloté (écran Vol), la silhouette en armure de l'écran À pied (`pilote*.glb` du même dossier, posée et articulée, ou le personnage du joueur dans sa vraie tenue, ADR 0024 et 0035) et la roche du cadran de minage, fabriquée par l'app (`app/src/lib/roche.ts`, aucun modèle du jeu). Un modèle du jeu garde ses vraies couleurs (`app/src/lib/matieres.ts`, ADR 0029), avec un liseré qui dit l'état de la coque ; la roche et les anciens modèles restent en hologramme bleu. `emprunter` garde chaque rendu, modèle compris, d'un écran à l'autre : rien n'est relu au retour. Une blessure ou un système en alarme allume sa partie du modèle, avec une étiquette reliée par un trait (`zonesModele.ts`, `etiquettes.ts`, ADR 0033) ; le modèle se tourne et se rapproche à la souris.
- **Trading** (ADR 0019, 0027 et 0028) : dessiné par l'app (`app/src/trading/` : bande « Ta situation », bande « Ma session », Routes en liste et fiche, Carnet de ventes, Méthode). Une route se prend (clic, ou achat en jeu) et se suit étape par étape ; `app/src/lib/session-trading.svelte.ts` tient la route en cours, le temps de jeu restant, le goût du risque et la trace « prévu et obtenu » ; `packages/trading/src/session.ts` déplie la suite (tournée à budget de temps recalculée à chaque vente) et propose un départ par goût du risque. Ce que le joueur voit en achetant (stock vidé, lieu) passe avant le relevé d'UEX. `app/src/lib/marche.svelte.ts` demande prix, stocks, terminaux et vaisseaux à UEX (gardés sur le PC, relus toutes les 30 minutes tant que l'écran est ouvert), tient les réglages et relit dans le journal de l'app les achats, ventes, refus, lieux et sauts. `packages/trading` calcule : routes (port de la v1), classement, puis le suivi (`suivi.ts`) qui rejoue ces événements pour dire ce qui est en soute, où le vendre, ce qu'un trajet a vraiment rapporté, la vitesse quantum mesurée et le facteur de durée. Le vaisseau piloté, la position et le solde viennent de la télémétrie quand elle les donne. La page v1 est retirée de l'app. La soute se voit case par case (ADR 0028) : `atelier/soutes/extraire_soutes.py` écrit `donnees/patchs/<version>/soutes.json` (grilles de chaque vaisseau, tailles de caisse), la règle `achat_marchandise` donne les caisses de chaque achat, `packages/trading/src/soute.ts` les range et `app/src/trading/Soute.svelte` dessine le résultat, avec les caisses qui entrent encore.
- **Contrôle après une mise à jour du jeu** (ADR 0025) : `app/src-tauri/src/controle.rs` relève des faits (version de `build_manifest.id`, installation finie, ce que la télémétrie a donné dans cette version, lignes du journal reconnues, empreintes des fichiers du jeu comparées à `constructions.json`), `app/src/lib/controle.ts` en tire un état par composant. Une minute entre deux regards, lecture seule. Écran Paramètres › Après une mise à jour, et bulle.
- **FOIP et suivi de la tête** (ADR 0016) : écran Paramètres › Webcam et tête. Lit et change, sur un clic et jeu fermé, les réglages listés dans `donnees/patchs/5.0.0/suivi_visage.json` (`user/client/0/Profiles/default/attributes.xml`). Rien ne les allume sans le geste dédié du joueur : deux interrupteurs, repris sur l'étape webcam du Lancement, que la séquence ne prépare jamais. Diagnostic de ce qui est allumé dans `packages/suivi-visage`, écriture dans `app/src-tauri/src/visage.rs`.
- **Graphismes** (ADR 0030) : écran Graphismes (`app/src/vues/Graphismes.svelte`, `app/src/graphismes/`). Le matériel et les bilans du jeu viennent du Game.log (`crates/gamelog/src/graphismes.rs`), les performances en direct de `GameFrame.debug` (`crates/telemetrie/src/mesure.rs`), gardées par minute dans la table `mesures` de la base, à part du journal. Niveaux, conseils et étapes : `donnees/patchs/5.0.0/graphismes.json`. Diagnostic, conseil et comparaison d'essais : `packages/graphismes`. Écriture dans `attributes.xml` sur un clic et jeu fermé : `app/src-tauri/src/graphismes.rs`, par `attributs.rs` que la webcam utilise aussi. ReShade est guidé et vérifié pas à pas, jamais livré ni installé. Les aides se choisissent sur le nom de la carte ; les choix du joueur (écran, conseils masqués, réglages enregistrés) restent dans le stockage local, et l'app ne réécrit rien d'elle-même.
- **Autres réglages du jeu** (VOIP, agrandissement de l'image, mode de fenêtre) : repoussés. Leur liste et leurs valeurs d'origine sont dans `Data/Libs/Config/Profiles/default/attributes.xml` des fichiers du jeu, mais le sens de certains choix (WindowMode, Upscaling…) reste à établir avant d'écrire quoi que ce soit.

### Plans, récompenses et Wikelo (22 décembre 2026)

- **Demande de Nate** : montrer les plans et les objets gagnables en mission, Wikelo compris. Il a choisi l'onglet complet (recherche de plans, contrats qui les donnent, échanges Wikelo, liste de chasse) plutôt qu'une version limitée au contrat en cours.
- **Données** : `donnees/patchs/5.0.0/missions.json`, tiré du DataCore par `atelier/missions/extraire_missions.py`, hors de l'app. Un contrat tire un plan dans un lot ; un sous-contrat sans récompense propre hérite de son parent ; les contrats marqués « not for release » sont écartés. Les textes de description du jeu ne sont pas repris.
- **Calculs** : `packages/missions` (recherche, chance par plan, accès selon le rang, matières qu'il reste à réunir, effet de la qualité).
- **Contrat en cours** : le Game.log écrit `contractDefinitionId`, qui est l'identifiant du contrat dans les fichiers du jeu. `EtatDirect.contrats` liste tous les contrats acceptés avec cet identifiant. Le jeu répète la ligne à chaque repère : seule la première par mission entre dans le journal.
- **Limites** : rang de réputation réglé par le joueur (ni la télémétrie ni le Game.log ne le donnent) ; plans reçus lus dans les journaux encore présents, le reste se coche à la main ; montant en aUEC calculé par le serveur.
- **Écran** : `app/src/vues/Plans.svelte` et `app/src/plans/` (Plans, Wikelo, Ma chasse, Mes rangs), panneau « À gagner » dans Général. Les données (1,8 Mo) ne se chargent qu'à la première ouverture ou au premier contrat. Rangs, corrections, chasse et cases restent dans le stockage local. Les lieux de minage viennent de `carte.json` : le lien se fait dans l'app, les deux paquets ne se connaissent pas.
- **Affichage des contrats** : deux conditions sur la même réputation sont fondues en une (le jeu les exige toutes), et les contrats que rien ne distingue à l'écran font une ligne avec leur nombre de variantes.

### Fiches de mission (23 décembre 2026, ADR 0023)

- **Demande de Nate** : voir le détail d'une mission, toutes ses étapes d'avance, et où trouver ce qu'elle demande.
- **Données** : `donnees/patchs/5.0.0/deroules.json` (4 119 contrats, 1 426 déroulés distincts), tiré du DataCore par `atelier/missions/extraire_deroules.py`, hors de l'app : demandes (objet, famille ou matériau, quantité), lieux nommés, conditions d'échec. Le serveur tire souvent le lieu à l'acceptation : la fiche le dit.
- **Calculs** : `packages/missions/src/deroule.ts` (étapes, étape en cours, état de chaque demande). Le lien avec les boutiques, le butin et les gisements se fait dans l'app (`app/src/lib/fiche-mission.ts`), par l'identifiant exact de l'objet : deux objets de même nom ne se valent pas pour une mission.
- **Suivi** : `EtatDirect.contrats` porte les objectifs, les repères et les achats en boutique. Les règles de Game.log lisent les notifications en français et en anglais ; l'état d'un objectif vient des messages du serveur, qui ne dépendent pas de la langue.
- **Écran** : `app/src/vues/Missions.svelte` et `app/src/missions/`. Version courte sur la page Mission du téléphone, préparée par la fenêtre principale.
- **Limites** : un objet ramassé ou reçu d'un autre joueur ne se voit pas dans Game.log, il se coche à la main. Un achat compte pour chaque contrat en cours. Une station se retrouve par son repère, pas un lieu au sol.

### HUD sur le jeu (23 décembre 2026)

Première version de la fenêtre HUD décrite plus haut : `app/src-tauri/src/hud.rs` (commande `regler_hud`), `app/src/vues/Hud.svelte`, réglages dans Paramètres (coin de l'écran, écart au bord, forme). Détail et limites dans l'ADR 0004. Pas encore essayée en jeu.

### Raccourcis clavier en jeu (24 décembre 2026, ADR 0026)

- **Demande de Nate** : poser l'interface sur le jeu ou ouvrir l'app sans quitter le clavier.
- **Cinq raccourcis**, réglables dans Paramètres : Copilote devant le jeu (Alt + Inser, un second appui rend le jeu), HUD (Alt + Suppr), Recherche (Alt + Pause), Noter un souci (Alt + Arrêt défil), Carte (aucune touche d'origine).
- **Code** : `app/src-tauri/src/raccourcis.rs` (touches remises à Windows, passage devant, retour au jeu), `app/src/lib/raccourcis.ts` (liste, lecture d'un appui, avertissements ; pur), `raccourcis.svelte.ts` (réponse à l'appui), `app/src/composants/RaccourcisJeu.svelte` (réglage). Les choix du joueur sont dans `reglages.raccourcis`.
- **En jeu** : Star Citizen coupe les raccourcis de Windows tant qu'il a le clavier. La crate `raccourcis` lit donc aussi l'état des touches choisies, et d'elles seules, et chaque appui est noté au journal (genre `raccourci`).
- **Limites** : le jeu reçoit aussi la touche, d'où des touches qu'il n'utilise pas. Lecture et passage devant vérifiés sous Windows avec un faux jeu (CI), à confirmer dans Star Citizen.

### Pages sur les boutons des sticks (27 décembre 2026, ADR 0031)

- **Demande de Nate** : ouvrir Trading, Minage et les autres pages depuis les boutons inutilisés de ses deux SOL-R 2.
- **Onze raccourcis**, réglables dans Paramètres en pressant le bouton : HUD (appui bref) et Copilote devant le jeu (appui long) sur le même bouton, Trading, Minage, Hangar, Plans, Missions, Carte, page suivante, page précédente, page du moment. Un interrupteur coupe toute lecture. Un douzième, « Parler au Copilote », est prêt pour la voix : l'app émet `bouton-tenu` { id, bas }.
- **Boutons d'origine** : posés seulement si le profil Joystick Gremlin du joueur les émet et que son jeu ne s'en sert pas. Ni ce profil ni les commandes du jeu ne sont modifiés.
- **Code** : crate `raccourcis`, `manettes.rs` (appui bref, long, tenu ; pur) et `manettes_windows.rs` (Raw Input) ; `app/src-tauri/src/boutons.rs` ; `app/src/lib/boutons.ts` (liste, conflits, effet d'un appui ; pur) et `boutons.svelte.ts` ; `BoutonStick.svelte` (un réglage, réutilisable) et `BoutonsSticks.svelte`. Les choix sont dans `reglages.boutons`. L'écran Commandes montre « Copilote : Trading » sur le bouton.
- **En jeu** : la page se pose sur le jeu sans lui prendre le clavier ; le même bouton la referme. Si la fenêtre du 2e écran est ouverte, elle change d'écran et le jeu n'est pas couvert (Trading, Minage, Carte, tableau de bord). Chaque appui est noté au journal (genre `raccourci`, par `stick`).
- **Limites** : Windows n'accepte qu'un abonné Raw Input aux manettes par programme, donc une seule lecture pour toute l'app. À confirmer dans Star Citizen : la lecture quand le jeu est devant, et le pilotage qui continue sous la page.

### Voix : annonces et commandes vocales (27 décembre 2026, ADR 0032)

- **Demande de Nate** : des annonces et des commandes vocales, mais très personnalisables et jamais embêtantes. Tout est coupé d'origine et se règle dans Paramètres › Voix.
- **Annonces** : 31, en trois niveaux (Discret, Normal, Bavard), chacune allumée ou coupée à la main. Un danger coupe la phrase en cours ; les autres attendent leur tour et se périment.
- **Laisser parler le vaisseau** (ADR 0047) : d'origine, le Copilote se tait sur ce que l'ordinateur de bord dit déjà. Liste tirée des fichiers du jeu (`donnees/patchs/<version>/ordinateur-de-bord.json`), croisée avec la verbosité et le volume lus dans `attributes.xml`, jamais écrits.
- **Commandes** : questions au Copilote, pages de l'app et actions officielles du jeu. On tient un bouton de stick ou une touche (Inser), on parle, on relâche. Une phrase lance une action au plus. Le joueur peut ajouter ses propres phrases, et un banc d'essai montre ce qui a été compris sans rien envoyer.
- **Code** : `packages/voix` (annonces, commandes, reconnaissance d'une phrase, réponses ; pur) ; `crates/voix` (modèles téléchargés sur un clic) ; `crates/voix-moteur` (programme à part : parole, écoute, son) ; `app/src-tauri/src/voix_app.rs` (moteur, touche tenue, droit d'envoi d'une phrase) ; `app/src/lib/voix*.svelte.ts` et `app/src/voix/`. Actions du jeu : `donnees/patchs/<version>/voix.json`.
- **Construction** : la CI compile `voix-moteur` à part, puis le fait parler et se réécouter sous Windows avant de le joindre à l'installeur.
- **Limites** : reconnaissance mesurée sur des voix de synthèse seulement ; ni la voix de Nate ni le jeu n'ont encore été essayés.

### Se poser et partir (27 décembre 2026, ADR 0039)

- **Mesure** : `crates/telemetrie/src/sol.rs` (`SuiviSol`) lit toutes les trames, retient par modèle de vaisseau la hauteur lue une fois posé, et rend `approche` (hauteur, descente) puis `dernierPose` (vitesse au contact, dérive, rebonds, coque perdue). Chaque posé entre au journal, genre `pose`.
- **Sens** : `packages/domaine/src/approche.ts` (hauteurs à annoncer, trop vite, train oublié, douceur) et `packages/domaine/src/depart.ts` (points vérifiés avant de partir, préparation reconnue). Purs, partagés par la voix, le HUD et les écrans.
- **Où ça se voit** : groupe « Décoller et se poser » dans Paramètres › Voix (cinq annonces, hauteurs au choix) ; lignes « Sol », « Posé » et « Départ » du HUD ; tuile Altitude de l'écran Vol ; Session › Avant de partir, avec la touche du joueur pour chaque oubli et les derniers posés.
- **Réglages** : chaque annonce, chaque ligne du HUD, chaque point vérifié et le minimum de carburant se coupent ou se changent. La liste écrite par le joueur se décoche seule après le décollage, sauf s'il le refuse.
- **Limites** : rien n'a encore été essayé en jeu. Le premier posé d'un vaisseau annonce des hauteurs un peu trop grandes, le temps d'apprendre où est son train.

### Écran Session (23 décembre 2026)

Un écran pour ce qui entoure la partie, quel que soit le métier : `packages/session` (calculs, TypeScript pur) et `app/src/vues/Session.svelte` avec ses vues dans `app/src/session/`.

- **Bilan** : une session va d'une arrivée dans l'univers (`entree_univers`) à la suivante. Le livre de comptes est la suite des événements `solde` de la télémétrie (chaque changement de solde avec son écart). Le jeu ne dit pas pourquoi le solde bouge : le motif est déduit de l'événement du Game.log le plus proche, à 20 s près (mission réussie, vente, achat, boutique), sinon « recette » ou « dépense ». Résumé copiable en texte.
- **Partage** d'équipage : gains, frais remboursés d'abord, parts par équipier. Tout est saisi, rien n'est envoyé ni regroupé entre joueurs (licence du SDK) ; le joueur fait les virements en jeu.
- **Minuteurs** : raffinage, vaisseau réclamé, rendez-vous. Le jeu n'annonce ni la durée ni la fin : le joueur recopie la durée lue en jeu, l'app garde l'heure de fin et l'annonce (bulle, et voix si elle est active). Aucune durée de jeu n'est codée.
- **Tournée** de transport : les lots des contrats acceptés, saisis à la main (le jeu tire le trajet à l'offre et ne le donne nulle part), fusionnés en une suite d'arrêts au plus proche, en chargeant avant de livrer et dans la limite de la soute. Distances : `carte.json` du patch.
- **Mes affaires** : le dernier lieu où le joueur a quitté les commandes de chaque vaisseau (`vaisseau_quitte` rapproché du dernier événement `lieu`), sans prétendre savoir où le vaisseau est aujourd'hui ; les dépôts notés par le joueur, rangés par lieu ; des notes libres. Le jeu ne donne ni l'inventaire ni la flotte.
- **Objectif** d'épargne dans le bilan : montant saisi, reste à gagner et temps au rythme de la session.
- **Historique** (27 décembre 2026) : les parties du journal sur des semaines ou des mois (`packages/session/src/historique.ts`, `app/src/session/Historique.svelte`). Deux entrées dans l'univers à moins de 15 minutes sont une même partie. Heures, gains, gain par heure, morts et vaisseaux perdus, vaisseaux pilotés, ce qui rapporte, records. Une partie sans solde a des gains inconnus : elle ne compte ni dans le total ni dans la moyenne. Le temps aux commandes est mesuré par la télémétrie (événements `pilotage`, une tranche de dix minutes au plus) ; pour les parties plus anciennes il est déduit des sauts du Game.log et dit « au moins ». Lecture par `historique_evenements`, seulement quand la vue est ouverte.
- **Pertes** (27 décembre 2026, ADR 0045) : la minute qui précède un vaisseau perdu ou une mort, à rejouer. `app/src-tauri/src/boite_noire.rs` garde en mémoire deux minutes de relevés, quatre par seconde, et n'écrit que sur une perte ou à la demande du joueur (table `mesures`, genre `perte`). `packages/pertes` (pur) dit ce qui s'est passé ; `app/src/session/Pertes.svelte` rejoue.
- **Avant de partir** : une liste à cocher que le joueur écrit.
- **Entraide** (27 décembre 2026, ADR 0034) : repères exacts, retour guidé, dernière mort, appels à l'aide et dangers partagés par un code. `packages/entraide` (pur) lit `/showlocation`, défait la rotation des astres (`donnees/patchs/<version>/rotations.json`), calcule distance, cap et virage, et code ou lit un repère. `app/src-tauri/src/position.rs` lit le presse-papiers et n'en laisse sortir que ce format. `app/src/lib/entraide.svelte.ts` tient l'état (`copilote.reperes.v1`), `lib/monde.ts` dit un endroit en toutes lettres. Les repères se voient sur la Carte ; le repère suivi et un danger sur la route s'affichent sur le HUD et se disent à la voix. Aucun serveur, et aucune donnée de télémétrie dans un code.

Le tableau de bord a un onglet « Session » avec les panneaux `minuteurs` et `tournee` (`app/src/panneaux/`), détachables comme les autres.

Les saisies (minuteurs, contrats, équipage, dépôts, notes, objectif, liste) sont un carnet gardé dans le stockage local de la vue web (`copilote.session.v1`), comme les préférences d'affichage : ce ne sont pas des faits de jeu, elles n'entrent pas dans le journal d'événements. Écarté faute de valeurs vérifiées en 5.0 : le journal de combat (lignes du Game.log non revues en 5.0).

**Hangars exécutifs de Pyro (27 décembre 2026).** Le cycle (`hangars-executifs.json`) vient de relevés de la communauté, confiance moyenne : le jeu ne l'annonce nulle part. L'écran le dit, montre les prochaines ouvertures dans l'heure du joueur, et se recale quand il indique les lampes qu'il voit. Ses alertes sont éteintes d'origine.

### Radar de minage (27 décembre 2026)

Minage › Radar traduit le nombre affiché par le scanner : chaque famille de roche a une signature, un groupe affiche la somme. Les valeurs sont lues dans les fichiers du jeu 5.0 (`atelier/minage/extraire_signatures.py`, `signatures.json`), jamais reprises d'une table de la communauté. Quand plusieurs réponses conviennent, elles sont classées par la zone du joueur et toutes montrées. La somme par groupe reste à confirmer en jeu.

### Bugs du jeu (27 décembre 2026, ADR 0044)

Les bugs reconnus par CIG sont dans `bugs-connus.json`. `packages/domaine/src/bugs.ts` dit lesquels concernent la situation, `traverseEtoile` et `detourEtoile` (`packages/carte`) repèrent un saut qui passe par l'étoile et l'étape qui l'évite. Chaque écran montre les siens, une bulle prévient une fois par partie pour les plus graves, et Paramètres › Bugs du jeu les liste tous.

### Écran Hangar (23 décembre 2026)

Équipement de combat et flotte. L'atelier (`atelier/equipement/extraire_equipement.py`) lit dans le DataCore les armes de vaisseau (dégâts de la munition, cadence de l'action de tir, vitesse et durée de vie du projectile), les missiles, les générateurs de boucliers et, pour chaque vaisseau jouable, son équipement par défaut avec les tailles acceptées par la monture d'origine. Le résultat est le paquet `donnees/patchs/<version>/equipement.json`, chaque fiche avec sa source.

Le module `packages/equipement` (TypeScript pur) calcule les dégâts par seconde d'une arme, le bilan d'un vaisseau (pilote, tourelles, genres de dégâts, boucliers, missiles) avec les armes choisies par le joueur, et tient la flotte. Il ne dépend d'aucun autre module ; l'écran `app/src/vues/Hangar.svelte` assemble, et c'est lui qui croise la flotte avec le dernier lieu vu dans le journal (fonction du module `session`).

Limites assumées et dites à l'écran : valeurs de base seulement (ni surchauffe, ni réserve d'énergie, ni puissance, ni résistances), pas de changement de monture. Les prix et les boutiques affichés à côté viennent de UEX, comme dans l'Encyclopédie ; pour une arme à pied ou une armure, ils réunissent tous les habillages du modèle. La vue « Acheter, louer » (`app/src/hangar/AcheterLouer.svelte`, `offresVehicules` de `packages/encyclopedie`) liste tout ce qu'UEX dit à vendre ou à louer, véhicules au sol compris, alors que la vue Équipement ne connaît que les vaisseaux ; un modèle que le catalogue du patch ne connaît pas y figure sous le nom donné par UEX. L'absence de loueur relevé est toujours dite, ici comme dans l'Encyclopédie. La flotte est saisie par le joueur et gardée dans le stockage local (`copilote.hangar.v1`) : le jeu ne la donne pas. Rien n'est réglé dans le jeu.

**Voyage quantique (23 décembre 2026, soir).** Le même paquet porte les moteurs quantiques (`quantiques` : vitesse de croisière, accélérations, mise en route, repos, carburant) et la capacité du réservoir quantique de chaque vaisseau. `packages/equipement/src/quantum.ts` en tire la durée d'un saut (accélération et freinage réguliers autour de la croisière : un modèle simple, le jeu est plus doux), le carburant et l'autonomie. L'unité de `quantumFuelRequirement` n'est pas écrite dans les fiches : on retient la lecture de la communauté (millième de SCU par mégamètre), confiance moyenne, dit à l'écran. La vue « Quantique » du Hangar prend la distance dans la carte du patch.

**Équipement à pied (23 décembre 2026, soir).** `atelier/armurerie/extraire_armurerie.py` écrit `donnees/patchs/<version>/armurerie.json` : armes à pied (un mode de tir par action de la fiche, munition du chargeur d'origine, perte de dégâts avec la distance), protections par classe d'armure (part des dégâts reçue) et pièces d'armure (plage de température, radiations, rangement), une fiche par modèle, habillages comptés. `packages/equipement/src/pied.ts` calcule dégâts par seconde, dégâts à distance et regroupe les pièces en ensembles. Deux vues du Hangar : « Armes à pied » et « Armures ». Non chiffré faute de fiche sûre : dégâts par seconde d'un tir à charge, tir secondaire (lance-grenades sous le canon), façon dont le jeu combine armure et sous-combinaison pour la température.

**Blessures et pannes localisées (27 décembre 2026, ADR 0033).** `EtatDirect.blessures` liste les parties du corps blessées et leur gravité, lues dans les notifications du Game.log ; soin au lit, mort ou clic « Soignée » (`blessure_soignee`) les retirent. Les pannes viennent des alarmes de la télémétrie, par système : aucune source ne dit où la coque est touchée, l'app ne le montre donc pas.

**Tenue portée et climat (24 décembre 2026, ADR 0024).** `EtatDirect.tenue` liste les pièces portées (emplacement et classe du jeu), lues dans le Game.log. `packages/equipement/src/tenue.ts` les croise avec `armurerie.json` pour donner la plage de température par zone, la capacité et l'évacuation des radiations et la part de dégâts arrêtée, puis compare avec la température mesurée par la télémétrie. `atelier/climats/extraire_climats.py` écrit `donnees/patchs/<version>/climats.json` : une température de référence par astre, de confiance faible, qui ne sert qu'à l'alerte d'avant l'arrivée quand le joueur n'a pas encore ses propres relevés. L'alerte sort sur les écrans, le HUD, la voix et le téléphone.

**Comparateur de vaisseaux (23 décembre 2026, soir).** Chaque vaisseau du paquet porte en plus ses vitesses (`vol` : IFCSParams du contrôleur de vol), son blindage (points et part des dégâts qui passe), sa soute (grilles de chargement d'origine comptées en caisses de 1,25 m), son hydrogène et sa boîte d'encombrement. `packages/equipement/src/comparer.ts` tient la liste des mesures (sens du « mieux », unité) et rend une ligne par mesure avec les meilleurs rangs. Vue « Comparer » du Hangar, liste gardée dans le stockage local (`copilote.comparer.v1`). Écartées : les vitesses de rotation de `speedProfile`, identiques sur presque toutes les fiches, et les points de structure de la coque, qui sont dans le XML du véhicule.

**Loi du jeu (23 décembre 2026, soir).** `atelier/encyclopedie/extraire_loi.py` écrit `donnees/patchs/<version>/loi.json` depuis `lawsystem/` : juridictions (parent, marchandises interdites, classes de substances contrôlées et seuil, fourrière) et infractions (crime ou délit, mérites). `packages/encyclopedie/src/loi.ts` applique l'héritage entre juridictions et déduit la juridiction d'un lieu de Stanton d'après le chemin que donne le jeu. Vue « Loi » de l'écran Trading. Les amendes ne sont pas extraites : la fiche donne un prix de base et un multiplicateur dont l'emploi n'est pas sûr.

**Soins (23 décembre 2026, soir).** `atelier/encyclopedie/extraire_soins.py` écrit `donnees/patchs/<version>/soins.json` : les stylos CureLife (substance, taux de drogue ajouté, vie rendue, effets retirés sous leur nom de fichier) et les seuils du taux de drogue du joueur (`actorstatuscomponent/playerstatuspu`). `packages/equipement/src/soins.ts` met les effets en mots et compte les prises. Vue « Soins » du Hangar, comptée à la main : la télémétrie ne donne ni blessures ni taux de drogue.

**Vivres (23 décembre 2026, soir).** `atelier/encyclopedie/extraire_vivres.py` écrit `donnees/patchs/<version>/vivres.json` : 146 produits à manger ou à boire (faim et soif rendues, effets, durée, alcool), calculés comme pour les stylos (effets par µSCU × volume). Les chiffres recoupent ceux que le jeu écrit dans la description des objets. `packages/equipement/src/vivres.ts` filtre et trie ; vue « Vivres » du Hangar. Ce que fait chaque effet n'est pas dans les fiches : l'écran ne l'explique pas.

### Assistant et recherche (23 décembre 2026)

Décision : [ADR 0013](adr/0013-assistant-ia.md). Une palette (Ctrl+K) cherche dans les paquets du patch et répond aux questions courantes sans réseau (`packages/assistant`). Sur un clic seulement, une question libre part à l'API Claude avec la clé du joueur, gardée dans le coffre de Windows (`crates/ia`, `app/src-tauri/src/ia_app.rs`). Claude lit les données de l'app par des outils en lecture seule ; la recherche web est limitée aux sites de `donnees/sources-web.yaml`. Ni la position ni la télémétrie ne sont envoyées. Plafonds : 5 $ par mois et 0,50 $ par question par défaut.

## Structure du dépôt GitHub

Un seul dépôt privé, `copilote-sc`, contient l’app, les données versionnées, la base de connaissance et la doc. Le SDK de CIG n’est pas copié dedans : il est référencé comme dépendance Rust épinglée sur une version, et mis à jour par une PR quand CIG en publie une nouvelle.

```text
copilote-sc/
├─ README.md                ← ce que fait l'app, installation, état
├─ CHANGELOG.md             ← versions de l'app
├─ CLAUDE.md                ← règles de travail pour Claude dans ce dépôt
├─ docs/
│  ├─ architecture.md        ← ce document, tenu à jour
│  ├─ adr/                   ← une décision par fichier (0001-tauri.md, 0002-journal-evenements.md…)
│  ├─ modules/               ← une page par module
│  ├─ donnees-et-sources.md  ← chaque source, sa fiabilité, sa fréquence de mise à jour
│  ├─ routine-patch.md       ← la check-list à chaque version du jeu
│  └─ confidentialite.md     ← ce qui est lu, stocké, envoyé
├─ app/                     ← l'application Tauri
│  ├─ src-tauri/             ← Rust : démarrage, fenêtres, commandes exposées à l'interface
│  └─ src/                   ← Svelte : écrans, un dossier par module
├─ crates/                  ← le moteur en Rust, une crate par connecteur
│  ├─ telemetrie/            ← enveloppe autour de sc-telemetry-client (CIG)
│  ├─ gamelog/               ← lecture continue et analyse du Game.log
│  ├─ fichiers-jeu/          ← actionmaps, layouts, attributes.xml, user.cfg
│  ├─ journal/               ← base SQLite, événements, vues des trackers
│  ├─ modele3d/              ← allège un modèle 3D exporté du jeu, habille une tenue de ses textures (ADR 0029)
│  ├─ voix/                  ← modèles de voix téléchargés sur un clic (ADR 0032)
│  ├─ voix-moteur/           ← programme à part qui parle et écoute (ADR 0032)
│  ├─ telephone/             ← panneau servi à un téléphone sur le réseau local (ADR 0020)
│  └─ sources/               ← clients UEX, Wiki… avec cache et limites de débit
├─ packages/                ← TypeScript testé seul, sans interface sauf ui/
│  ├─ domaine/               ← types communs (événement, lieu, marchandise, vaisseau…)
│  ├─ trading/               ← score de routes, temps, prix prudents (port de la v1)
│  ├─ minage/
│  ├─ carte/                 ← atlas, recherche de lieux, trajet par les portails
│  ├─ missions/
│  ├─ entraide/              ← position exacte, retour guidé, codes à partager (ADR 0034)
│  ├─ pertes/                ← relecture de la dernière minute avant une perte (ADR 0045)
│  ├─ voix/                  ← annonces, commandes vocales, reconnaissance d'une phrase
│  ├─ bindings/              ← modèle des actions, conflits, diff
│  └─ ui/                    ← design tokens et composants Svelte partagés (second écran, HUD), seule exception « avec interface »
├─ donnees/
│  ├─ schemas/               ← schémas JSON de chaque type de donnée
│  ├─ sources.yaml           ← registre des sources (URL, licence, fréquence, fiabilité)
│  └─ patchs/
│     ├─ 4.10.3/             ← paquet figé de l'ancien patch
│     └─ 5.0.0/              ← vaisseaux, armes, composants, lieux, actions de binding…
├─ connaissance/            ← guides en Markdown, un fichier par sujet
│  ├─ missions/wikelo.md
│  ├─ crafting/
│  └─ minage/
├─ outils/                  ← scripts : construire un paquet de patch, diff entre patchs, aperçu des écrans (`outils/apercu`)
├─ fixtures/                ← extraits de Game.log et enregistrements de télémétrie pour les tests
└─ .github/workflows/
   ├─ ci.yml                 ← tests Rust et TypeScript, validation des schémas, build Windows
   ├─ donnees.yml            ← chaque semaine : rafraîchit les sources et ouvre une PR si ça change
   └─ sdk-cig.yml            ← surveille les nouvelles versions du SDK CIG
```

Les fixtures de Game.log seront tirées de tes vrais journaux, avec le pseudo et les identifiants retirés.

## Documentation et routine à chaque patch

La doc vit dans le dépôt, à côté du code, et chaque PR qui change un comportement met sa page à jour. Trois niveaux :

- **Pour toi** : README, page d’aide dans l’app, page confidentialité.
- **Pour l’évolution** : `architecture.md`, une page par module, les ADR qui gardent le « pourquoi » de chaque choix.
- **Pour la traçabilité** : chaque fonctionnalité, règle Game.log, donnée et guide porte `cree_pour`, `verifie_pour`, `verifie_le` et ses dépendances au jeu ; le statut par patch est calculé, jamais écrit à la main ([tracabilite.md](tracabilite.md), ADR 0005).
- **Pour les données** : `donnees-et-sources.md` et `sources.yaml`, où chaque source a sa fiabilité, sa fréquence de mise à jour et la date de sa dernière vérification. Une source qui ferme (comme Regolith en juin 2026) se remplace en changeant un adaptateur, pas l’app.

### Routine à chaque nouvelle version du jeu

1. L’app détecte la nouvelle version dans le Game.log et affiche un bandeau : quels modules s’appuient sur des données de l’ancien patch.
2. Le workflow `donnees.yml` rafraîchit les sources et ouvre une PR avec le nouveau paquet `donnees/patchs/<version>/` et un rapport de diff lisible (vaisseaux, armes, boucliers, prix, actions de binding ajoutés, supprimés, modifiés).
3. `sdk-cig.yml` signale la nouvelle version du SDK ; la PR de mise à jour lance les tests sur les enregistrements de télémétrie.
4. Le script de traçabilité compare les empreintes de l’ancienne et de la nouvelle version : chaque fonctionnalité, règle Game.log, donnée ou guide dont une dépendance a changé passe « à revérifier », et une issue de vérification liste les cases à cocher (voir [tracabilite.md](tracabilite.md)).
5. Je revois les guides touchés par les notes de patch, puis tu fusionnes. L’app reçoit le nouveau paquet par sa mise à jour normale.

Le test d’acceptation de cette routine : passer de 4.10.3 à 5.0.0 avec elle, dès la phase 1.

## Feuille de route

```mermaid
flowchart TB
  P0["Phase 0 · Socle<br/>dépôt, app Tauri, assistant, CI Windows,<br/>connecteurs télémétrie et Game.log, journal SQLite"]
  P0 -->|"Porte : ton jeu 5.0 apparaît en direct dans l'app"| P1
  P1["Phase 1 · Remplacer la page actuelle<br/>tableau de bord 2e écran, livre de comptes, trading porté de la v1,<br/>paquet de données 5.0.0, routine de patch, export pour Claude"]
  P1 -->|"Porte : la v2 fait au moins aussi bien que la v1"| P2
  P2["Phase 2 · Missions, guides et bindings<br/>HUD sur le jeu avec mesure d'impact, missions, guides Wikelo et crafting,<br/>mappings HOSAS"]
  P2 -->|"Porte : missions et bindings gérés sans Stelliverse"| P3
  P3["Phase 3 · Minage et vaisseaux"]
  P3 -->|"Porte : minage et équipement gérés sans Stelliverse"| P4
  P4["Phase 4 · Traduction et finitions"]
  P4 -->|"Porte : Stelliverse désinstallé"| FIN((Fin))
```

Chaque phase se termine par une porte vérifiable sur ton PC ; on ne passe à la suivante qu’une fois la porte franchie. Les durées dépendront de ton rythme de tests en jeu, je ne les chiffre pas ici.

## Questions ouvertes

- La page actuelle (v1) reste-t-elle en service jusqu’à ce que la v2 fasse aussi bien le trading ? Ma proposition : oui.
- ~~Veux-tu les boutons qui envoient des actions au jeu ?~~ Oui (Nate, 21/12) : écran Actions de la v0.2, voir ADR 0006.
- ~~Quelle traduction FR utilises-tu dans Stelliverse ?~~ Le module traduction propose un choix mesuré à chaque patch (ADR 0007).

Question ouverte sur les données : la licence du SDK interdit aux outils connectés d’« accéder à des données cachées ». L’extraction de `Data.p4k` est pratiquée par le wiki, Erkul et SPViewer, mais elle n’est pas couverte par cette licence. Ma proposition : la garder comme outil séparé, jamais intégré à l’app, utilisé seulement quand les sources publiées sont en retard.

## Sources

- [cig-oss/starcitizen-sdk](https://github.com/cig-oss/starcitizen-sdk) : README, `docs/telemetry-service.md`, `SCHEMAS.md`, `types.proto`, LICENSE (lus le 21 décembre 2026)
- [cig-oss/sc-stardeck-plugin](https://github.com/cig-oss/sc-stardeck-plugin) : lecture du mot de passe dans `attributes.xml`, liste des actions
- [Star Citizen SDK 5.0.0](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/) : page officielle du SDK
- [Star Citizen Alpha 5.0.0](https://starcitizen.tools/Update:Star_Citizen_Alpha_5.0.0) : date de sortie et changements de keybinds
- [Preset Subliminal TM SOL-R 2](https://subs-curated-bindings.github.io/docs/joysticks/tm-sol-r-2/) : version du preset
- [Versions de Tauri](https://v2.tauri.app/release/) : Tauri 2.13 en cours

Aussi consulté : [Quantum Wake](https://github.com/peans99/QuantumWake), README (HUD en Borderless Windowed, raccourcis, alertes temporisées).

### État de la v0.5.2 (22 décembre 2026)

- **Hologramme à la montée à bord** (ADR 0009) : `hologrammes.rs` lance StarBreaker quand la classe du vaisseau (`vaisseau.classe`, télémétrie) n'a pas de modèle ; l'index note `en_cours` puis `fichier` ou `echec`. Le modèle sort avec ses textures, puis `crates/modele3d` réunit ses pièces et retire ce qui ne se voit pas (ADR 0029) ; une tenue reçoit ses textures par `modele3d::habiller`, qui calcule aussi le teint, les yeux, les cheveux et le maquillage du personnage enregistré par le joueur (ADR 0035 : dernier enregistré par défaut, personnage et casque au choix, modèle refait quand le fichier change). Un modèle sans `rendu: 2` est refait une fois. Chemin de StarBreaker réglable (`starbreaker` dans la config), sinon `<données>\outils\starbreaker\starbreaker.exe`.
- **EtatDirect** gagne `vaisseau.classe`, `vaisseau.portes`, `armes` (groupe actif, armes alimentées et prêtes, leurres et brouilleurs) et `quantum.armement` / `quantum.calibrage` (champs du SDK `sc-5.0.4`).


### Mises à jour (v0.6, 22 décembre 2026)

L'app se met à jour depuis les versions GitHub du dépôt (ADR 0010) : `tauri-plugin-updater` lit `releases/latest/download/latest.json` au lancement et propose la version, signée par la clé du dépôt. Un commit `[version]` publie ; `[installeur]` reste un installeur isolé. Composant : `app/src/composants/MiseAJour.svelte` ; script de publication : `outils/versions/publier.ps1`.

L'app dit quelle version elle est (ADR 0021) : le numéro reste affiché en bas du menu avec son état (« à jour », « mise à jour », « essai 150 »), et Paramètres détaille l'origine. Le numéro vient de Tauri ; l'origine (version publiée ou installeur d'essai, numéro du passage de CI, commit, date) est écrite à la compilation par `vite.config.ts` à partir de `COPILOTE_CANAL`, posé par la CI. `app/src/lib/version.svelte.ts` porte l'état partagé par le menu, la bulle et Paramètres.

Version de test et version publique (ADR 0037) : `[essai]` construit `<prochaine>-essai.<n>` et l'annonce sur l'adresse fixe `releases/download/canal-essai/latest.json`. `app/src-tauri/src/versions.rs` lit une adresse ou les deux selon le choix du joueur, rend la plus récente, et garde une copie des données au premier passage en test. Les fiches `nouveautes/*.json` sont écrites dans l'app à la compilation ; Paramètres › Versions (`app/src/vues/Versions.svelte`) porte l'interrupteur Publique / Test (`changerCanal` dans `app/src/lib/version.svelte.ts`) et liste ce qui reste à essayer.

Véhicules au sol et temps restant (ADR 0046) : `crates/telemetrie/src/vehicules_sol.rs` nomme le véhicule d'après le siège quand le jeu n'envoie pas de bloc véhicule (`EtatDirect.vehicule_sol`), et `autonomie.rs` estime le temps restant (`EtatDirect.autonomie`). Les durées de sortie sont gardées dans le journal local (`autonomie:sorties`). Le PC envoie au téléphone les gemmes de l'astre dans le carnet (`recolte`).
