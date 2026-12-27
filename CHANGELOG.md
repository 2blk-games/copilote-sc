# Journal des versions

## À paraître

Rien n'est encore validé en jeu pour cette version.

- Tout est facultatif : Paramètres › Fonctions réunit ce que tu utilises (joystick, webcam, voix), les écrans du menu et ce que le Copilote fait tout seul. Coupe ce qui ne te sert pas, tes réglages restent si tu reviens dessus.
- Tes choix sont gardés dans un fichier à part, écrit à chaque changement. Les réglages de l'app s'enregistrent seuls : plus de bouton Enregistrer.
- Lancement : « Préparer et lancer » n'écrit plus rien dans les fichiers du jeu. Si la télémétrie est coupée, tu choisis de l'activer ou de jouer sans. Une étape qui ne te sert pas se laisse de côté, pour de bon.
- Premier démarrage : la voix se choisit comme le joystick et la webcam. Choisie, elle annonce peu et le micro reste fermé.
- Sur un autre PC : le jeu est cherché sur tous les lecteurs et dans le journal du lanceur RSI, et les données vont dans le dossier de l'app.

## 0.12.0 · Lancement en un clic, Graphismes, voix, entraide, téléphone, Trading suivi et Missions

Validée pour le jeu : 5.0.0 par tests et en images. Presque rien n'a encore été essayé en jeu : dis ce qui cloche.

- Lancement : « Préparer et lancer » vérifie sticks, HidHide, Joystick Gremlin, webcam et lien avec le jeu, puis ouvre le lanceur RSI. Sans joystick ni webcam, ces étapes disparaissent.
- Graphismes : l'app reconnaît ton PC, dit ce qui retient tes images par seconde, propose trois points de départ et mesure avant et après. ReShade est guidé, jamais installé par l'app.
- Voix : le Copilote annonce ce qui compte et répond quand tu tiens Inser ou un bouton de stick.
- Entraide : repères exacts avec `/showlocation`, retour guidé, dernière mort, appels à l'aide et dangers à partager par un code, sans serveur.
- Téléphone : un panneau tactile relié au PC, qui suit ce que tu fais et garde l'écran allumé.
- Trading : une route se prend et se suit, la soute se dessine case par case, le carnet garde le prévu et l'obtenu.
- Missions : une fiche par mission, avec ses étapes et où trouver chaque objet.
- Hangar : où acheter et louer, à quel prix, et les vues Quantique, Armes à pied, Armures, Soins, Vivres et Comparer.
- En jeu : raccourcis Alt + Inser, Alt + Suppr et Alt + Pause, pages du Copilote sur les boutons des sticks, vaisseau et tenue en vraies textures avec blessures et pannes à leur place.
- FOIP et suivi de la tête : le Copilote ne les rallume plus, deux interrupteurs les commandent.
- Après chaque mise à jour du jeu, le Copilote vérifie seul ses composants.

### Tout le détail

- Entraide (Session › Entraide) : garde l'endroit exact où tu laisses un vaisseau, une cargaison ou une grotte, et le Copilote t'y ramène avec la distance et le sens où tourner. Tape `/showlocation` dans le chat du jeu : il copie ta position, l'app la lit sur un clic, ou toute seule si tu l'allumes. La rotation des planètes est prise en compte. Pas encore essayé en jeu.
- Dernière mort : l'endroit où tu es tombé devient un repère. Précis si tu avais tapé `/showlocation` dans les dix minutes d'avant, sinon au dernier lieu que le jeu a annoncé.
- Appels à l'aide et dangers : demande des soins, du renfort, du carburant ou un transport, ou signale une interdiction. L'app prépare un message pour Discord, lisible par tous, avec un code pour ceux qui ont le Copilote. Un danger reçu te prévient s'il est sur ta route, sur la Carte, le HUD et à la voix, puis s'éteint après une heure. Aucun serveur ni compte ; rien de la télémétrie n'est partagé, comme le demande la licence de CIG, donc pas de groupe ni de position d'amis en direct.
- Voix, annonces : le Copilote peut dire ce qui compte pendant que tu voles (dangers, blessures, saut, arrivée, train, carburant, mission). Tout est coupé au départ. Choisis Discret, Normal ou Bavard, puis allume ou coupe chaque annonce une par une. Phrases courtes ou complètes, vitesse, volume, sortie audio, temps de calme entre deux phrases, silence au combat sauf danger. Une voix plus naturelle, avec dix timbres, se télécharge d'un clic (129 Mo).
- Voix, commandes : tiens Inser ou ton bouton de stick, parle, relâche. Pose une question (« combien de carburant ? »), change de page ou lance une action du jeu (« sors le train »). Une phrase lance une seule action, et le Copilote confirme ce qu'il a vu changer. Chaque commande se coupe à part, tu peux ajouter tes propres phrases, et un banc d'essai montre ce qu'il comprend sans rien envoyer au jeu. L'éjection, l'autodestruction, la sortie d'urgence et le largage de cargaison ne se lancent jamais à la voix. La compréhension se fait sur ton PC (488 Mo à télécharger), sans rien envoyer.
- Pages sur les sticks : ouvre Trading, Minage, Hangar, Plans, Missions ou la Carte depuis un bouton libre de tes sticks, sans lâcher le vaisseau. La page se pose sur le jeu et le même bouton la referme ; la molette crantée fait défiler les pages, et son appui ouvre celle qui va avec ce que tu fais. Chaque bouton se change en le pressant dans Paramètres, ou tout se coupe d'un interrupteur. Ton profil Joystick Gremlin et tes commandes du jeu ne changent pas, et l'écran Commandes montre où sont ces raccourcis.
- Blessures sur le corps : quand le jeu annonce une blessure, la partie touchée (tête, torse, bras, jambes) s'allume sur ton personnage, de l'ambre au rouge, avec sa gravité et la classe de lit médical à trouver. Elle disparaît au soin, à la mort, ou quand tu cliques « Soignée ». Le jeu la donne dans son journal, en anglais comme en français ; à confirmer à ta prochaine blessure.
- Pannes sur le vaisseau : un système en alerte (propulseurs, armes, boucliers, réacteurs, refroidisseurs, moteur quantique, radar) s'allume à sa vraie place sur le modèle, à travers la coque s'il est à l'intérieur. Le jeu ne dit pas quel endroit de la coque est touché : elle reste un pourcentage.
- Modèles 3D plus précis : ombres et lumière donnent du relief. Glisse pour tourner le vaisseau ou le personnage, molette pour t'approcher de ce que tu montres, double clic pour revenir. Chaque modèle déjà connu est refait une fois, en fond.
- FOIP et suivi de la tête : le Copilote ne les rallume plus. « Préparer et lancer » les réactivait à chaque fois, même coupés exprès. Coupés, ils sont maintenant un choix normal, sans rien à régler. Deux interrupteurs séparés les activent ou les coupent en un clic, jeu fermé, dans Paramètres › Webcam et tête et dans Lancement.
- Webcam et tête : les touches pour couper le suivi, recentrer et recalibrer s'affichent à leur place sur tes sticks. Une action sans bouton se pose avec « Mettre sur un stick ».
- Nouvel écran Graphismes : l'app reconnaît ta carte graphique, ton processeur et ton écran, et dit ce qui retient tes images par seconde (VSync, processeur, carte graphique ou mémoire vidéo). Trois points de départ (Fluide, Équilibré, Beau) s'adaptent à ta carte, et chaque réglage du jeu s'ajuste un par un. Rien n'est écrit sans ton clic, jeu fermé, et tes réglages d'avant peuvent être remis.
- Graphismes, mesures : un essai de deux minutes avant et après un changement dit s'il a vraiment servi. En jouant, l'app garde tes performances par version du jeu et par lieu, et te propose de les refaire après chaque mise à jour. Tout reste sur ton PC.
- Graphismes, aller plus loin : les étapes pour G-SYNC ou FreeSync avec la limite d'images conseillée chez toi, DLSS, Smooth Motion, et ReShade en dernier. ReShade est facultatif : l'app te guide et prépare un préréglage, elle ne l'installe pas.
- Téléphone, page Actions : plus aucun nom de touche coupé par « … ». Chaque libellé du jeu s'écrit en entier et la touche grandit. Les variantes d'une même fonction (activer, désactiver, ON/OFF) sont réunies dans un bloc qui porte son nom une seule fois : la famille Vol passe de 55 touches à 30 éléments. Deux touches ne portent plus jamais le même nom. Un long nom de vaisseau passe sur deux lignes.
- Interface, finitions : un seul bouton plein par écran, y compris au Trading où trois « Prendre » se disputaient l'attention, dans Lancement et dans Webcam et tête. La famille ouverte du Tableau › Actions porte le même repère que les autres listes de l'app. Dans les tableaux du Hangar, un prix ou un loueur inconnu se lit d'un tiret discret au lieu d'une phrase répétée à chaque ligne, et les rôles ne se replient plus sur quatre lignes.
- Listes longues : le bord d'une liste se fond là où il reste quelque chose à lire, en haut comme en bas. Sur le téléphone, où il n'y a pas de barre de défilement, c'est ce qui dit que la page Actions continue, et que la rangée des familles se poursuit sur le côté.
- Navigation : le Copilote retient la vue ouverte dans chaque écran (Trading, Session, Hangar, Plans, Minage, Graphismes) et te la rend au prochain lancement. Les boutons de côté de la souris et Alt + flèche gauche ou droite reviennent à l'écran d'avant et y retournent, comme dans un navigateur. Un écran s'ouvre toujours en haut de page.
- Clavier : dans une rangée d'onglets, les flèches gauche et droite passent à la vue voisine, Début et Fin vont aux bouts. Dans une liste (routes, plans, missions, fiches, étapes du lancement, familles d'actions), les flèches haut et bas passent à la ligne voisine. La recherche (Ctrl + K) rappelle ces touches.
- Texte coupé : sur le PC, un libellé coupé par « … » se lit en entier dans une bulle quand la souris passe dessus, partout dans l'app.
- Graphismes, Webcam et tête : la barre « Enregistrer dans le jeu » ne suit l'écran que s'il y a des changements à enregistrer. Sans changement, elle reste au bout de la page et ne couvre plus les réglages.
- Vaisseaux en vraies couleurs : l'écran Vol montre ton vaisseau avec sa peinture d'origine, ses marquages et ses vitrages, dans la bulle de son bouclier. Son contour vire à l'ambre puis au rouge quand la coque souffre.
- À pied, ton personnage porte ta vraie armure avec ses vraies textures : plaques, tissus, métal, casque. Son visage est celui du dernier personnage que tu as enregistré dans l'éditeur du jeu. Dans Plans, les objets ont aussi leurs textures, et une pièce d'armure se voit portée au lieu d'une simple caisse.
- Chaque vaisseau ou tenue déjà connu est refait une fois, en fond, la prochaine fois que tu t'en sers (10 à 30 secondes) ; l'ancien hologramme reste affiché en attendant.
- Changer d'écran ne fige plus l'app : un vaisseau, une tenue ou une roche déjà affichés restent prêts et ne sont plus relus à chaque fois. L'affichage 3D demande aussi beaucoup moins à la carte graphique.
- Après une mise à jour de Star Citizen, même un petit correctif, le Copilote le repère et vérifie ses composants : réglages du lien, commandes, traduction, webcam et fiches du jeu dès la fin de l'installation, puis journal, télémétrie, boutons d'action, missions, sauts et armure pendant ta première partie. Une bulle te prévient, le détail est dans Paramètres › Après une mise à jour.
- Hangar, vue « Acheter, louer » : tous les vaisseaux et les véhicules au sol qui s'achètent ou se louent, prix d'achat et prix d'un jour de location côte à côte, avec filtre, tri et liste des boutiques et des loueurs. L'Encyclopédie dit maintenant aussi quand UEX ne connaît aucun loueur, au lieu de ne rien afficher.
- Raccourcis en jeu, corrigé : ils ne faisaient rien pendant la partie, parce que Star Citizen coupe les raccourcis de Windows tant qu'il est devant. Le Copilote regarde maintenant lui-même les touches que tu as choisies, et aucune autre.
- Raccourcis en jeu : Alt + Inser met le Copilote devant le jeu, et un second appui te rend au jeu ; Alt + Suppr affiche ou masque le HUD ; Alt + Pause ouvre la recherche. Une touche pour la Carte peut s'ajouter. Tout se change dans Paramètres, qui prévient si le jeu ou un autre programme se sert déjà de la touche.
- Trading, « Ma session » : une route se prend. Clique « Prendre » sur un départ proposé ou dans une fiche, ou achète simplement la marchandise en jeu : la route devient ta route en cours, suivie étape par étape (rejoindre, charger, livrer, vendre). Dis combien de temps tu joues encore et quel risque tu acceptes (Sûr, Équilibré, Gros gain) : l'app déplie la suite jusqu'à la fin de ta session, en choisissant les routes qui te posent devant la suivante, et la refait à chaque vente. Tu peux aussi dire où finir ta session, garder une réserve, ou ne plus te faire proposer une marchandise ou un terminal. L'onglet Enchaînements disparaît, la suite est partout.
- Trading, plan de la soute : « En soute » dessine ta soute case par case, grille par grille, avec les caisses que tu as vraiment achetées (lues dans le journal du jeu), la place qui reste et la plus grande caisse qui entre encore. Les caisses conseillées pour compléter sont celles qui se rangent vraiment, dessinées en pointillé. La fiche d'une route montre les caisses à demander pour ton vaisseau (en Hermes : 8 × 32 et 2 × 16, pas 9 × 32). Grilles de 91 vaisseaux lues dans les fichiers du jeu 5.0 ; la place exacte de chaque caisse reste une estimation.
- Carnet de ventes : le lieu de chaque achat et de chaque vente vient du lieu que le jeu donnait à ce moment-là, relu dans le journal de l'app, y compris pour tes parties déjà jouées. Une route achetée à Terra Gateway et vendue à HUR-L5 n'apparaît plus comme « TheCollectorAsteroid_Stanton4 → TheCollectorAsteroid_Stanton4 », et retrouve sa durée et son profit prévu. Les noms de lieu traduits (« Porte de Terra ») sont reconnus.
- Trading : un stock que tu viens de vider n'est plus reproposé, ni dans les routes ni dans « Pour compléter ». La chance annoncée d'avoir le stock est plus prudente quand l'historique montre un stock instable (une route à 94 % n'avait que 160 SCU sur 288 le 24 décembre). Le lieu d'un achat est celui où le jeu te voit, plus le dernier inventaire ouvert.
- En soute : « Tout vendre en un arrêt » dit où vendre toute une soute mêlée d'un coup ; les compléments indiquent les caisses à demander ; les lots d'une même marchandise sont réunis.
- Carnet de ventes, « Prévu et obtenu » : chaque route prise garde ce que l'écran annonçait (stock, quantités, profit, durée), puis ce qui s'est vraiment passé. Le carnet mesure la qualité des annonces, et un bouton copie ces données pour les faire analyser.
- Interface affinée, sur le PC : l'onglet ouvert s'éclaire au lieu de s'afficher en aplat bleu, qui reste réservé au bouton principal de l'écran ; les nombres négatifs portent un vrai signe moins ; un écran qui n'a encore rien à montrer pose sa phrase au milieu de la place libre (Session, Hangar, Plans) ; un fondu bref accompagne le changement d'écran ; la barre de titre de la fenêtre passe en sombre sous Windows.
- Interface affinée, sur le téléphone : le cadenas ne se répète plus sur chaque touche. Verrou fermé, les touches sont posées à plat ; verrou ouvert, elles prennent toutes leur relief d'un coup. Ce qui tourne se lit à un voyant vert à gauche de la touche. La page ouverte porte le même voyant que l'écran actif dans le menu du PC. Cargaison et Combat n'ont plus de case vide, et la page change avec un fondu court.
- Listes déroulantes : dès qu'une liste est longue (vaisseau et lieu du Trading, vaisseau du minage…), tape un bout de nom au clavier pour la resserrer, avec ou sans accents, puis Entrée. « herm » suffit pour l'Hermes.
- Hangar : où acheter et à quel prix, directement sur chaque écran. Un vaisseau montre ses vendeurs et ses loueurs ; les armes, armures, moteurs quantiques, stylos et vivres ont une colonne de prix, et un clic ouvre la liste des boutiques avec le lieu, la distance depuis toi et la date du relevé. Tri par prix et filtre « En vente seulement ».
- Encyclopédie et Hangar : les prix UEX sont redemandés toutes les heures au lieu d'une fois par jour, et chaque prix porte sa date. Un relevé de plus d'un mois est signalé.
- Session, après relecture de ta partie du 23 décembre : quand le Copilote était ouvert avant le jeu, le solde et le lieu du début de partie n'étaient pas notés. C'est corrigé.
- Session et Journal : chaque saut quantique est compté, même quand le jeu n'écrit pas l'arrivée, avec sa durée et la part du plein brûlée. Un achat en boutique s'affiche avec le vrai nom de l'article.
- Journal : les parties jouées avec le Copilote fermé, ou lues par une version qui ne comprenait pas encore le jeu en français, sont complétées toutes seules, sans doublon. Les plus anciennes restent sur le bouton d'import.
- Commandes et énergie (PC et téléphone) : si le jeu accepte un appui mais que rien ne bouge en 5 secondes, le bouton le dit. Avant, il affichait « Envoyée » dans tous les cas.
- « Vol couplé » demande précisément couplé ou découplé, et affiche « Moteurs éteints » au lieu de « Découplé » quand les moteurs sont coupés.
- Vol, Énergie : les boutons − / + / Max restaient gris parce que Star Citizen ne laisse pas les applications régler la priorité d'énergie. À leur place, l'app montre ta propre commande, sur tes sticks ou au clavier. Les interrupteurs (tout, moteurs, boucliers, armes) restent utilisables. Même chose pour les leurres et les brouilleurs.
- Commandes du vaisseau (PC et téléphone) : « Portes » ouvre et ferme vraiment les portes. Avant, ce bouton ne faisait que les verrouiller ; le verrou a maintenant sa propre touche.
- Lancement : quand tout est vert, « Préparer et lancer » ouvre de nouveau le lanceur RSI. L'app le croyait ouvert dès que son programme tournait, même sans fenêtre. S'il est déjà ouvert, elle le remet devant.
- Lancement : « Lien avec le jeu » prévient quand l'option « Game Telemetry Actions » est éteinte dans le jeu. Un bouton gris dit pourquoi il l'est.
- Le numéro de version est toujours affiché en bas du menu, avec son état : « à jour », « mise à jour », ou « essai 150 » pour un installeur d'essai. Paramètres a une tuile « Version » : d'où vient cette version, quand elle a été compilée, et un bouton « Chercher une mise à jour ».
- Nouvel écran Missions : une fiche par mission, avec toutes ses étapes d'avance, les objets demandés et où les trouver (boutiques et prix UEX, butin, gisements), l'arrêt qui permet de tout acheter d'un coup, les lieux de livraison et ce qui fait échouer la mission. Les missions en cours suivent le jeu ; les autres se cherchent par titre ou par objet, pour préparer sa course. La page Mission du téléphone en montre une version courte.
- Missions, objectifs et achats sont maintenant lus quand le jeu est en français.
- Nouvel écran Lancement : « Préparer et lancer » vérifie tes sticks, les cache au jeu avec HidHide, ouvre Joystick Gremlin avec ton profil déjà actif, contrôle les vJoy, tes commandes et ta webcam, puis ouvre le lanceur RSI. L'écran a la forme des autres : où tu en es en haut, les étapes à gauche, l'étape choisie à droite avec ses réglages. Il s'ouvre sur la première étape qui te demande quelque chose.
- Lancement : l'app n'attend plus que les sticks dont ton profil se sert (elle comptait aussi les vJoy, d'où « 2 sticks sur 3 »). Un stick manquant est nommé et ne bloque plus la préparation. « Ce que voit le jeu » n'est prêt qu'une fois Gremlin ouvert et tes sticks bougés.
- Profils Joystick Gremlin : choisir celui du lancement, le dupliquer, l'ouvrir dans Gremlin pour le modifier.
- Essai des sticks en direct, vu comme le jeu les voit. Bouton pour remontrer tes sticks aux autres jeux.
- En option : tout préparer dès l'ouverture du Copilote.
- Au premier démarrage, le Copilote demande si tu utilises un joystick et une webcam. Ce que tu ne coches pas disparaît : écran Commandes, étapes HidHide et Joystick Gremlin, réglages FOIP. Ça se change dans Paramètres.
- Lancement : nouvelle étape « Lien avec le jeu » (dossier du jeu et télémétrie), utile aussi au clavier et à la souris.
- Paramètres, nouvelle vue « Webcam et tête » : l'app lit tes réglages FOIP et suivi de la tête, dit ce qui bloque et propose un réglage pour une simple webcam. Sensibilité, zones sans effet et moments où la tête est suivie se règlent au même endroit.
- Essai de la webcam dans l'app : image tournée comme dans le jeu, repère pour la tête, avis sur la lumière.
- Enregistrement sur un clic, jeu fermé, avec un bouton pour remettre les réglages d'avant.
- Carte : un trajet tracé reste actif partout et avance avec toi. L'app dit quel lieu viser dans la carte du jeu, copie son nom et ouvre la carte sur un appui maintenu, puis passe à l'étape suivante quand tu as traversé le portail. L'étape s'affiche aussi sur le tableau de bord, le HUD et le téléphone. Le jeu ne laisse aucune application poser la route à ta place : le dernier clic reste à faire dans sa carte.
- Carte : avec une traduction installée, ta position et ta destination étaient souvent perdues, parce que les lieux y ont d'autres noms (« Porte de Nyx » pour Nyx Gateway). L'app lit maintenant les noms de ta traduction.
- Ton téléphone devient un petit panneau tactile à poser sur le bureau : vitesse, coque, boucliers, réserves, saut quantique, santé, mission, minuteurs et grosses touches d'actions. À relier une fois dans Paramètres › Téléphone, en scannant un QR code ; rien à installer. Éteint par défaut.
- Téléphone : la page suit ce que tu fais (vol, combat, minage, chargement, à pied). Tu choisis laquelle s'ouvre dans chaque situation, sur le téléphone.
- Téléphone : l'écran reste allumé pendant que tu joues, comme devant une vidéo. Si le téléphone refuse, le panneau le dit.
- Téléphone, corrigé après le premier essai réel : les onglets ne passent plus par-dessus la jauge et les couleurs sont les bonnes. Un cadenas sur chaque touche dit qu'elle est verrouillée, et une action que le jeu ne propose pas se lit au lieu d'être un bouton gris.
- Téléphone : la page Énergie a une grosse touche par système (moteurs, boucliers, armes, tout le vaisseau). Le jeu n'ouvre pas aux applis la répartition de la puissance ni les leurres : le panneau le dit et montre ce qu'il reste de leurres. Combat gagne une touche « NAV / SCM ».
- Actions : si la liste des actions du jeu arrive vide, l'app la redemande au lieu de tout laisser gris.
- Téléphone : le Copilote vérifie que le pare-feu de Windows laisse passer le téléphone et l'ouvre sur un clic.
- Hangar, nouvelle vue « Quantique » : le moteur quantique de ton vaisseau, la distance qu'il franchit avec un plein, et pour un trajet (« Je pars de », « Je vais à ») le temps de saut, le carburant brûlé et la part du plein. L'app prévient quand un plein ne suffit pas.
- Tableau des moteurs de la même taille (vitesse, mise en route, repos, carburant, autonomie) avec « Essayer » pour voir ce que chacun change sur ton trajet.
- Hangar, nouvelle vue « Armes à pied » : les 45 armes de poing et d'épaule du jeu comparées (dégâts par tir et par seconde, cadence, chargeur, portée), avec un curseur « Distance de la cible » qui montre ce qu'il reste des dégâts de loin.
- Hangar, nouvelle vue « Armures » : ce que chaque classe arrête, et les ensembles triés par froid ou chaleur supportés. Tape la température qu'il fait dehors pour ne garder que les armures qui tiennent.
- Hangar, nouvelle vue « Comparer » : jusqu'à quatre vaisseaux côte à côte (dégâts, missiles, boucliers, blindage, vitesses, saut quantique, hydrogène, soute), la meilleure valeur de chaque ligne mise en avant. Ton vaisseau du moment et ceux de ta flotte s'ajoutent d'un clic.
- Trading, nouvelle vue « Loi » : là où tu es, ce qu'il est interdit de transporter, les substances contrôlées et leur seuil, ce que coûte la fourrière, et la liste des infractions du jeu avec leurs mérites de prison. Les montants des amendes ne sont pas montrés, les fichiers du jeu ne les donnent pas de façon sûre.
- Hangar, nouvelle vue « Soins » : quel stylo médical pour quel symptôme, le taux de drogue que chacun ajoute, et un compteur pour savoir combien tu peux encore en prendre avant la surdose. Le Copilote ne voit pas ton état, c'est toi qui comptes.
- Hangar, nouvelle vue « Vivres » : ce qui se mange et se boit, avec la faim et la soif rendues, les effets et leur durée, pour choisir quoi emporter. Un bouton écarte ce qui a un effet gênant ou de l'alcool.
- À pied : l'hologramme montre l'armure que tu portes vraiment, pièce par pièce, et change quand tu te changes. Le premier affichage d'une tenue demande quelques secondes ; en attendant, l'écran dit qu'il montre une armure d'exemple.
- À pied et téléphone : ce que ta tenue supporte (froid, chaleur, radiations) et la part des dégâts qu'elle arrête, avec son point faible.
- Alerte de climat : sur place, quand la température mesurée dépasse ce que ta tenue supporte ; et avant d'arriver sur une planète trop chaude ou trop froide. Avant l'arrivée, le chiffre est une estimation, remplacée par tes propres relevés dès que tu y as marché.

## 0.11.0 · Le Trading et le minage à pied refaits dans l'app

Validée pour le jeu : 5.0.0 par tests et en images. Pas encore essayée en jeu.

- Trading : l'écran est maintenant dessiné par l'app, comme les autres. Une ligne par route à gauche (produit, trajet, chance d'avoir le stock, durée, mise, profit), la fiche de la route choisie à droite : profit attendu, fourchette si la soute part pleine, déroulé du temps, prix au départ et à l'arrivée, chargement, produit de repli, route à enchaîner.
- Trading : « Ta situation » tient en une bande au-dessus des routes. Le vaisseau que tu pilotes, l'endroit où tu es et ton solde sont repris du jeu ; les réglages rares sont repliés dans « Réglages fins ».
- Trading : plus de dossier du jeu à reconnecter. Tes achats et tes ventes viennent du journal de l'app : l'encadré « En soute » dit où vendre ce que tu transportes et avec quoi compléter, le Carnet de ventes donne le profit réel de chaque trajet et ce qu'il apprend.
- Enchaînements : même forme, avec les étapes une à une et les trajets à vide.
- Minage, « À pied et au ROC » : refait lui aussi. Les gemmes du mode avec leur prix et leur meilleur acheteur, les planètes et lunes classées par ce que vaut un SCU ramassé, et la fiche de l'astre : ce qu'on y trouve, où vendre, sur place ou ailleurs. L'astre où tu te trouves est choisi d'office.
- Minage : les parts de chaque gemme viennent maintenant des fichiers du jeu 5.0, plus d'un tableau recopié à la main. Pyro passe de quatre astres à onze.
- L'ancienne page n'est plus dans l'app : tous les écrans parlent enfin le même langage.
- Tableau de bord : dans une tuile étroite, le journal écrit le détail sous le mot au lieu de le couper. La tuile Vitesse ne mord plus sur sa marge.
- Hangar, Minage, Plans, Encyclopédie : la source des données s'écrit partout pareil, « Fichiers du jeu 5.0.0, lus le 22 déc. ».

### Ce qu'il faut savoir

- Les lignes d'achat et de vente du journal du jeu n'ont été vues qu'en 4.10.3. Si la 5.0 les a changées, « En soute » et le carnet restent vides : à vérifier au premier trajet.
- Le carnet que l'ancienne page écrivait dans le dossier du jeu n'est plus tenu. L'historique vient du journal de l'app (importe tes anciennes parties depuis Session, onglet Journal).
- Minage à pied : les températures et l'air de chaque lune ne sont plus affichés. Ils venaient d'un relevé de la 4.10.3 qui n'a pas pu être revérifié pour la 5.0. « ROC plein » disparaît pour la même raison : le prix est donné par SCU.

## 0.10.2 · Le vrai SOL-R en 3D, et des Contrôles sans fausses alertes

Validée pour le jeu : 5.0.0 par tests et en images. Pas encore essayée dans l'app installée.

- Commandes : les sticks dessinés par l'app laissent la place au vrai modèle 3D du SOL-R, celui de l'app gratuite HOTAS Uplink (DeltaWerks), avec ses textures et ses inscriptions.
- Ce modèle n'est pas livré avec le Copilote, sa licence ne le permet pas : le bouton « Télécharger le modèle » le prend une fois chez son auteur (20 Mo) et le garde sur ton PC.
- Chaque commande a son repère sur le modèle, relié à son étiquette. On tourne le stick à la souris, et il se tourne seul pour montrer les gâchettes.
- Commandes, Contrôles : deux fausses alertes en moins. Quand une commande ou une inversion d'axe est déjà le réglage d'origine du jeu, le jeu ne l'écrit pas dans son fichier ; l'app la croyait perdue. Elle compare maintenant au réglage d'origine, dans les deux sens pour les inversions, et ne réclame plus les actions que le patch a retirées.
- Commandes, Contrôles : les commandes des écrans de bord (MFD), que le jeu efface à chaque chargement de profil, ont leur propre message, avec quoi faire.

### Ce qu'il faut savoir

- La 0.10.1 se trompait sur deux points : le socle n'est pas octogonal, et celui du stick gauche n'est pas tourné d'un demi-tour. Les deux socles sont identiques ; seule la poignée change de main.
- Supposé d'après la notice, pas vérifié sur un stick : le bouton 29 est l'appui sur le mini-stick, et les axes 7 et 8 sont ceux des deux molettes.
- DeltaWerks n'a pas été consulté. S'il retire son fichier, le téléchargement échoue avec un message ; ceux qui ont déjà le modèle le gardent.
- Sans le modèle, les étiquettes et le reste de l'écran marchent quand même.

## 0.10.1 · Des sticks qui ressemblent au vrai SOL-R 2

Validée pour le jeu : 5.0.0 par tests et en images. Pas encore essayée dans l'app installée.

- Commandes : le modèle 3D des sticks est refait d'après les photos des SOL-R 2 de Nate. Socle octogonal blanc au plateau noir, bague moletée, repose-main, poignée aux flancs en gomme, capot blanc en coin et façade noire couchée vers le pilote.
- Les commandes sont à leur vraie place : chapeaux 30 et 40 de part et d'autre du mini-stick, boutons orange 35 et 39, molette en bas de la façade ; gâchette noire au bout du capot, gâchette orange dessous, levier du petit doigt sur la poignée ; sur le socle, interrupteurs, boutons en losange, molette crantée, sélecteur 20 à 23 et curseur de poussée en biais.
- Le socle du stick gauche est tourné d'un demi-tour, comme sur le bureau.

### Ce qu'il faut savoir

- Aucun modèle 3D réutilisable du SOL-R 2 n'a été trouvé en ligne (Thrustmaster ne publie que des accessoires à imprimer) : le modèle reste fait par l'app, en formes simples.
- La place du bouton 29 et celle du curseur et du cadran de réglage ne se lisent pas sur les photos : elles sont supposées.

## 0.10.0 · Sticks en 3D, livraisons par trajet, menu rangé et pages aérées

Validée pour le jeu : 5.0.0 par tests et en images (tous les écrans photographiés avec un jeu simulé). Rien de cette version n'a encore été essayé dans l'app installée ni en jeu.

- Commandes : tes deux SOL-R 2 sont maintenant en volume. Glisse pour tourner un stick, clique une pièce (gâchette, chapeau, molette…) pour voir ce qu'elle fait dans toutes les couches ; le stick se tourne seul vers la pièce choisie. Tu peux n'afficher qu'un stick, et les commandes libres sont masquées tant que tu ne les demandes pas. Les fils des étiquettes ne partent plus de travers.
- Trading › Livraisons : dis « Je pars de » et « Je vais à » (un lieu, ou un astre et ses alentours) : l'app liste les contrats de transport faisables sur ce trajet, à l'aller et au retour. « Là où je suis » remplit le départ, et les contrats que tu as déjà acceptés sont marqués.
- Plans : la fiche d'un plan a un aperçu. « Voir en 3D » sort le modèle de l'objet depuis ton jeu, sur ton PC, et le garde pour la suite.
- Menu : dix écrans rangés en quatre groupes (En jeu, Métiers, Vaisseau, Savoir). Le Journal est dans Session, la Traduction dans Paramètres, le minage à pied et au ROC dans Minage, les Livraisons dans Trading.
- Toutes les pages ont plus d'air : marges plus larges, tuiles moins serrées, traits plus doux, tableaux alignés sur leur titre.
- Mise à jour : si tu as la 0.9.x, l'app te propose cette version toute seule au lancement.

### Ce qu'il faut savoir

- Le modèle des sticks est fait par l'app d'après des photos du produit : la place d'un bouton est approchée.
- Le jeu ne dit pas à l'app quels contrats sont proposés en ce moment : Livraisons montre ceux qui peuvent tomber sur ton trajet d'après les fichiers du jeu, à chercher ensuite au terminal.
- L'aperçu 3D d'un plan n'a pas encore été essayé sur un vrai jeu : si l'outil d'extraction ne sait pas sortir un objet, la fiche le dit.
- Trading garde ses calculs d'avant (routes, enchaînements, carnet) : seule l'enveloppe change dans cette version.

## 0.9.1 · Hangar plus juste, et ce que la première vraie tournée sous Windows a montré

Validée pour le jeu : 5.0.0 par tests, et pour la première fois par une tournée de tous les écrans dans l'app lancée sur Windows (sans le jeu).

- Hangar : les armes à distorsion ont leurs dégâts (le jeu les range dans l'explosion du projectile, pas dans son impact) ; le radar factice du jeu ne figure plus parmi les composants.
- Hangar : les armes vanduul (WEAK, WAR, WARLORD, WRATH…) ne sont plus proposées sur les autres vaisseaux : leur fiche dans le jeu exige un vaisseau précis. Les SF7E et SF7B restent proposées en taille 7 : leur fiche n'exige rien.
- Journal : une action envoyée au jeu porte le nom du menu Actions (« Lampe torche (ON/OFF) ») au lieu de son identifiant.
- Vérifié dans l'app lancée sur Windows, sans erreur : les quinze écrans, la recherche Ctrl+K, l'Encyclopédie avec les prix UEX, l'écran Commandes avec le vrai profil Joystick Gremlin, le 2e écran et un panneau détaché (plus de gel), le HUD (au-dessus des autres fenêtres, clics traversants, sans prendre le clavier). Reste à voir en jeu : le HUD par-dessus Star Citizen, les écrans en vol avec la télémétrie, un profil de commandes écrit par l'app.

## 0.9.0 · la nuit du 23 décembre : six nouveaux écrans et une grande relecture

Validée pour le jeu : 5.0.0 par tests, par relecture du code et en images (tous les écrans photographiés à quatre tailles avec un jeu simulé). Rien de cette version n'a encore été essayé dans l'app installée ni en jeu : la liste de ce qu'il reste à voir en jeu est dans le bilan de la nuit.

- Nouveaux écrans : Plans et Wikelo, Encyclopédie avec les Livraisons, Session, Hangar, et l'écran Commandes refait avec tes deux sticks.
- Recherche partout avec Ctrl+K (ou « Rechercher » en haut du menu), et assistant IA en option avec ta clé.
- HUD sur le jeu, éteint par défaut (Paramètres › HUD sur le jeu).
- L'app s'ouvre en grand et tous les écrans tiennent de 900 × 600 à 2560 × 1440 : plus rien de rogné sur Minage et Vol, plus de vide sur Général, Trading et Paramètres.
- Corrigé : ouvrir le 2e écran ou détacher un panneau pouvait figer l'app ; « Activer la télémétrie » pouvait vider un user.cfg qui n'était pas en UTF-8 ; l'écran Commandes restait vide avec un profil Joystick Gremlin réglé sur « Use Heuristic » ; l'app ne se rouvrait pas si le 2e écran était resté ouvert ; le lien « Page de l'auteur » de Traduction ne faisait rien.
- Corrigé aussi : pouls « de 78 à 78 », « 0 bpm » quand le jeu ne dit rien, voix « Boucliers tombés » boucliers éteints, journal en noms techniques, « Ma chasse » pour les plans à emplacements au choix.
- 152 commandes et 12 groupes que le jeu ne nomme pas en français ont maintenant un libellé du Copilote (l'anglais reste affiché dessous et cherchable).
- Assistant IA : ni ta position, ni ton vaisseau, ni ton solde, ni tes touches, ni tes rangs ne partent ; la dépense est réservée avant chaque envoi et les plafonds sont tenus par l'app, pas par l'écran.

### Écran Hangar

Validé pour le jeu : 5.0.0 par tests et en images. Les chiffres viennent des fiches du jeu lues le 23 décembre ; ils n'ont pas encore été comparés à ce que le jeu affiche.

- Nouvel écran « Hangar », en trois vues.
- Équipement : cherche un vaisseau (ou ouvre l'écran assis dans le tien) pour voir ses armes emplacement par emplacement, ses boucliers, ses missiles et ses composants d'origine. Change une arme dans la liste de celles que l'emplacement accepte, ou pose la même partout : les dégâts par seconde du pilote et des tourelles se recalculent, avec l'écart par rapport à l'origine.
- Armes : toutes les armes de vaisseau du patch dans un tableau, à filtrer par taille et par genre (énergie, munitions, type de dégâts) et à trier par dégâts par seconde, dégâts par tir, portée, vitesse du projectile ou cadence.
- Ma flotte : la liste de tes vaisseaux, tenue par toi, avec un surnom, une note, l'équipement que tu as choisi pour chacun et le dernier endroit où le journal t'a vu le quitter. L'app propose d'ajouter les vaisseaux que tu as pilotés.
- Ce sont des valeurs de base (dégâts d'un tir multipliés par la cadence) : la surchauffe, la réserve d'énergie, les réglages de puissance et la résistance de la cible ne sont pas comptés. Les prix restent dans l'Encyclopédie. L'app ne monte rien dans le jeu.

### HUD sur le jeu

Compilé et vérifié par tests ; le contenu est vu en image avec un état simulé. La fenêtre transparente elle-même n'a pas encore été essayée sur Windows ni en jeu.

- Un petit cadre posé par-dessus le jeu (Paramètres › HUD sur le jeu), dans le coin de l'écran principal que tu choisis : temps restant du saut quantique, objectif de la mission, zone et armistice, minuteur le plus proche, prochain arrêt de ta tournée. Une alerte (missile, boucliers tombés, coque, oxygène, santé, carburant, minuteur terminé) prend toute la place cinq secondes.
- Il laisse passer la souris, ne prend jamais le clavier, et ne dessine rien au menu ou hors partie. Deux formes : trois lignes ou une seule ligne.
- Rien n'est injecté dans le jeu : c'est une fenêtre de Windows toujours devant (ADR 0004). Si elle ne se voit pas en « Plein écran », passe le jeu en « Fenêtré sans bordure ».

### Écran Session

Validé pour le jeu : 5.0.0 par tests et en images avec un journal simulé. Aucune valeur de jeu nouvelle : tout vient du journal de l'app ou de ce que tu saisis.

- Nouvel écran « Session », en six vues.
- Bilan : ce que la partie a rapporté, le gain par heure, le temps de jeu, les missions réussies et le livre de comptes (chaque changement de ton solde, avec son motif quand le journal du jeu le laisse deviner : mission, vente, achat). Les sessions d'avant se relisent, et un bouton copie un résumé en texte.
- Partage : gains de la sortie, frais remboursés d'abord, parts par équipier (une part et demie pour le pilote, par exemple), qui tient la caisse et combien virer à chacun. L'app ne fait aucun virement et n'envoie rien.
- Minuteurs : raffinage, vaisseau réclamé, rendez-vous. Tu recopies la durée affichée par le jeu (« 1h30 », « 45 », « 2j 4h »), l'app compte même fermée et annonce la fin par une bulle, et à voix haute si la voix est active.
- Tournée : recopie les lots de tes contrats de livraison, l'app les fusionne en une suite d'arrêts (quoi charger, quoi livrer, SCU à bord), dans la limite de ta soute, du plus proche au plus loin d'après la carte. « Arrêt fait » coche tout d'un coup.
- Mes affaires : où tu as quitté chacun de tes vaisseaux pour la dernière fois (lu dans le journal du jeu), ce que tu as laissé où (noté par toi, rangé par lieu, avec recherche) et tes notes de bord.
- Objectif : note le prix de ce pour quoi tu économises, le bilan dit ce qu'il manque et en combien d'heures au rythme de la session.
- Avant de partir : une liste à cocher, que tu écris à ta façon.
- Tableau de bord : nouvel onglet « Session » (aussi sur le 2e écran) avec deux panneaux détachables, Minuteurs et Tournée (prochain arrêt, quoi charger et livrer, « Arrêt fait »).

### Recherche Ctrl+K et assistant IA

- Recherche partout dans l'app avec Ctrl+K (ou « Rechercher » en haut du menu) : lieux, minerais et plantes, plans, échanges Wikelo, commandes, en français ou en anglais, fautes de frappe tolérées. La fiche s'affiche à côté et Entrée ouvre le bon écran.
- Réponses toutes faites, calculées sur ton PC et gratuites : « où trouver de l'ouratite », « hadanite à la main », « quelle touche pour le train d'atterrissage », « plan arrowhead », « raffinerie la plus proche », « où réparer ». Les lieux sont triés depuis l'endroit où tu es, calcul fait sur ton PC.
- Assistant IA en option (ADR 0013) : avec ta clé API Claude, gardée dans le coffre de Windows, tu peux poser une question libre. Elle ne part que si tu cliques sur « Demander à l'IA », le coût estimé est affiché avant et le coût réel après. L'IA lit les données du Copilote et, si tu l'autorises, cherche sur trois sites vérifiés. Ta position, ton vaisseau, ton solde, tes touches et tes rangs ne sont jamais envoyés : pour « le plus proche », c'est la recherche gratuite qui répond.
- Réglages dans Paramètres : modèle (Haiku 5.5 par défaut, Sonnet 5.6 ou Opus 5.6), plafond par mois (5 $ par défaut), recherche web. Une réponse déjà payée est gardée : la reposer est gratuit.
- Pas encore essayé avec une vraie clé ni en jeu : vérifié par tests et avec une API simulée.

### Encyclopédie du jeu

- Nouvel écran « Encyclopédie » : une seule barre de recherche, en français ou en anglais, sans se soucier des accents ni d'une faute de frappe. Elle cherche parmi 11 000 fiches : objets, armes, armures, vaisseaux et véhicules, minerais et gemmes, lieux, contrats, plans.
- Chaque fiche dit ce que c'est (fabricant, taille, caractéristiques et description du jeu) et où le trouver : boutiques qui le vendent ou le louent avec leur prix, caisses et adversaires qui peuvent le donner avec une chance estimée, astres et champs d'astéroïdes où le miner avec la part des gisements.
- Les prix et les boutiques ne sont pas dans les fichiers du jeu : ils viennent de UEX, relevés par les joueurs, et sont affichés avec la date du relevé. Tout le reste vient des fichiers du jeu 5.0.0.
- Vue « Livraisons » : choisis d'où tu pars ou bien où tu vas, l'app liste les contrats de transport de fret qui peuvent y passer, regroupés par lieux possibles à l'autre bout, pour accepter ensemble ceux qui font le même trajet. 630 contrats lus dans les fichiers du jeu. Le serveur tire le vrai trajet et fixe la paie : l'app montre ce qui est possible, pas ce qui est proposé à l'instant.
- Depuis un minerai on ouvre la fiche de la lune, et depuis une lune celle de chaque minerai qu'on y récolte.

### Plans, récompenses et Wikelo

- Données 5.0.0 des plans de fabrication, des contrats qui les donnent et des échanges Wikelo, avec recherche, conditions de rang et liste de chasse.
- Nouvel écran « Plans » : quatre vues, Plans (recette, contrats qui donnent le plan, chance, rang demandé, effet de la qualité), Wikelo (ce qu'il demande, à cocher), Ma chasse (total de ce qu'il reste à réunir et où le miner), Mes rangs (à recopier du mobiGlas). Les plans reçus en jeu se cochent seuls.
- Panneau « À gagner » dans Général : ce que tes contrats en cours peuvent rapporter.
- L'app reconnaît le type de chaque contrat accepté (Game.log), donc ses récompenses possibles.

## 0.8.0 (préversion, reprise dans la 0.9.0) · tes deux sticks à l'écran, et de quoi changer tes commandes

Validée pour le jeu : 5.0.0 par tests et sur les vrais fichiers de commandes de Nate (profil Joystick Gremlin pour deux SOL-R 2, commandes du jeu 5.0). Pas encore d'essai dans l'app installée ; aucun profil écrit par l'app n'a encore été chargé en jeu.

- Écran Commandes refait (ADR 0012) : tes deux SOL-R 2 dessinés côte à côte, manche et socle, et à côté de chaque bouton, chapeau, gâchette ou interrupteur, l'action qu'il déclenche. On ne montre qu'une situation à la fois (Vol, Combat, Minage, Récupération, Tourelle, Véhicule au sol, À pied, Social et caméra) et qu'une couche à la fois (normale, Modificateur quand tu tiens le levier du petit doigt, Nav, Auxiliaire). Un bouton libre se voit tout de suite.
- L'app lit ton profil Joystick Gremlin : elle sait quel bouton physique envoie quelle entrée au jeu, y compris les appuis courts et longs. Sans Joystick Gremlin, elle lit les sticks en direct.
- Recherche : tape « train d'atterrissage », « landing gear » ou « missile », la liste dit où est l'action et un clic allume le bouton sur le dessin, dans la bonne situation et la bonne couche. Touche « / » pour y aller.
- Clique un bouton : tout ce qu'il fait, couche par couche, avec la façon d'appuyer (appui, appui bref, maintien, double appui). De là tu peux déplacer une action sur un autre bouton, en ajouter une ou en retirer une.
- Les modifications s'accumulent, puis « Écrire le profil » crée un nouveau profil à charger en jeu. L'app ne touche ni au fichier que le jeu applique ni à Joystick Gremlin, et garde une copie de tes commandes d'avant.
- Contrôles automatiques : commandes qui n'existent plus dans ce patch, commandes posées sur une entrée qu'aucun bouton n'envoie, actions qui partent ensemble sur le même bouton, et ce que le jeu n'a pas gardé du profil que tu avais chargé.

## 0.7.0 (préversion, reprise dans la 0.9.0) · nouvelle identité « Verrière », écran Vol en scène

Validée pour le jeu : 5.0.0 par tests et état simulé (croisière, combat, saut quantique, vaisseau posé, à pied, sans jeu). Pas encore d'essai en jeu de cette version.

- Toute l'app change d'habit (ADR 0011, qui remplace « Laiton ») : fond bleu nuit, tuiles en verre sombre, un seul accent bleu glacier, vert, ambre et rouge réservés aux états, police Archivo, un picto par titre. Une tuile porte une mesure : grand chiffre, unité, barre fine, mot d'état.
- Écran Vol refait autour du vaisseau : l'hologramme est posé de trois quarts sur un plateau gradué, dans la bulle alvéolée de son bouclier. Chaque face prend la couleur de son niveau et porte son étiquette ; une face qui encaisse s'illumine. Bandeau pendant un saut quantique ou une alerte missile.
- Le copilote parle : sous le vaisseau, un conseil (une seule chose, la plus pressante) ; au pied de la fenêtre, une phrase d'état, les dix voyants du vaisseau, la liaison avec le jeu, le solde et l'heure. Tes vitaux (pouls, soif, faim) restent en haut à droite.
- Instruments à gauche en tuiles : vitesse et boost, altitude, vitesse verticale, ruban de cap, charge en G, hydrogène, carburant quantique. À droite : coque et boucliers, armes (les armes identiques se regroupent), leurres et brouilleurs.
- Énergie : une ligne par système, avec sa bascule. Moteurs, boucliers et armes ont en plus − / + / Max, qui envoient les réglages de priorité du jeu. Le jeu ne propose aucun réglage pour le refroidissement, les capteurs, le support de vie et la gravité, et il ne renvoie pas le niveau réglé : l'app ne l'affiche donc pas.
- Commandes rapides : feux, train, VTOL, vol couplé, portes, prêt au vol, largage de leurres et de brouilleurs. Comme pour le menu Actions, rien ne part sans ton appui, verrou ouvert ; un bouton reste grisé tant que le jeu n'annonce pas son action.
- Les onglets passent dans une barre en haut. Général ouvre sur un bandeau « Tu es ici » (lieu, ta place, mission, gain de la session) ; les grands cadrans ronds de Général et de Trading sont retirés. À pied range les constantes et l'environnement en tuiles. La carte et le menu Actions prennent les nouvelles couleurs.
- Boucliers éteints (vaisseau posé, émetteurs coupés) : l'app dit « coupés » au lieu de crier « bouclier à 0 % ».

## 0.6.0 · mise à jour automatique

Validée pour le jeu : 5.0.0 (aucun changement lié au jeu).

- L'app se met à jour toute seule : au lancement, si une version plus récente est publiée, une bulle propose « Mettre à jour ». Un clic télécharge, installe et relance l'app. Rien ne s'installe sans ce clic. ADR 0010.
- C'est la dernière fois qu'il faut lancer un installeur à la main.

## 0.5.3 · l'interface après le premier essai en jeu

Validée pour le jeu : 5.0.0 par tests et état simulé, avec les modèles générés sur le PC de Nate (pas encore d'essai en jeu de cette version).

- Toute l'app se met à l'échelle de la fenêtre : dessinée pour 1600 × 900, elle grossit d'un bloc sur un écran plus grand (2560 × 1440 : tout est 1,6 fois plus grand) au lieu de rester petite avec du vide autour.
- Écran Vol refait : ruban de cap gradué qui défile, vitesse, montée ou descente, altitude et charge en G, trois réservoirs en mini-cadrans (hydrogène, quantum, boost), voyants d'état. À droite, les systèmes sous tension en grille de voyants avec les portes et les phares, puis les armes (prête, en charge, coupée) et le stock de leurres et de brouilleurs. La plaque Quantum montre le lancement et le calibrage.
- Hologramme : le modèle se trouve par la classe du vaisseau donnée par le jeu. S'il manque, l'écran dit « Génération de l'hologramme… » puis l'affiche dès qu'il est prêt, sans redémarrer ; si la génération rate, il dit pourquoi.
- Écran À pied : le pouls est une courbe des deux dernières minutes, qui avance d'un point par seconde. Le faux électrocardiogramme et son trait bleu qui courait sont retirés.
- Écran Actions refait en menu : familles à gauche avec un picto et le nombre d'actions (Vol, Énergie et lumières, Armes et défense, Ciblage et scan, Minage et recyclage, Sièges et écrans, À pied et EVA, Véhicule au sol…), actions rangées par rubrique du jeu à droite, recherche, favoris gardés d'une fois sur l'autre. Les noms viennent des textes français du jeu ; quand le jeu n'en a pas, c'est le nom anglais.
- Ce que le jeu ne donne pas : les blessures par membre ne sont pas dans la télémétrie 5.0.4 (santé globale seulement), donc pas de combinaison qui s'allume en rouge. Un vaisseau à bouclier « bulle » (le Clipper par exemple) n'envoie qu'une face : une seule ligne de bouclier est alors normale.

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
