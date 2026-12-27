# 0028 · La soute se voit case par case, rangée par l'app

Statut : acceptée (24 décembre 2026). Demande de Nate, le même jour, pendant une partie en Hermes : savoir quelles caisses prendre pour finir sa soute, et voir dans le Trading l'état de la soute « selon le vaisseau », si possible en direct, sinon par estimation.

## Constat

- **Les grilles de soute sont dans les fichiers du jeu.** Chaque vaisseau porte dans son équipement par défaut une ou plusieurs grilles (`CargoGrid`), dont le contenant donne les dimensions intérieures. Comptées en cases de 1,25 m, elles redonnent la contenance connue (Hermes : deux grilles de 4 × 18 × 2, soit 288 SCU ; 91 vaisseaux en 5.0.0, mêmes totaux que `equipement.json`).
- **Les tailles de caisse aussi** : 1, 2, 4, 8, 16, 24 et 32 SCU, toutes en cases entières (16 SCU = 2 × 4 × 2).
- **Le journal du jeu 5.0 donne les caisses de chaque achat** : « Cargo Box Data: boxSize[16.000000] | unitAmount[7] » sur la ligne `SendCommodityBuyRequest` (vu sur la partie de Nate du 24/12). La 4.10.3 ne le donnait pas.
- **Rien ne dit où une caisse est posée**, ni dans le journal ni dans la télémétrie. La place des grilles dans le vaisseau n'est pas dans le DataCore non plus.
- Le calcul des caisses par simple division se trompe : il annonçait « 9 × 32 » pour 288 SCU en Hermes, alors que chaque grille ne prend que quatre caisses de 32 et une de 16.

## Décision

- **Un paquet `donnees/patchs/<version>/soutes.json`**, produit par `atelier/soutes/extraire_soutes.py` : tailles de caisse, grilles, et pour chaque vaisseau ses grilles avec leur port. Source, date, version et confiance comme les autres paquets.
- **La règle `achat_marchandise` lit les caisses** (`caisses` : taille, nombre) ; `VERSION_REGLES` passe à 3 pour relire les parties déjà lues.
- **`packages/trading/src/soute.ts` range les caisses** : les plus grandes d'abord, grille après grille, du sol vers le haut, dans un sens ou dans l'autre, jamais sur du vide. Les caisses d'un lot sont celles du journal ; sinon l'app suppose les plus grandes que le vendeur propose, et l'écrit.
- **Le Trading dessine la soute vue de dessus** (`app/src/trading/Soute.svelte`) : dans « En soute », avec ce qui entre encore et le complément conseillé en pointillé ; dans la fiche d'une route, avec les caisses à demander pour cette route. Les caisses conseillées sont celles qui se rangent vraiment.
- Le dessin est propre à l'app ; rien n'est envoyé au jeu.

## Écarté

- **Suivre la place réelle de chaque caisse** : aucune source ne la donne.
- **Chercher le rangement optimal** : le rangement glouton retrouve le chargement réel de la partie du 24/12 et suffit à dire ce qui entre.

## Limites

- Le rangement affiché est une estimation : un joueur qui pose ses caisses autrement peut avoir plus ou moins de place.
- Les obstacles propres à un vaisseau (rampe, porte) ne sont pas dans les fiches.
- Un vaisseau dont les grilles ne redonnent pas la contenance annoncée par UEX n'a pas de plan (l'app le dit).
- Les caisses d'un lot en partie vendu ne sont plus connues : elles redeviennent supposées.
- Pas encore essayé en jeu depuis l'app.
