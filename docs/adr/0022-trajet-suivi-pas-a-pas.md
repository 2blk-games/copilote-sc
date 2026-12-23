# 0022 · Un trajet tracé se suit étape par étape, avec les noms que le jeu affiche

Statut : acceptée (23 décembre 2026). Demande de Nate : « quand je trace un trajet, sur la carte dans l'application, ça ne me met pas le trajet dans ma mobilglass pour, lancer des quantum directement. »

## Constat

- **Le jeu n'accepte aucune destination d'une application.** Dans le SDK officiel 5.0.0, `TriggerGameActionRequest` porte un nom d'action et une durée de maintien, rien d'autre. Aucun autre appel ne pose une route.
- **L'app perdait la position des joueurs qui ont une traduction installée.** La télémétrie donne les noms affichés par le jeu, donc ceux de la traduction. Avec Circuspes, 406 noms de la carte (dont toutes les stations de portail) ne correspondaient ni à l'anglais ni au français officiel : « Station MIC-L1 Shallow Frontier », « Porte de Nyx » pour Nyx Gateway. Sans position, pas d'étape ni de confirmation, et l'app donnait à chercher un nom absent du jeu.

## Décision

- **Les noms viennent du jeu installé.** `carte.json` garde la clé de texte de chaque lieu (`cle_nom`) ; l'app lit au démarrage ces clés, et elles seules, dans le `global.ini` de la traduction en place. Ces noms servent à reconnaître la position et à dire quoi chercher. Rien n'est copié dans le dépôt.
- **Un trajet reste actif** quand on change d'écran ou qu'on ferme la fiche (stockage local, 12 h au plus). Il se découpe en étapes : une par système, chacune étant un lieu à viser dans la carte du jeu (la station de portail, puis l'arrivée). Le jeu enchaîne lui-même les sauts à l'intérieur d'un système.
- **Il avance seul avec la télémétrie** : route réglée, saut, portail atteint, système suivant, arrivée. Hors du chemin, il est recalculé vers la même arrivée. Avancer ne fait que changer l'affichage : aucune action n'est envoyée.
- **Un appui d'1 s ouvre la carte du jeu** (`v_starmap`) et copie le nom de l'étape sur le PC (ADR 0006). Le joueur choisit le lieu et trace la route. La touche n'apparaît que si le jeu propose l'action, sinon il reste la copie du nom.
- **Même étape partout** : Carte, tableau de bord, HUD et page Vol du téléphone. Le téléphone demande la copie, mais n'envoie pas le texte : le PC copie le nom du trajet qu'il connaît (`copier_etape`, ADR 0020).

## Écarté

- Taper le nom dans le mobiGlas par des frappes simulées : contraire à la licence du SDK et à l'ADR 0006.
- Livrer les noms de Circuspes avec l'app : ils changent à chaque version et il existe d'autres traductions.

## Limites

- À vérifier en jeu : l'ouverture de la carte par `v_starmap`, et le collage (Ctrl+V) dans sa recherche.
- Un lieu que le jeu nomme autrement que son texte de carte n'est pas reconnu : le trajet reste affiché, sans avancer seul.
- Une traduction installée pendant que l'app est ouverte peut n'être prise en compte partout qu'au lancement suivant.
