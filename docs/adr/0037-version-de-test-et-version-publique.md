# 0037 · Une version de test et une version publique

Statut : acceptée (27 décembre 2026). Demande de Nate : « il faudrait un environnement de test et un environnement de production pour bien cadrer tout ça […] avoir un patch note de toutes les dernières choses dans l'environnement de test qui n'ont pas encore été testées ». Complète les ADR 0010 et 0021.

## Contexte

Nate essaie l'app en jeu, et la partage avec des proches. Jusqu'ici un installeur d'essai se téléchargeait à la main, deux essais pouvaient porter le même numéro, et rien ne disait ce qui restait à essayer.

## Décision

- **Une seule app, deux canaux.** Un interrupteur Publique / Test, dans Paramètres › Versions, est sur Publique d'origine. Changer de côté télécharge, installe et rouvre l'app sans autre geste (demande de Nate, 27 décembre 2026) ; si GitHub ne répond pas ou si l'installation rate, le choix d'avant revient. Une version de test qui tourne suit d'office les essais. Au lancement, une version plus récente du même côté reste seulement proposée. L'app lit alors deux adresses, celle de la version publique et celle du canal de test (version GitHub `canal-essai`, réécrite par la CI), et propose la plus récente. Même clé de signature pour les deux.
- **Numéros.** `0.13.0-essai.<n>`, posé par la CI (`<n>` = numéro du passage). Il est au-dessus de la version publique du moment et en dessous de la 0.13.0 : la version publique remplace donc les essais qui l'ont préparée. Rien à monter à la main pour un essai. Ceci revient sur un point écarté dans l'ADR 0021 : l'installeur NSIS met le numéro complet dans ses textes et garde trois nombres là où Windows n'accepte que des chiffres.
- **Mots-clés du commit de tête.** `[essai]` : version de test, proposée par l'app. `[installeur]` : installeur isolé, jamais proposé. `[version]` : version publique, depuis `main`.
- **Une fiche par nouveauté**, `nouveautes/<id>.json` : ce que ça change, comment l'essayer, la PR. Le statut se déduit : « à corriger » si `corriger` est rempli, « confirmé » si `confirme_le` est rempli, sinon « en test ». Le patch note des versions de test, la liste de Paramètres › Versions et la section du CHANGELOG en sortent (`outils/versions/nouveautes.mjs`).
- **Rien de non confirmé ne devient public.** La CI refuse un commit `[version]` s'il porte une nouveauté non confirmée, sauf avec `[sans-essai]`, réservé à une demande expresse de Nate.
- **Le retour de Nate se donne sur son tableau de bord**, hors de l'app ; le fil qui prépare la version suivante le recopie dans les fiches.
- **Retour en arrière.** Passer sur Publique installe la version publique même si elle est plus ancienne. Vers une version d'avant la 0.13.0, qui n'a pas l'interrupteur, l'app prévient et demande confirmation. Au premier passage du public au test, l'app copie `config.json`, `preferences.json`, le journal et les réglages de la vue web dans `%APPDATA%\fr.nathan2blk.copilote-sc\avant-essai`.

## Écarté

- Deux apps installées côte à côte : deux jeux de réglages à tenir, et deux programmes qui se disputent le journal, les raccourcis, les boutons des sticks et le port du téléphone.
- Un statut écrit dans la fiche : il finirait par contredire les dates.

## Conséquences

- Les deux versions partagent les mêmes données. Une migration du journal ou un réglage qui change de forme doit rester lisible par la version publique d'avant : ajouter, ne pas renommer ni retirer.
- Les versions d'avant la 0.13.0 n'écrivent pas `preferences.json` (ADR 0036). En partant vers l'une d'elles, l'app pose un repère : au retour, les réglages changés là-bas l'emportent sur le fichier. Les options de `config.json` nées en 0.13.0 reviennent à leur valeur d'origine si l'on enregistre les Paramètres en 0.12.0.
- Remettre la copie `avant-essai` se fait à la main, app fermée.
- Une poussée annule la construction en cours sur la même branche : geler la branche le temps d'un `[essai]` (environ 30 minutes).
- Les versions jusqu'à la 0.12.0 ne connaissent pas le canal de test : le premier essai s'installe à la main.
