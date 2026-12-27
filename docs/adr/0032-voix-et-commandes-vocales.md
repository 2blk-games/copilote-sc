# 0032 · La voix : annonces réglables et commandes vocales, tout sur le PC, une phrase pour une action

Statut : acceptée (27 décembre 2026, Nate : « la solution A est intéressante », avec la demande d'un haut niveau de personnalisation)

## Contexte

L'app avait huit alertes lues par la voix de Windows, en tout ou rien. Nate veut des annonces plus riches et pouvoir parler au Copilote, mais il se méfie des commandes vocales : elles deviennent vite embêtantes si elles se trompent ou parlent trop. La licence du SDK (sections 4 et 5) veut un geste du joueur pour chaque action et garde la télémétrie sur le PC.

## Décision

- **Tout est coupé d'origine**, et la voix et les commandes s'allument séparément. Trois niveaux (Discret, Normal, Bavard) posent un réglage de départ ; chaque annonce et chaque commande s'allume ou se coupe ensuite une par une. Longueur des phrases, voix, vitesse, volume, sortie audio, temps de calme et silence au combat se règlent aussi. Un danger passe toujours devant et coupe la phrase en cours.
- **Le micro n'écoute que pendant un appui** : un bouton de stick (ADR 0031) ou une touche (Inser d'origine) tenu. Il n'y a ni écoute continue ni mot d'éveil. Il se ferme seul au bout de 12 s.
- **Une phrase lance une action, jamais deux.** La règle est tenue par le code Rust, pas par l'écran : `voix_action` refuse une action absente de `voix.json`, et chaque phrase entendue donne un seul droit d'envoi, valable 6 s. Une annonce ne peut rien envoyer au jeu.
- **Pas de verrou de 1 s** (ADR 0006) pour la voix : l'interrupteur des commandes, le bouton tenu et la phrase dite sont déjà un geste délibéré. Les actions du jeu doivent rester activées dans l'app et dans le jeu.
- **Jamais à la voix** : éjection, autodestruction, sortie d'urgence, largage de cargaison. Couper les moteurs, couper toute l'énergie et le casque existent mais restent coupés tant que le joueur ne les allume pas.
- **Dans le doute, rien ne part.** La phrase doit ressembler assez à une commande connue, et assez peu à une autre. Trois niveaux de certitude ; deux commandes contraires au coude à coude sont refusées. La réponse vocale dit l'effet vu dans la télémétrie, pas seulement l'envoi.
- **Moteur sur le PC**, sans service en ligne : sherpa-onnx, Parakeet TDT 0.6b v3 (NVIDIA, CC-BY-4.0) pour comprendre, Supertonic 3 (OpenRAIL-M) pour parler. La voix de Windows reste le choix d'origine et le secours. Les deux modèles (488 et 129 Mo) se téléchargent sur un clic, empreinte vérifiée, et s'effacent d'un clic.
- **Un programme à part**, `voix-moteur`, qui dialogue avec l'app en lignes JSON. S'il plante, l'app continue ; il n'est lancé que si un réglage s'en sert, et il rend sa mémoire en se fermant. Il est lié à la bibliothèque C de Windows en statique, comme les bibliothèques de sherpa-onnx, ce que l'app ne fait pas.

## Écartés

- Vosk à vocabulaire fermé, Canary 180m, Zipformer Kroko : plus légers, mais plus d'erreurs en français sur nos phrases d'essai.
- La reconnaissance de Windows et les services en ligne : qualité ou confidentialité insuffisantes.
- Écoute permanente avec mot d'éveil : trop de déclenchements quand on parle à son équipage.
- Enchaînements (« démarrage complet ») et touches simulées : interdits par la licence du SDK.

## Mesures (27 décembre 2026)

Sur 900 phrases dites par des **voix de synthèse** : 294 bien comprises sur 300 sans bruit, 290 avec un bruit léger, 262 avec un bruit fort ; les autres ont été refusées, aucune n'a lancé la mauvaise commande. Sur 75 phrases hors sujet, deux ou trois lancent une commande au niveau Normale, aucune au niveau Stricte. Les variantes d'écriture ont été réglées sur ces mêmes voix : ces chiffres sont donc optimistes.

## Correction du 27 décembre 2026 : le micro coupé au premier accroc

Premier essai de Nate avec le micro de sa webcam C920 : rien d'entendu, « Le micro ne répond plus ». Le moteur arrêtait l'écoute à la moindre erreur signalée par cpal 0.18, y compris celles qui n'arrêtent pas le son (`Xrun`, un trou de quelques millisecondes, que Windows signale souvent au réveil d'un micro USB ; `RealtimeDenied` ; `DeviceChanged`). La sortie audio avait le même défaut. Désormais :

- ces signalements sont comptés (`accrocs`) et l'écoute continue ;
- une vraie panne rouvre le micro une fois, sauf si Windows le refuse ou s'il a disparu ;
- l'écran dit la cause (refusé, débranché, déjà pris, muet, trop faible…), quoi faire, et les mots de Windows ; la cause va au journal (`commande_vocale`, `panne_micro`).

La cause est lue dans le code et concorde avec l'essai, mais seule une nouvelle version essayée sur ce PC peut la confirmer.

## Conséquences

- Environ 0,9 Go de mémoire quand les deux modèles sont chargés. Ils ne le sont que si les commandes sont allumées et le jeu présent, ou l'écran Voix ouvert.
- L'installeur grossit du moteur seul, pas des modèles.
- **À confirmer par Nate** : sa voix et son micro (l'écran Voix a un banc d'essai qui n'envoie rien), l'écoute des timbres, l'effet de chaque action en jeu, et le bruit du jeu dans le micro sans casque.
