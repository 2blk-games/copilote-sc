# 0019 · Le Trading dessiné par l'app, le suivi rejoué depuis son journal

Statut : acceptée (23 décembre 2026). Nate, après la 0.9.1 : le Trading est « encore sur l'ancien système », à améliorer « grandement », et l'interface doit être plus aérée et cohérente d'un écran à l'autre. Après la 0.10.2 il a demandé de poursuivre ce polissage. La forme retenue ici est le choix de Claude ; Nate la voit en images avant toute publication.

## Contexte

- L'écran Trading montrait la page v1 (`app/public/trading-v1/index.html`) dans un cadre, seulement rhabillée aux couleurs de l'app : une colonne de réglages, puis des cartes de cinq paragraphes et huit pastilles chacune. C'était le seul écran qui ne parlait pas le langage des autres (tuiles, liste et fiche, tableaux).
- Pour suivre les achats et les ventes, la page demandait de **reconnecter le dossier du jeu** dans le cadre, alors que l'app lit déjà Game.log pour son journal. Deux lectures du même fichier, deux états.
- Le calcul des routes était déjà porté en TypeScript pur (`packages/trading`, parité exacte avec la v1 sur 600 jeux aléatoires) mais pas branché.

## Décision

- **L'app dessine le Trading.** Routes, Enchaînements, Carnet de ventes et Méthode sont des vues Svelte (`app/src/trading/`) faites des mêmes pièces que les autres écrans. La page v1 n'est plus montée dans Trading.
- **Liste à gauche, fiche à droite**, comme Plans et Hangar : une ligne par route (produit, trajet, chance d'avoir le stock, durée, mise, profit), et la fiche de la route choisie range le reste du plus décisif au plus fin (profit attendu, fourchette soute pleine, déroulé du temps, départ, arrivée, chargement, repli, suite). Aucun chiffre de la v1 n'est perdu ; il est rangé au lieu d'être écrit en phrases.
- **« Ta situation » en une bande** au-dessus des résultats (vaisseau, position, mise, zones), les réglages rares repliés. Le vaisseau piloté, la position et le solde sont repris du jeu quand il les donne.
- **Le suivi rejoue le journal de l'app** (`packages/trading/src/suivi.ts`, fonctions pures) : achats, ventes, refus, lieux et sauts quantum sont des événements déjà écrits par `crates/gamelog`. La soute, le carnet, la vitesse quantum mesurée et le facteur de durée se recalculent à chaque lecture ; plus rien à connecter, plus d'état caché à tenir en phase.
- **Ce qui dépend des prix du moment est noté une fois**, sur le PC : le profit annoncé d'une vente et le prix affiché d'un achat ne valent qu'aux prix UEX de l'instant, donc l'app les note pour ce qui arrive pendant qu'elle tourne (15 minutes au plus après l'événement), jamais après coup pour l'historique importé.
- **Mêmes sources que la v1** : prix, stocks, terminaux et vaisseaux par l'API publique d'UEX, noms de marchandises et vitesse quantum par l'API du Star Citizen Wiki, lecture seule, sans compte, rien du joueur envoyé. Les deux adresses étaient déjà les seules autorisées par la politique de contenu.
- **Mêmes clés de stockage local que la v1** pour les réglages, les prix gardés et l'historique : le joueur retrouve ses réglages.

## Conséquences

- Le calibrage change de nature : la v1 corrigeait ses facteurs vente après vente et les gardait ; l'app les recalcule sur tout le journal avec les réglages du moment. Le résultat est reproductible et testé, mais n'est pas chiffre pour chiffre celui que la v1 affichait.
- La vitesse quantum est mesurée sur les sauts du vaisseau piloté seulement : changer de vaisseau ne garde pas la vitesse de l'ancien.
- Le carnet de la v1 (fichier `CopiloteSC` écrit dans le dossier du jeu, import des `logbackups`) disparaît : l'historique vient du journal de l'app et de son import des anciennes parties (écran Session). L'app n'écrit plus rien dans le dossier du jeu pour le Trading.
- Les règles Game.log d'achat, de vente et de refus de marchandise n'ont été vues qu'en 4.10.3 : si la 5.0 a changé ces lignes, la soute et le carnet restent vides sans autre effet. À vérifier au premier trajet en jeu.
- La table des distances reste dans `packages/trading/src/tables.ts` (valeurs de la v1, 4.10.3) : à déplacer dans un paquet de données de patch.
- **Le minage à pied et au ROC suit le même chemin** (onglet de l'écran Minage, `app/src/minage/AuSol.svelte`) : gemmes du mode, astres classés à gauche, fiche à droite. Les parts par astre ne sont plus une table écrite dans la page (valeurs de la 4.10.3) : elles viennent du paquet `gisements.json` du patch, lu dans les fichiers du jeu, et `packages/minage/src/recolte.ts` en tire la valeur moyenne d'un SCU avec les prix de vente d'UEX que l'app lui donne. Pyro passe de quatre astres à onze.
- **La page v1 est retirée de l'app** (`app/public/trading-v1/`, `TradingV1.svelte`) : plus rien ne la monte.
- Trois choses de la v1 ne sont pas reprises, faute d'une source vérifiée pour la 5.0 : les conditions de surface de chaque lune (températures et air relevés sur un wiki en 4.10.3, table retirée de `packages/trading`), la contenance du ROC (« ROC plein »), et les conseils de vente écrits à la main. Les seuils « Garde tout / Correct / Bof » disparaissent aussi : l'écran classe par prix au lieu de juger.
