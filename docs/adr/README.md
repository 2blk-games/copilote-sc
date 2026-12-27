# Décisions d'architecture (ADR)

Une décision par fichier, numérotée, jamais réécrite : une décision qui change en remplace une autre par un nouvel ADR qui la cite.

Modèle : Contexte, Décision, Conséquences, Statut (proposée, acceptée, remplacée par NNNN).

| N° | Décision | Statut |
| --- | --- | --- |
| [0001](0001-app-bureau-tauri.md) | App de bureau Tauri 2 | Proposée |
| [0002](0002-journal-evenements.md) | Un journal d'événements SQLite unique | Proposée |
| [0003](0003-donnees-par-patch.md) | Données de jeu en paquets versionnés par patch | Proposée |
| [0004](0004-hud-fenetre-separee.md) | HUD en fenêtre transparente séparée, sans injection | Proposée |
| [0005](0005-tracabilite-par-patch.md) | Traçabilité par patch, statut calculé par dépendances | Proposée |
| [0007](0007-traduction-du-jeu.md) | Traduction du jeu installée depuis l'app | Proposée |
| [0008](0008-identite-laiton.md) | Identité visuelle « Laiton » : plaques rondes, cadran central, une seule police | Remplacée par 0011 |
| [0009](0009-hologramme-a-la-montee.md) | Hologramme d'un vaisseau généré par l'app à la montée à bord (StarBreaker, sur le PC) | Acceptée |
| [0010](0010-mise-a-jour-automatique.md) | Mise à jour automatique signée, proposée au lancement depuis les versions GitHub du dépôt | Acceptée |
| [0011](0011-identite-verriere.md) | Identité visuelle « Verrière » : verre bleu nuit, un seul accent, une mesure par tuile, écran Vol en scène autour du vaisseau | Acceptée |
| [0012](0012-profils-de-commandes.md) | Commandes : lecture croisée Joystick Gremlin et jeu, l'app écrit un profil neuf à charger en jeu, jamais les commandes en place | Acceptée |
| [0013](0013-assistant-ia.md) | Assistant : recherche et questions reconnues gratuites sur le PC, IA sur un clic avec la clé du joueur, plafonds, pas de contexte de jeu envoyé | Acceptée |
| [0014](0014-sticks-en-volume-et-menu-par-groupes.md) | Sticks modélisés en volume par l'app (remplacé par 0015), hologramme d'objet sur un clic, menu en quatre groupes, livraisons par trajet | Acceptée |
| [0015](0015-modele-3d-du-stick-telecharge-sur-un-clic.md) | Vrai modèle 3D du SOL-R (HOTAS Uplink) téléchargé chez son auteur sur un clic, jamais livré avec l'app ; remplace les sticks modélisés de la 0014 | Acceptée |
| [0016](0016-foip-et-suivi-du-visage.md) | FOIP et suivi de la tête réglés depuis l'app : réglages du joueur seulement, sur un clic, jeu fermé, avec retour en arrière | Acceptée |
| [0017](0017-lancement-centralise.md) | Lancement centralisé : une séquence d'étapes prépare Joystick Gremlin, HidHide, les réglages et le lanceur RSI sur un clic, par les moyens officiels de chaque outil | Acceptée |
| [0018](0018-ce-que-le-joueur-utilise.md) | L'app demande au premier démarrage si le joueur utilise des joysticks et une webcam, et retire ce qui ne lui sert pas | Acceptée |
| [0019](0019-trading-dessine-par-l-app.md) | Trading dessiné par l'app (liste et fiche), suivi des achats et des ventes rejoué depuis le journal de l'app ; la page v1 n'est plus montée dans Trading | Acceptée |
| [0020](0020-panneau-sur-telephone.md) | Un téléphone du réseau local devient un panneau tactile : page chiffrée servie par le PC, jumelage par QR code, éteint par défaut | Acceptée |
| [0021](0021-l-app-dit-quelle-version-elle-est.md) | Le numéro de version toujours visible dans le menu, l'origine de la construction (publiée, essai numéroté) écrite à la compilation | Acceptée |
| [0022](0022-trajet-suivi-pas-a-pas.md) | Un trajet tracé se suit étape par étape (Carte, tableau de bord, HUD, téléphone) avec les noms de la traduction installée ; le joueur trace la route lui-même, le jeu n'accepte aucune destination | Acceptée |
| [0023](0023-fiches-de-mission.md) | Une fiche par mission : étapes d'avance lues dans les fichiers du jeu, où trouver chaque objet, suivi par Game.log | Acceptée |
| [0024](0024-tenue-portee-et-alerte-de-climat.md) | La tenue portée vient du Game.log ; son hologramme est généré sur le PC ; alerte de climat sur place (mesure) et avant l'arrivée (relevés du joueur, sinon estimation) | Acceptée |
| [0025](0025-controle-apres-une-mise-a-jour-du-jeu.md) | Contrôle de l'app après chaque mise à jour du jeu, correctifs compris : fichiers dès l'installation, le reste pendant la première partie ; lecture seule | Acceptée |
| [0026](0026-raccourcis-clavier-en-jeu.md) | Raccourcis clavier en jeu : touches confiées à Windows, libres dans le jeu, qui ne pilotent que les fenêtres de l'app | Acceptée |
| [0027](0027-session-de-commerce.md) | Une route de commerce se prend et se suit ; la suite se déplie sur le temps de jeu (tournée à budget de temps, trois goûts du risque), recalculée à chaque vente ; relevés du joueur avant UEX ; prévu et obtenu gardés | Acceptée |
| [0028](0028-plan-de-soute.md) | La soute se voit case par case : grilles et tailles de caisse lues dans les fichiers du jeu, caisses de chaque achat lues dans le journal, rangement estimé par l'app, caisses conseillées qui tiennent vraiment | Acceptée |
| [0029](0029-vaisseaux-en-vraies-couleurs.md) | Les modèles du jeu (vaisseaux, tenues, objets) gardent leurs vraies textures, sont allégés une fois après l'export et restent en mémoire d'un écran à l'autre | Acceptée |
| [0030](0030-ecran-graphismes.md) | Réglages graphiques conseillés selon le PC et appliqués sur un clic, jeu fermé ; mesures par la télémétrie officielle, essai avant et après ; ReShade guidé, jamais livré ni installé | Acceptée |
| [0031](0031-pages-sur-les-boutons-des-sticks.md) | Les pages du Copilote s'ouvrent depuis les boutons libres des sticks : l'app les lit elle-même, se pose sur le jeu sans prendre le clavier et n'envoie rien au jeu | Acceptée |
| [0032](0032-voix-et-commandes-vocales.md) | Annonces vocales réglables une par une et commandes vocales au bouton tenu : moteur sur le PC dans un programme à part, une phrase pour une action, tout coupé d'origine | Acceptée |
| [0033](0033-blessures-et-pannes-localisees.md) | Blessures lues dans le Game.log et allumées sur la partie du corps ; pannes par système, allumées sur les vraies pièces du vaisseau ; la coque reste globale, rien n'est inventé | Acceptée |
| [0034](0034-reperes-et-entraide-sans-serveur.md) | Repères et entraide : position exacte par /showlocation tapé par le joueur, rotation des astres défaite, partage par un code texte sans serveur ni télémétrie | Acceptée |
| [0035](0035-personnage-du-joueur.md) | L'hologramme montre le personnage enregistré dans l'éditeur du jeu, couleurs calculées comme le jeu, avec la tenue lue en direct ; personnage et casque au choix du joueur | Acceptée |
| [0036](0036-tout-est-facultatif-et-retenu.md) | Chaque fonction, écran et étape de lancement se coupe ; choix gardés dans un fichier à part ; aucune écriture dans les fichiers du jeu sans un clic | Acceptée |
| [0037](0037-version-de-test-et-version-publique.md) | Deux canaux de mise à jour pour une seule app : versions de test numérotées par la CI, version publique réservée à ce que Nate a confirmé ; une fiche par nouveauté | Acceptée |
| [0038](0038-licence-et-notice-avant-installation.md) | Avant l'installation, une notice (ce que fait l'app, limites, données, contact) et la licence du SDK de Star Citizen ; le fichier est livré avec l'app | Acceptée |
| [0039](0039-aide-au-pose-et-au-depart.md) | Se poser et partir : contact mesuré sur toutes les trames, hauteur du train apprise par vaisseau, liste de départ cochée par le jeu ; l'app montre la touche et n'actionne rien | Acceptée |
| [0040](0040-versions-de-gremlin-et-de-hidhide.md) | Joystick Gremlin et HidHide : version installée, version publiée et avis tiré de nos notes ; un lien, jamais d'installation | Acceptée |
| [0041](0041-couleur-selon-la-marque.md) | L'accent de l'app peut suivre la marque du vaisseau, coupé d'origine ; les couleurs d'état ne changent jamais | Acceptée |
| [0042](0042-signaler-un-souci.md) | Signaler un souci : dernières minutes de l'app gardées en mémoire, rapport nettoyé et relu par le joueur, qui décide seul d'en faire quelque chose ; aucun relevé du jeu | Acceptée |
| [0043](0043-reglages-dans-un-fichier.md) | Réglages dans un fichier : liste blanche, pour soi ou pour un proche, chaque changement montré avant d'accepter, retour en arrière | Acceptée |
| [0044](0044-bugs-connus-au-bon-moment.md) | Les bugs reconnus par CIG sont rappelés au moment où ils comptent (vaisseau, lieu, mission, route par l'étoile), masquables un par un, avec une liste relue en ligne une fois par jour | Acceptée |
| [0045](0045-derniere-minute-avant-une-perte.md) | La dernière minute avant une perte vit en mémoire et ne s'écrit que sur une perte ou à la demande ; des faits mesurés, jamais un coupable ; tout reste sur le PC | Acceptée |
| [0046](0046-vehicules-au-sol-et-temps-restant.md) | Véhicules au sol nommés par leur siège quand le jeu n'envoie rien ; temps restant en oxygène, faim et soif estimé, réserve d'air apprise des sorties | Acceptée |
| [0047](0047-laisser-parler-le-vaisseau.md) | Le Copilote se tait sur ce que l'ordinateur de bord du vaisseau dit déjà : liste tirée des fichiers du jeu, réglage du jeu lu et jamais écrit ; un danger ne se tait pas sur un doute | Acceptée |
