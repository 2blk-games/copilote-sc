# 0042 · Signaler un souci : un rapport préparé sur le PC, relu, puis donné par le joueur

Statut : acceptée (27 décembre 2026). Idée proposée sur le tableau de bord et acceptée par Nate, conception laissée à Claude.

## Contexte

Nate essaie l'app en jeu et la partage. Quand quelque chose cloche, il reste un souvenir (« la carte est restée noire ») et il faut ensuite deviner la version, l'écran et l'erreur. L'app installée n'a pas de console : ses erreurs disparaissaient.

## Décision

- **Une boîte noire en mémoire** (`app/src/lib/boite-noire.ts`) : quinze minutes et 250 faits au plus. Écrans ouverts, liens avec le jeu, réglages touchés, erreurs et avis de toutes les fenêtres. Un objet passé à la console n'est jamais recopié : il peut porter un relevé du jeu. Un refus du moteur est noté sans les arguments de la commande.
- **Le moteur garde ses 80 derniers messages** (`signaler!`) et écrit une panne dans `panne.json` avant de tomber ; l'app la propose à l'ouverture suivante.
- **Une touche en jeu**, Alt + Arrêt défil, retient le moment sans quitter la partie ni ouvrir d'écran. Cinq moments au plus, sur ce PC. Arrêt défil ne sert dans aucune des commandes réglables de la 5.0. La touche se change ou se coupe comme les autres (ADR 0026).
- **Paramètres › Un souci** montre le texte exact qui sera écrit, après nettoyage. Le joueur raconte, décoche ce qu'il ne veut pas joindre, puis enregistre un fichier, copie, ou ouvre la page des signalements de GitHub. Seuls son récit et la version sont mis d'avance dans cette page.
- **Le nettoyage est fait par le moteur**, à l'aperçu, à la copie et à l'écriture : pseudos lus dans les derniers Game.log, session Windows, nom du PC, dossiers personnels, adresses e-mail et réseau, clés, jetons, mots de passe, identifiants et longs numéros.
- **Aucun relevé de télémétrie** : ni solde, ni position, ni état du vaisseau (licence du SDK CIG, section 5).

## Écartés

- L'envoi automatique, même anonyme : rien ne part sans un geste du joueur.
- Joindre un extrait du Game.log : il nomme d'autres joueurs et le nettoyage n'en serait pas sûr.
- Une capture d'écran : elle montrerait le solde et les pseudos.

## Conséquences

- Un ennui du moteur se dit par `signaler!`, pas `eprintln!`, sinon le rapport l'ignore.
- Un message d'erreur ne doit pas contenir de valeur du jeu.
- Le nettoyage ne peut pas reconnaître un nom que le joueur écrit lui-même : l'écran le dit et montre le texte.
- **À confirmer sous Windows** : la touche en jeu, la fenêtre d'enregistrement, et un rapport relu sans pseudo.
