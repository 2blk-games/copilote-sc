# 0027 · Une route se prend, et la suite se déplie seule sur le temps de jeu

Statut : acceptée (24 décembre 2026). Demandes de Nate, le même jour, pendant une partie : pouvoir choisir une route et la voir affichée ; qu'une fois finie l'app calcule les suivantes « de proche en proche » pour qu'on reste sur des routes intéressantes, selon le temps qu'il compte encore jouer ; plusieurs choix selon le risque ; garder les estimations affichées pour juger après coup de leur qualité. Il a aussi signalé qu'une route notée à 94 % de stock n'avait que 160 SCU sur 288, et que l'app lui reproposait le stock qu'il venait de vider.

## Constat

- **Une route ne se prenait pas.** Cliquer une ligne ouvrait sa fiche, rien de plus. L'onglet « Enchaînements » montrait cinq suites de deux ou trois trajets classées par profit horaire, sans lien avec ce que le joueur faisait ni avec le temps dont il dispose.
- **« La route suivante » ne regardait qu'un trajet devant.** Elle prenait la meilleure route au départ de l'arrivée, sans se demander où celle-ci mène.
- **Ce qui se fait ailleurs** (recherche du 24/12/2026) : Trade Dangerous (Elite Dangerous) règle le nombre d'étapes, le capital, un départ, une arrivée, un passage obligé, des exclusions, une marge d'erreur sur les prix et une réserve ; UEX filtre les routes (boucle, chargement automatique, légal) et montre le retour chargé. Aucun ne part du temps de jeu ni ne suit le joueur.
- **Le rythme auquel le jeu regarnit un stock n'est pas connu** pour la 5.0 : aucune source vérifiée. Il n'est donc écrit nulle part dans le calcul.
- **Le lieu d'un achat pouvait être faux** : le journal du jeu ne donne que le dernier inventaire ouvert (« TheCollectorAsteroid_Stanton4 » pour un achat fait à Terra Gateway).

## Décision

- **Une route se prend.** « Prendre » dans la fiche ou sur un départ proposé en fait la route en cours ; acheter en jeu la marchandise d'une route la lance aussi, sans clic. La bande « Ma session » la suit avec le journal : rejoindre, charger, livrer, vendre. Rien n'est envoyé au jeu.
- **Le joueur dit combien de temps il joue encore** (30 min à 4 h) et l'app le redemande quand ce temps est écoulé. Il peut dire où finir sa session : le temps d'y rentrer à vide est gardé.
- **La suite est une tournée à budget de temps** (`planSession`, `packages/trading/src/session.ts`), cherchée en faisceau. Chaque état est noté par ce qu'il a gagné plus la « rente » de sa position : ce qu'un lieu permet de gagner dans l'heure, deux trajets à l'avance, comptée à 60 % sur le temps restant. Une route qui paie bien mais laisse loin de tout est battue par une route un peu moindre qui pose devant la suivante. La position de fin compte un peu, pour la session d'après.
- **Trois goûts du risque** : Sûr (confiance ≥ 70 %, lieux sans risque), Équilibré (≥ 50 %), Gros gain (≥ 30 %, tout ce que les zones autorisent). Sans route en cours, l'app propose un départ par profil, tous différents.
- **Rien n'est figé.** Seul le premier trajet engage. À chaque vente la suite est refaite avec les prix du moment, la position et le temps restant. Un même stock n'est jamais compté deux fois dans un plan, et un stock vidé par le joueur n'est plus proposé pendant 90 minutes (prudence de l'app, pas une règle du jeu).
- **Ce que le joueur voit passe avant UEX.** Un achat qui ne remplit pas la place libre, alors que l'argent ne manquait pas, dit que le stock est à zéro : ce relevé du joueur remplace celui d'UEX jusqu'au prochain relevé plus récent (`applyStockSeen`). Le lieu d'un achat ou d'une vente est celui où la télémétrie voyait le joueur à ce moment-là, noté par l'app.
- **Un relevé récent pèse moins sur un stock instable** (`readingLife`, réglage `stockModel` 2, mis par l'app). Sa durée de vie passe de 6 h pour tous à 6 h × (part des relevés qui suffisaient)², entre 45 minutes et 6 h. Sans ce réglage, le calcul reste celui de la v1 et ses tests de parité tiennent.
- **Prévu et obtenu.** Chaque route prise garde ce que l'écran annonçait (stock, quantités, prix, profit, durée) ; pour une route lancée par un achat, c'est l'annonce d'avant l'achat. À la vente, l'app note ce qui s'est passé. Le Carnet de ventes les met côte à côte et mesure la qualité des annonces par tranche de confiance. Stockage local, copiable en texte.
- **Souplesse** : réserve à ne pas engager, « ne plus proposer » une marchandise ou un terminal, tri « sur ma session, suite comprise ».
- **Une soute mêlée se vend en entier** : « Tout vendre en un arrêt » classe les terminaux sur toute la cargaison ; les compléments donnent les caisses à demander.
- L'onglet « Enchaînements » est retiré. `computePlans` reste dans le paquet, pour la parité avec la v1.

- **Le lieu d'un achat se relit dans le journal de l'app** (ajout du 24/12 au soir, après la première partie) : la télémétrie y note chaque changement de lieu, dans la langue du jeu. `lieuxDuJournal` (`app/src/lib/marche.svelte.ts`) donne à chaque achat et à chaque vente le dernier lieu noté avant lui, ramené au terminal d'UEX par la carte du patch (« Porte de Terra » → « Terra Gateway (Stanton) »), par le code d'un point de Lagrange (« HUR-L5 ») ou, à défaut, gardé comme simple nom. Cela vaut pour les parties passées, écran Trading ouvert ou non. Le dernier inventaire ouvert (`lieu_inventaire`) ne sert plus que s'il n'y a aucun lieu de télémétrie : en 5.0 il restait sur « TheCollectorAsteroid_Stanton4 » pendant toute une route.

## Écarté

- **Écrire un rythme de réapprovisionnement** : pas de source vérifiée pour la 5.0.
- **Chercher la suite optimale exacte** : le problème est une tournée à budget de temps, coûteuse à résoudre exactement, et les prix changent avant la fin du plan. Le faisceau recalculé à chaque vente suffit.
- **Changer la formule de la v1 pour tous** : les tests de parité perdraient leur sens ; la nouvelle règle est un réglage.

## Limites

- Rien n'est essayé en jeu. Les seuils (60 %, 70/50/30 %, 90 minutes, durée de vie d'un relevé) sont des choix de départ : « Prévu et obtenu » sert à les régler sur des parties réelles.
- La route en cours n'avance que quand l'écran Trading est ouvert (c'est lui qui relit le journal). Elle n'est pas encore sur le HUD ni sur le téléphone.
- Le capital qui grossit à chaque vente n'est pas anticipé dans le plan : les mises sont celles du solde du moment, puis recalculées.
- Les caisses conseillées étaient les plus grandes que vendeur, acheteur et vaisseau acceptent, sans connaître la grille de la soute : l'ADR 0028 y répond.
