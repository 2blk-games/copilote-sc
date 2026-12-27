# Aperçu des écrans, sans le jeu ni Windows

Ouvre l'app construite dans Chromium avec un faux Tauri, une partie inventée et la vraie politique de
sécurité (CSP), puis la photographie. Sert à regarder tous les écrans avant une version.

    npm run build -w app          # à refaire après chaque changement de l'app
    node outils/apercu/vue.mjs --scene combat --route '#/tableau/vol' --taille 1600x900 --sortie vol.png
    node outils/apercu/vue.mjs --tout /tmp/captures/ --taille 2560x1440

`--tout` fait la tournée (écrans, vues, 2e écran, panneaux détachés en 440 × 340) ; `--filtre 'vol|pied'`
la limite. Une ligne par capture : ✗ s'il y a une exception, une erreur de console ou une commande sans
réponse, puis les défauts repérés (défilement, contenu rogné, texte coupé, « undefined », « NaN »).
Ce relevé aide, il ne remplace pas de regarder les images.

- **Scènes** : vide (jeu fermé), croisiere, combat, missile, pannes, quantum, hostile (saut vers une lune trop chaude), approche (en descente, train sorti), touche (vient de se poser), pose, depart (prêt à partir, porte ouverte), pied, blesse, froid, fournaise, minage, roc et ursa (véhicules au sol que le jeu ne transmet pas), asphyxie (oxygène en baisse), cargaison,
  gamelog (journal seul, sans télémétrie), demo, menu (jeu lancé, au menu). Elles sont dans `scenes.mjs`.
- **Routes** : `#/tableau/<general|vol|pied|minage|trading|carte|actions|session>`, `#/trading/<routes|livraisons|loi|journal|doc>`,
  `#/carte`, `#/plans/<plans|wikelo|chasse|rangs>`, `#/minage/<casse|radar|pied>`, `#/commandes`, `#/lancement`, `#/graphismes/<reglages|mesures|outils>`,
  `#/parametres/<reglages|fonctions|voix|traduction|controle|bugs|versions|sauvegarde|souci>`, `#/session/<bilan|historique|pertes|partage|minuteurs|tournee|affaires|entraide|depart|journal>`, `#/missions` (scène `wikelo`), `#/encyclopedie`,
  `#/hangar/<equipement|armes|quantique|comparer|flotte|armes-pied|armures|soins|vivres>`,
  `#/palette` (recherche rapide ouverte), `#/hud` (fenêtre posée sur le jeu), `#/ecran` (2e écran) et `#/panneau-<id>` (panneau détaché).
- **Options** : `--setup <pret|a-faire|double|sans|nouveau>` (écran Lancement), `--couleur <glacier|vaisseau|code de marque>` (accent de l'app, `DRAK` par exemple), `--foip <active|coupee>` (ce que le joueur a choisi), `--outils <tous|sticks|webcam|aucun|question>` (ce que le joueur utilise ; `question` : premier démarrage), `--telephone <eteint|code|secours|bloque|relie>` (Paramètres › Téléphone), `--controle <rien|installe|casse|fini>` (le jeu vient d'être mis à jour), `--pc <connu|inconnu|reshade|amd|intel|portable>` (écran Graphismes), `--voix <coupee|annonces|telechargement|prete>` et `--phrase <ce que le micro entend>` (Paramètres › Voix), `--session` (carnet rempli : minuteurs dont un échu, tournée, objectif), `--entraide` (repères remplis, joueur posé sur Daymar), `--flotte` (Hangar : quatre vaisseaux), `--sans-uex` (UEX
  injoignable), `--ia <sans|avec|erreur|plafond|lent>`, `--hud <complet|bande>`, `--fond <sombre|clair>`,
  `--maj 0.9.0` (version disponible), `--assistant` (premier lancement), `--sans-modele`
  (pas d'hologramme), `--tenue <fichier.glb>` (la tenue portée, exportée du jeu : hors du dépôt), `--visage` (le joueur montre son visage, casque ôté de l'hologramme), `--vaisseau <fichier.glb>` (le vaisseau piloté en vrai modèle, sorti de `cargo run --release -p modele3d --example alleger` : hors du dépôt lui aussi), `--souris=<dx>,<dy>,<crans>` (tourner puis rapprocher le modèle), `--sans-commandes` (pas de profil), `--touche-prise` (Windows refuse le raccourci du HUD), `--modele-stick <fichier.glb>` (le modèle 3D du
  SOL-R, qui n'est pas dans le dépôt : sans lui, l'écran Commandes montre l'invitation à le télécharger),
  `--trajet` (un trajet en cours vers Levski), `--clic <bouton ou css=…>` (répétable),
  `--texte <recherche>`, `--attente <ms>`, `--dist <dossier>`.

Playwright vient de l'installation globale (`npm root -g`) avec son navigateur déjà en place : l'outil
n'installe rien. Aucun appel ne sort : UEX reçoit des prix inventés, le reste est coupé. Le vaisseau et
le mannequin sont de simples volumes fabriqués par `modele.mjs`, pas des modèles du jeu.
Une nouvelle commande Tauri de l'app s'ajoute dans `faux-jeu.mjs`, sinon l'aperçu la signale.

Sur une machine chargée ou sans carte graphique, un écran en 3D (Commandes, Vol) peut mettre plusieurs secondes à répondre : un « introuvable » isolé sur un clic du menu se vérifie en relançant la vue seule.

## Les écrans se figent-ils ?

    node outils/apercu/fluidite.mjs --vaisseau <fichier.glb> --filtre 'Vol|Général'

Passe d'un écran à l'autre deux fois et dit combien de temps l'interface est restée bloquée. Le dessin 3D est coupé (sans carte graphique, il fausserait tout) et compté à part. Comparer deux versions sur la même machine, pas lire les chiffres comme ceux d'un vrai PC.

## Le panneau du téléphone

    npm run build -w app
    node outils/apercu/telephone.mjs --sortie /tmp/tel --echelle 2

Le vrai serveur Rust (`crates/telephone/examples/vitrine.rs`) sert le panneau à un téléphone simulé : jumelage, plein écran, verrou de veille, verrou des actions, coupure du PC. Le script signale les textes coupés, les cibles trop petites, les zones qui se recouvrent et les styles étrangers. Par défaut le téléphone passe par la page publique (`--liaison directe`, il faut une adresse privée sur la machine) ; `--liaison https` prend le secours. `--site <dossier>` essaie une autre version de la page. Les actions sont celles que le jeu ouvre vraiment : ni leurres, ni répartition d'énergie.

Deux autres scripts, mêmes préparatifs :

- `node outils/apercu/telephone-direct.mjs` : la liaison directe (page publique, WebTransport), sans avertissement, avec PC relancé, adresse changée, réouverture sans Internet. Il faut une adresse privée sur la machine.
- `node outils/apercu/telephone-veille.mjs` : l'écran reste-t-il allumé quand le téléphone refuse ou reprend le verrou, et pendant trois heures simulées.
