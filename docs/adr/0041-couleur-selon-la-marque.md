# 0041 · La couleur d'accent peut suivre la marque du vaisseau

Statut : acceptée (27 décembre 2026, idée du tableau de bord retenue par Nate, conception laissée à Claude)

## Contexte

L'identité « Verrière » ([ADR 0011](0011-identite-verriere.md)) a un seul accent, le bleu glacier. L'idée : qu'il prenne la couleur de la marque du vaisseau où l'on monte.

## Décision

- **Coupé d'origine.** Trois choix dans Paramètres › Réglages : bleu glacier, suivre le vaisseau, ou garder une marque tout le temps.
- **Seul l'accent change.** Le vert, l'ambre et le rouge disent un état et ne bougent jamais. Aucune teinte de marque ne s'en approche : un test mesure l'écart, et la lisibilité sur le verre comme sous un texte sombre. L'hologramme garde sa couleur.
- **Des teintes choisies par nous**, dans `app/src/lib/couleurs.ts`. Ce ne sont pas des valeurs du jeu. Aucun logo ni visuel de CIG.
- **La marque vient de la classe du vaisseau** (`DRAK_…`). Marque inconnue : bleu glacier.
- **Quatre secondes avant de revenir au glacier** en descendant, pour ne pas clignoter sur une donnée perdue.
- **Une seule source** : `--rvb-accent` dans `tokens.css`, dont tout l'accent découle. Le HUD, les panneaux détachés, la carte et le téléphone suivent.

## Écartés

- Le gris d'Aegis ou l'orange de Drake : l'un éteint l'interface, l'autre se confond avec une alerte.
- Changer aussi le fond : la lisibilité serait à revoir pour chaque marque.

## Conséquences

- Un écran n'écrit jamais l'accent en dur : `var(--c-accent)`, ou `rgba(var(--rvb-accent), 0.2)` pour une transparence. Un test le refuse.
- Une nouvelle marque dans le jeu s'ajoute à `couleurs.ts` ; un test signale un vaisseau du paquet sans marque.
