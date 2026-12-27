# 0045 · La dernière minute avant une perte

Statut : acceptée (27 décembre 2026). Idée « derniere-minute » du tableau de bord, acceptée par Nate le 27 décembre 2026.

## Contexte

Après un vaisseau perdu ou une mort, le joueur ne sait souvent pas ce qui a lâché en premier. La télémétrie le dit, vingt fois par seconde, mais rien ne la gardait. La licence du SDK veut que ces données restent sur le PC et ne soient pas regroupées entre joueurs.

## Décision

- **Une boîte noire en mémoire.** Le moteur garde environ deux minutes de relevés, quatre par seconde, et rien d'autre : boucliers face par face, coque, vitesse, hauteur au-dessus du sol, g, boost, alertes, leurres restants, santé, oxygène, pouls. Rien ne s'écrit tant qu'il n'arrive rien.
- **Un film par perte** : de 60 secondes avant à 5 secondes après, écrit dans le journal local (table `mesures`, genre `perte`, clé = l'heure de la perte). Une mort dans la minute qui suit la perte du vaisseau complète le même film.
- **Trois signes d'une perte** : la coque passe à zéro sur le même vaisseau ; le joueur quitte les commandes en plein combat (10 % de coque perdus dans les 20 dernières secondes) ; le jeu annonce une mort, par la télémétrie ou le Game.log.
- **30 films gardés**, plus ceux que le joueur épingle. Il peut aussi garder la minute passée sans rien avoir perdu, écrire une note, effacer.
- **Des faits, pas de coupable.** L'écran dit ce qui a été mesuré et dans quel ordre. La télémétrie ne donne ni l'attaquant ni son arme : l'app ne les suppose pas. « Sans doute une collision » n'apparaît que pour une coque perdue d'un coup, à plus de 30 m/s, près du sol. Des boucliers coupés par le joueur ne sont pas un coup reçu.
- **Coupable d'un clic** dans Paramètres › Fonctions (`sansBoiteNoire`), comme tout le reste (ADR 0036). Le compte des pertes dans le journal, lui, reste : l'historique en a besoin.

## Écarté

- Enregistrer la partie entière : des dizaines de mégaoctets par soirée pour une minute utile.
- Enregistrer l'image du jeu : lourd, et les logiciels de capture le font déjà.
- Les voyants `hit` et `misl` pour dater les coups : `hit` est soupçonné de fausses alertes. Les coups se lisent dans les baisses de bouclier et de coque ; `misl` ne sert qu'à dire qu'une alerte était allumée.
- Partager un film : ce serait de la télémétrie envoyée hors du PC.

## Conséquences

- Rien n'a encore été vu sur une vraie perte. À vérifier en jeu : la coque passe-t-elle bien par zéro à la destruction, ou le vaisseau disparaît-il avant ; l'heure de la mort ; l'éjection.
- La télémétrie coupée, il ne reste d'une mort que son heure et son lieu.
- Un film pèse quelques dizaines de kilo-octets.
