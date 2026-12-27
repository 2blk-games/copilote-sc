# 0040 · Les réglages du Copilote dans un fichier

Statut : acceptée (27 décembre 2026). Idée proposée sur le tableau de bord et acceptée par Nate, conception laissée à Claude.

## Contexte

Tout se règle dans l'app (ADR 0036). Changer de PC ou aider un proche à démarrer demandait de tout refaire à la main. Copier `preferences.json` n'est pas une réponse : il contient aussi des carnets, des repères et des chemins du PC.

## Décision

- **Une liste blanche** (`app/src/lib/partage-reglages.ts`) : chaque réglage transportable est décrit avec son nom, sa règle de validité et sa façon de se dire. Ce qui n'y est pas ne sort pas et n'entre pas.
- **Deux destinataires.** « Pour moi, sur un autre PC » emporte tout. « Pour quelqu'un d'autre » laisse le matériel, l'assistant IA, la flotte, les plans et les textes écrits par le joueur.
- **Jamais dans le fichier** : clé de l'assistant IA, mot de passe de télémétrie, téléphones reliés, dossiers du PC, micro et sortie son, journal, ventes, repères. Les textes libres passent par le nettoyage de l'ADR 0039.
- **L'import montre maintenant et après**, groupe par groupe, et n'écrit rien avant « Appliquer et relancer ». Une valeur inconnue ou hors limites est laissée de côté et comptée. Une touche qui volerait l'écriture à Windows est refusée.
- **Un retour en arrière** : les réglages d'avant l'import restent sur le PC, et un bouton les remet.
- **L'app se relance après un import** : ses écrans lisent leurs réglages en s'ouvrant. Elle attend que `preferences.json` soit écrit.
- Le fichier s'ouvre aussi depuis la première question de l'app.
- **Le moteur ouvre les fenêtres d'ouverture et d'enregistrement** : l'interface ne donne jamais de chemin.

## Écartés

- Un code à coller, comme pour les repères : trop long pour des réglages.
- Une synchronisation en ligne : il faudrait un serveur et un compte.
- Emporter les réglages du jeu (commandes, graphismes) : ils appartiennent au jeu, qui sait déjà exporter ses commandes.

## Conséquences

- Un réglage neuf doit être décrit dans `CHAMPS` pour voyager ; sans cela il reste sur le PC, ce qui est le côté sûr.
- Un réglage qui change de sens change d'identifiant ; un format incompatible monte `format`.
- **À confirmer sous Windows** : les deux fenêtres de fichier et la relance.
