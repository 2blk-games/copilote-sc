# 0020 · Un téléphone posé sur le bureau devient un panneau tactile, servi par le PC

Statut : acceptée (23 décembre 2026). Demande de Nate : relier l'app à un téléphone posé sur le bureau, qui reste allumé, montre l'essentiel en grand et sert de petit panneau de commandes.

## Contexte

- Un écran de téléphone se lit à bout de bras : il lui faut moins de choses, plus grandes, pas l'app du PC en réduit.
- La licence du SDK CIG (sections 4 et 5, relue dans le dépôt `cig-oss/starcitizen-sdk`, tag `sc-5.0.4`) permet la télémétrie sur le PC « et les périphériques locaux reliés », et une action déclenchée par un bouton physique ou une entrée accessible. Elle demande de sécuriser ce qui est transmis et interdit qu'un affichage déclenche une action.
- Garder l'écran allumé depuis une page web (Screen Wake Lock) n'est possible que dans une page chiffrée ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API)).

## Décision

- **Le PC envoie son propre panneau au téléphone, par le réseau local** (`crates/telephone`, `app/src/telephone/`). Rien à installer, même code d'état et mêmes composants que l'app, toujours la version du PC.
- **Liaison directe, sans avertissement du navigateur** : le QR code ouvre une petite page publique (`site/telephone/`, publiée par GitHub Pages sur la branche `gh-pages`). Elle ne contient que de quoi joindre le PC, en WebTransport (HTTP/3), en vérifiant l'empreinte de son certificat donnée par le QR code (`serverCertificateHashes`). La télémétrie et les commandes vont du PC au téléphone sans passer par GitHub ; l'adresse du PC et le code sont dans le fragment, que le navigateur n'envoie pas. Chrome demande une fois l'accès au réseau local.
- **Un an sans rescanner** : la norme limite ces certificats à 14 jours. Le PC en prépare une série pour un an (P-256, 13 jours chacun) et donne les empreintes à venir à chaque connexion.
- **Secours en HTTPS** : navigateur sans WebTransport, page publique injoignable ou choix du joueur, le PC sert lui-même la page. Il faut alors accepter l'avertissement du certificat.
- **Éteint par défaut.** Éteint, l'app n'écoute rien sur le réseau.
- **Toujours chiffré**, avec des certificats faits par le PC.
- **Pare-feu de Windows** : l'écran du PC dit s'il bloque et l'ouvre sur un clic, avec la confirmation de Windows. La règle ne vaut que pour l'app et le réseau local.
- **Jumelage par QR code** : un code au hasard de 128 bits, valable une fois et dix minutes, jeté après cinq essais faux. Il est dans le fragment de l'adresse, que le navigateur n'envoie pas. Le téléphone reçoit ensuite un jeton (stockage de la page en liaison directe, cookie `Secure`, `HttpOnly`, `SameSite=Strict` en secours) ; le PC n'en garde que l'empreinte.
- **Réseau local seulement** : les adresses publiques sont refusées, l'en-tête `Host` doit être une adresse IP (contre le DNS rebinding), l'`Origin` est vérifiée sur chaque commande, 48 connexions au plus.
- **Liste fermée de commandes** : lire les actions proposées par le jeu, en déclencher une, ajouter ou retirer un minuteur, copier sur le PC le nom de l'étape du trajet en cours (le PC lit ce nom chez lui, le téléphone ne l'envoie pas ; ADR 0022). Ni réglages, ni fichiers, ni clé.
- **Actions : mêmes règles que sur le PC** ([ADR 0006](0006-actions-vers-le-jeu.md)). Le verrou s'ouvre en gardant le doigt une seconde et se referme après une minute sans appui ; un appui envoie une action, jamais plus. Une case du PC peut les interdire aux téléphones.
- **Des pages qui suivent la situation** (`packages/domaine/src/panneau-auto.ts`) : Vol, Combat, Minage, Cargaison, À pied, Actions, Mission, Minuteurs. Le joueur choisit sur le téléphone la page de chaque situation, ou coupe le suivi. Une page choisie à la main tient jusqu'à la situation suivante ; la page ne change jamais dans la seconde et demie qui suit un toucher ; celle du combat reste 8 s après la fin de l'alerte. Changer de page n'envoie jamais rien au jeu.
- **L'écran reste allumé par deux moyens à la fois** : le verrou d'écran du navigateur, redemandé dès que le téléphone le reprend, et une vidéo muette sous le panneau, que le navigateur traite comme un film ([règles de Chrome](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/core/html/media/video_wake_lock.cc)). Si aucun ne tient, le panneau affiche « L'écran peut s'éteindre » et dit quoi faire.
- **Lisible à bout de bras** : texte principal d'au moins 16 px, touches hautes, debout ou couché.
- **Si le PC ne répond plus**, le panneau se grise et le dit : une valeur périmée ne passe jamais pour vraie. L'écran reste allumé dix minutes, le temps d'une coupure, puis s'éteint.
- **Contre le marquage de l'écran** : jeu fermé, l'affichage passe en veille sombre qui se déplace.

## Écarté

- Une application Android : demande une installation hors magasin et une seconde chaîne de livraison, sans rien apporter de plus que la liaison directe.
- Du HTTP simple : pas d'avertissement, mais l'écran s'éteint et la télémétrie circule en clair.
- Un relais sur Internet : contraire à la licence.

## Limites

- Navigateurs de la liaison directe : Chrome et Edge sur Android, Samsung Internet 19, Firefox 125, Safari sur iOS 26.4 ([tableau](https://caniuse.com/mdn-api_webtransport_webtransport_options_servercertificatehashes_parameter), lu le 23 décembre 2026). Les autres passent par le secours.
- En secours, Chrome oublie l'exception du certificat au bout d'environ une semaine ([étude de Google](https://research.google/pubs/pub45374/)). Le jumelage, lui, reste.
- La page publique dépend de GitHub la première fois. Ensuite le téléphone la garde et s'ouvre sans Internet.
- Un Wi-Fi invité isole souvent les appareils entre eux.
- La page Minage montre le verdict calculé par le PC : la lecture du scan demande que l'écran Minage y soit ouvert.
- L'autonomie : un écran tenu allumé se branche.
- Le jeu 5.0 n'ouvre aux applis ni les leurres, ni la répartition d'énergie (− / + / Max) : liste `ListTriggerableActions` lue sur un jeu en partie le 23 décembre 2026. Le panneau montre donc le reste de leurres, et l'énergie se limite à allumer ou éteindre chaque système. La page Combat ne porte aucune touche qui coupe un système.
- Une action que le jeu ne propose pas est montrée comme une lecture (« Non proposé par le jeu »), jamais comme un bouton éteint. Une liste vide est redemandée toutes les trois secondes.
- La page publique et le panneau partagent le même document : les styles de la page ne visent que `#accueil` et sont retirés à l'ouverture du panneau. Oublié au départ, ce mélange a cassé la mise en page au premier essai réel (23 décembre 2026). La tournée d'images passe donc par la page publique, comme un vrai téléphone.
- Premier essai sur un vrai téléphone Android le 23 décembre 2026 : la liaison directe marche. Les actions depuis le téléphone restent à vérifier en jeu.
