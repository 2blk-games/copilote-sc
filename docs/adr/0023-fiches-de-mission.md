# 0023 · Une fiche par mission, avec toutes ses étapes d'avance

Statut : acceptée (23 décembre 2026). Demande de Nate : pendant une mission Wikelo, l'app n'affichait que « étape 1 sur 2 », sans la suite ni l'endroit où trouver les objets demandés.

## Contexte

- La télémétrie ne donne que l'objectif suivi du moment. Les étapes suivantes n'y sont pas.
- Les fichiers du jeu décrivent, pour chaque contrat, les objets demandés, les lieux nommés et les conditions d'échec. Game.log donne l'identifiant du contrat accepté.
- Deux objets du jeu peuvent porter le même nom (deux « Berry Blend Smoothie »). La mission n'en accepte qu'un.
- Avec une traduction installée, Game.log écrit les notifications dans la langue du joueur : les règles anglaises ne lisaient plus rien.

## Décision

- **Un paquet `deroules.json` par patch**, extrait hors de l'app. L'écran n'invente aucune étape : ce que le serveur choisit est écrit comme tel.
- **Rapprochement par identifiant exact** pour les objets, par nom seulement pour les matériaux, qui n'ont pas d'identifiant dans les gisements. Un homonyme est signalé.
- **Le lien entre modules se fait dans l'app** (`app/src/lib/fiche-mission.ts`) : `packages/missions` et `packages/encyclopedie` restent indépendants.
- **Suivi en lecture seule** : objectifs, repères et achats viennent de Game.log ; le reste se coche à la main. Rien n'est envoyé au jeu.
- **Règles de Game.log bilingues**, et l'état des objectifs lu dans les messages du serveur, sans texte traduit.

## Conséquences

- Le paquet est à refaire à chaque patch (`atelier/missions/extraire_deroules.py`, quelques secondes).
- Une autre traduction que Circuspes peut demander d'autres mots dans les règles.
- Les boutiques dépendent de UEX : sans connexion, la fiche garde les étapes, les lieux et le butin.
