# 0015 · Le vrai modèle 3D du SOL-R, téléchargé chez son auteur sur un clic

Statut : acceptée (23 décembre 2026). Nate a jugé les deux modèles faits par l'app (0.10.0, puis 0.10.1 d'après ses photos) « complètement à côté de la plaque » et a demandé un stick qui ressemble vraiment au sien, en cherchant un modèle ou des photos en ligne. Entre trois voies proposées (ce modèle téléchargé à la demande, ses photos détourées, demander d'abord l'accord de l'auteur), il a choisi la première.

Remplace la partie « sticks modélisés par l'app » de l'ADR 0014.

## Contexte

- Un modèle fait de formes simples ne ressemblera jamais au vrai stick, et la lecture des photos était fausse sur deux points : le socle n'est pas un octogone (c'est un carré aux coins coupés) et le socle du stick gauche n'est pas tourné d'un demi-tour.
- Recherche du 23 décembre (Printables, MakerWorld, Thingiverse, GrabCAD, Sketchfab) : rien que des supports à imprimer. Le seul vrai modèle 3D du SOL-R est celui de l'app gratuite [HOTAS Uplink](https://github.com/Deltawerks/HOTASUplink), de DeltaWerks : `assets/rig/sol-r.glb`, 20 Mo, texturé, un seul modèle pour les deux mains.
- Sa licence est PolyForm Strict 1.0.0 : usage personnel et non commercial permis, redistribution et œuvres dérivées interdites. Le livrer dans l'installeur ou le déposer dans ce dépôt serait le redistribuer.

## Décision

- **L'app ne contient pas le modèle.** L'écran Commandes propose « Télécharger le modèle » ; sur ce clic, le moteur (`app/src-tauri/src/modele_stick.rs`) le prend tel quel dans le dépôt public de son auteur, à une révision fixe, et le range dans `<données>/modeles/sol-r.glb`. Rien n'est téléchargé sans ce clic.
- **Le fichier est vérifié** : taille et empreinte SHA-256 attendues, sinon il n'est pas gardé. Une révision ou une empreinte nouvelle demande une nouvelle version de l'app.
- **Le fichier n'est jamais modifié.** L'app l'affiche avec three.js ; le stick gauche est le même modèle dont la poignée seule est retournée à l'affichage (repose-pouce et bouton amovible de l'autre côté), comme la notice Thrustmaster décrit le montage pour gaucher.
- **Nos repères sont à nous** : `app/src/commandes/modele3d.ts` donne, pour chaque commande de `packages/commandes`, le point de sa surface, relevé par nous en lançant un rayon sur le modèle. Le modèle n'a que quatre maillages : une commande n'est donc pas une pièce qui s'allume, c'est un repère posé dessus, relié à son étiquette.
- **Un repère caché est dit caché** par une petite image des distances rendue à chaque vue, pas par des rayons lancés sur un demi-million de triangles. La souris prend le repère visible le plus proche.
- **Sans le modèle, l'écran marche** : les étiquettes et tout le reste de l'écran ne dépendent pas du dessin.
- **Le crédit est écrit** sous chaque stick (« Modèle 3D : HOTAS Uplink, DeltaWerks ») et dans l'invitation à télécharger.
- La politique de contenu de l'app autorise `blob:` dans `connect-src` : three.js lit les images incluses dans le fichier par une adresse en mémoire. Aucune adresse du réseau n'est ajoutée ; le téléchargement est fait par le moteur.

## Conséquences

- Chaque joueur (Nate, ses amis) clique une fois ; ensuite le modèle reste sur son PC.
- C'est notre lecture de la licence, pas un avis juridique : chaque joueur télécharge lui-même, pour son usage, un fichier que l'auteur publie. DeltaWerks n'a pas été consulté ; s'il s'y oppose, on retire le bouton. S'il donne son accord écrit, le modèle pourra être livré avec l'app.
- Si l'auteur retire ou déplace le fichier, le téléchargement échoue avec un message clair ; ceux qui l'ont déjà le gardent.
- Faits corrigés au passage : le bouton 29 est l'appui sur le mini-stick, et les axes 7 et 8 sont les axes virtuels de la molette crantée et de la molette SCROLL (notice et panneau Thrustmaster, lus par HOTAS Uplink). Supposé : Nate, interrogé le 23 décembre, ne sait pas pour le bouton 29, et rien n'a été essayé sur ses sticks.
- Le modèle fait par l'app (formes three.js) est supprimé.
- L'aperçu hors Windows ne contient pas le modèle non plus : `--modele-stick <fichier.glb>` lui indique où le lire.

## Écarté

- Livrer le modèle dans l'installeur ou le dépôt : interdit par sa licence.
- Les photos de Nate détourées, avec des calques : fidèles et à nous, mais fixes, à la qualité d'une photo de téléphone. Reste la voie de repli si le modèle n'est plus disponible.
- Reconstruire un modèle à partir des photos avec une IA d'image vers 3D : demande d'envoyer les photos à un service en ligne, pour un résultat incertain.
