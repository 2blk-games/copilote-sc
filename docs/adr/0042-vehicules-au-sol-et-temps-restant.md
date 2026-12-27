# 0042 · Véhicules au sol nommés par leur siège, temps restant mesuré et non promis

Statut : acceptée (27 décembre 2026, demandée par Nate depuis le tableau des nouveautés)

## Contexte

- La télémétrie 5.0 n'envoie aucun bloc véhicule dans plusieurs véhicules au sol (Ursa, ATLS et d'autres, signalement 21 du SDK ; le ROC est supposé dans le même cas, aucune partie enregistrée ne le montre). Le Copilote se croyait à pied ou sans vaisseau.
- Le joueur occupe quand même un siège, et le jeu transmet la classe de ce siège.
- La jauge d'oxygène est celle du sang. La réserve de la combinaison n'est pas transmise, et sa durée n'est pas dans les fichiers du jeu.

## Décision

- Le nom vient du siège occupé, comparé à `vehicules_sol.json` (34 véhicules, tirés du DataCore). Un siège partagé par plusieurs véhicules donne leur nom commun ou « A ou B ». Un siège inconnu se dit inconnu et se note dans le journal.
- Un bloc véhicule transmis passe toujours avant ce nom. Ce qui manque est dit : ni vitesse, ni carburant, ni coque.
- Véhicule de minage : page Minage, avec les gemmes au sol et non le calculateur des lasers de vaisseau. Autre véhicule : page Vol, réglable sur le téléphone.
- Faim et soif : vitesse de base du jeu, `vitaux.json`. Oxygène : vitesse de la baisse mesurée en direct.
- Réserve d'air : la plus courte des cinq dernières sorties menées jusqu'à la baisse de l'oxygène. Sans sortie mesurée, seul le temps passé casque mis s'affiche.
- Tout temps s'écrit « environ » et se coupe d'une case dans Paramètres › Fonctions.

## Conséquences

- La réserve estimée suppose la même combinaison et le même effort : c'est un rappel, pas une garantie. La plus courte sortie est retenue par prudence.
- À chaque patch, relancer `atelier/vehicules-sol/` et `atelier/vitaux/`. Si CIG ajoute le bloc véhicule, l'app s'en sert sans changement.
- À vérifier en jeu : la classe du siège du ROC, la page qui change, la durée réelle d'une réserve.
