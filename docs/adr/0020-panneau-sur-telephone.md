# 0020 · Un téléphone posé sur le bureau devient un panneau tactile, servi par le PC

Statut : acceptée (23 décembre 2026). Demande de Nate : relier l'app à un téléphone posé sur le bureau, qui reste allumé, montre l'essentiel en grand et sert de petit panneau de commandes.

## Contexte

- Un écran de téléphone se lit à bout de bras : il lui faut moins de choses, plus grandes, pas l'app du PC en réduit.
- La licence du SDK CIG (sections 4 et 5, relue dans le dépôt `cig-oss/starcitizen-sdk`, tag `sc-5.0.4`) permet la télémétrie sur le PC « et les périphériques locaux reliés », et une action déclenchée par un bouton physique ou une entrée accessible. Elle demande de sécuriser ce qui est transmis et interdit qu'un affichage déclenche une action.
- Garder l'écran allumé depuis une page web (Screen Wake Lock) n'est possible que dans une page chiffrée ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API)).

## Décision

- **Le PC sert une page au téléphone, par le réseau local** (`crates/telephone`, `app/telephone.html`, `app/src/telephone/`). Rien à installer, même code d'état et mêmes composants que l'app, aucun serveur sur Internet.
- **Éteint par défaut.** Éteint, l'app n'écoute rien sur le réseau.
- **Chiffré avec un certificat fait par le PC.** Le navigateur affiche donc un avertissement la première fois, à accepter à la main. L'écran du PC explique quoi toucher.
- **Jumelage par QR code** : un code au hasard de 128 bits, valable une fois et dix minutes, jeté après cinq essais faux. Il est dans le fragment de l'adresse, que le navigateur n'envoie pas. Le téléphone reçoit ensuite un jeton dans un cookie `Secure`, `HttpOnly`, `SameSite=Strict` ; le PC n'en garde que l'empreinte.
- **Réseau local seulement** : les adresses publiques sont refusées, l'en-tête `Host` doit être une adresse IP (contre le DNS rebinding), l'`Origin` est vérifiée sur chaque commande, 48 connexions au plus.
- **Liste fermée de commandes** : lire les actions proposées par le jeu, en déclencher une, ajouter ou retirer un minuteur. Ni réglages, ni fichiers, ni clé.
- **Actions : mêmes règles que sur le PC** ([ADR 0006](0006-actions-vers-le-jeu.md)). Le verrou s'ouvre en gardant le doigt une seconde et se referme après une minute sans appui ; un appui envoie une action, jamais plus. Une case du PC peut les interdire aux téléphones.
- **Quatre vues et un verrou** : Direct (aux commandes, à pied ou en attente, choisi par la situation), Actions, Mission, Minuteurs. Texte principal d'au moins 16 px, touches hautes, debout ou couché.
- **Si le PC ne répond plus**, le panneau se grise et le dit : une valeur périmée ne passe jamais pour vraie. Il laisse alors l'écran s'éteindre.
- **Contre le marquage de l'écran** : jeu fermé, l'affichage passe en veille sombre qui se déplace.

## Écarté

- Une application Android : supprimerait l'avertissement du certificat, mais demande une installation hors magasin et une seconde chaîne de livraison. Possible plus tard, avec la même page dedans.
- Du HTTP simple : pas d'avertissement, mais l'écran s'éteint et la télémétrie circule en clair.
- Un relais sur Internet : contraire à la licence.

## Limites

- Chrome oublie l'exception du certificat au bout d'environ une semaine ([étude de Google](https://research.google/pubs/pub45374/)) ; l'avertissement revient alors. Le jumelage, lui, reste.
- Le pare-feu de Windows demande une autorisation la première fois. Un Wi-Fi invité isole souvent les appareils entre eux.
- L'autonomie : un écran tenu allumé se branche.
