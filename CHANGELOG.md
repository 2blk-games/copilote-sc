# Journal des versions

## 0.5.2 · hologramme à la montée à bord, armes et leurres

Validée pour le jeu : 5.0.0 par tests et mode démo.

- Quand tu montes dans un vaisseau qui n'a pas encore d'hologramme, l'app le génère depuis ton jeu (une dizaine de secondes, une seule fois). ADR 0009.
- Nouvelles données de la télémétrie : classe du vaisseau, portes (ouvertes, verrouillées), armes (alimentées, prêtes, groupe actif), leurres et brouilleurs restants, lancement et calibrage du quantum.

## 0.5.1 · correctif de la carte

Validée pour le jeu : 5.0.0 par tests et mesure sur le PC de Nate (pas encore d'essai en jeu).

- L'onglet Carte figeait l'app une quarantaine de secondes : Direct3D compilait le dessin des globes en un seul bloc et déroulait toutes ses boucles. Un programme par type d'astre, des boucles non déroulables et une compilation en arrière-plan ramènent le plus long gel de 41,5 s à 0,1 s. Mesure avec `outils/diagnostic/mesurer-gels.mjs`.
- Si la carte graphique lâche l'affichage 3D, la carte passe en disques simples puis retrouve ses globes.

## 0.5.0 · identité Laiton, carte interactive

- Nouvelle identité visuelle « Laiton » sur toute l'app (ADR 0008).
- Écran À pied refait : la silhouette en armure au centre (générée sur le PC depuis le jeu, comme les vaisseaux), santé, oxygène, faim, soif et pouls en relevés à gauche, l'air, la température, la gravité et les radiations à droite.
- Minage : cadran de puissance gradué de 0 à 100 % avec son aiguille, roche en hologramme au centre (sa taille suit la masse), anneaux qui s'emballent quand le verdict change.
- Hologramme du vaisseau : surface pleine avec arêtes vives au lieu d'un modèle transparent, cadrage plus serré.

Validée pour le jeu : 5.0.0 par tests et état simulé (pas encore d'essai en jeu).

- Écran Carte, aussi en onglet du 2e écran et en fenêtre détachée : Stanton, Pyro et Nyx à leur vraie échelle, 875 lieux lus dans les fichiers du jeu 5.0.
- Recherche directe, du plus proche au plus loin : plein et réparation, soins, raffinerie, commerce, armes, pièces, achat et location, repas, sortie d'un vaisseau par taille, garages pour véhicules au sol, ressources.
- Trajet depuis ta position annoncée par le jeu, portails de saut compris. Il se raccourcit quand tu avances.
- Bouton « Ouvrir la carte du jeu » (appui d'1 s) qui copie le nom de la destination, puis confirmation quand le vaisseau vise le bon point. Le jeu ne permet pas de poser la destination depuis l'app.

## 0.4.0 · scan de minage, trading relié au jeu, hologramme

Validée pour le jeu : 5.0.0 par tests et mode démo.

- Minage : lecture auto du panneau de scan à l'écran (reconnaissance de texte de Windows, en option, rien ne sort du PC), saisie au clavier (Entrée passe au champ suivant, Échap efface), instabilité.
- Trading : la page reçoit le vaisseau piloté et le solde lus par la télémétrie.
- Hologramme du vaisseau piloté dans l'écran Vol, à partir des modèles générés sur le PC depuis le jeu (`atelier/hologrammes`), couleur selon l'état de la coque.

## 0.3.0 · minage, onglets automatiques, commandes

Validée pour le jeu : 5.0.0 par tests et mode démo.

- Écran Minage et panneau « Casse de roche » : tape la masse et la résistance lues au scanner, l'app dit si ton vaisseau la casse, à quel gaz, avec quel laser, et quel gadget aiderait. Données lues dans les fichiers du jeu 5.0.
- Nouveaux onglets Minage et Trading ; l'onglet change tout seul en combat, en mode minage et après un achat de marchandise.
- Panneau Cargaison (SCU achetés moins vendus pendant la session).
- Écran Commandes : sticks branchés, Joystick Gremlin lancé, vJoy vus par le jeu, changements depuis une référence, recherche d'une commande en français.
- Démo : passe aussi par le combat, le minage et un achat de marchandise.
- Traduction française du jeu : installer, couper ou désinstaller une traduction communautaire (PR 4).
- À côté des onglets, la raison d'un changement automatique (« Ouvert tout seul : mode minage activé »).

## 0.2.1 · correctif

- La fenêtre principale restait en « Ne répond pas » au lancement : la lecture de la config reprenait un verrou qu'elle tenait déjà. Corrigé, avec un test.

## 0.2.0 · idées de Spooner (non publié)

Validée pour le jeu : 5.0.0 par tests et mode démo (pas encore d'essai en jeu).

- Écrans en onglets : Général, Vol, À pied, Actions ; l'onglet suit la situation (désactivable).
- Panneaux masquables et détachables dans leur propre fenêtre ; fenêtres secondaires qui ne prennent pas le focus du jeu.
- Nouveaux panneaux : instruments de vol, vaisseau (coque, boucliers par face, systèmes), vitaux à pied, bande d'alarmes.
- Actions officielles du jeu (TriggerGameAction), verrouillées par un appui long (ADR 0006).
- Mode démo : partie simulée de 2 minutes.
- Alerte missile sobre, alertes vocales en français, option pour cacher l'app des captures d'écran.

## 0.1.0 · phase 0 (non publié)

Validée pour le jeu : 5.0.0 par tests seulement (pas encore d'essai en jeu).

- App Tauri 2 avec moteur en fond : lecture continue du Game.log, télémétrie officielle (SDK CIG `sc-5.0.4`), journal SQLite sans doublon.
- Assistant de configuration, écran Paramètres, page de confidentialité intégrée.
- Tableau de bord à 4 tuiles et fenêtre séparée pour le 2e écran (composants de `@copilote/ui`).
- Écran Journal et import des anciens journaux (`logbackups`).
- Trading : page v1 intégrée ; moteur de routes porté en TypeScript (`@copilote/trading`) avec tests de parité.
- CI : tests Rust et TypeScript, installeur NSIS Windows.

## Non publié

- Écran Traduction : installer, changer, couper ou désinstaller une traduction française de la communauté, avec retour à l'état d'avant (ADR 0007). Validé pour le jeu 5.0.0 par tests seulement.

- Conception initiale : architecture, décisions (ADR), routine de patch, registre des sources, arborescence.
