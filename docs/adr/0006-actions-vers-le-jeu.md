# 0006 · Actions envoyées au jeu par la télémétrie officielle

Statut : acceptée (21 décembre 2026, Nate : « intègre la majorité des idées »)

## Contexte

Le SDK officiel (`sc-5.0.4`) permet de lister les actions que le jeu accepte (`ListTriggerableActions`) et d'en déclencher une (`TriggerGameAction`) : lumières, train, mobiGlas, casque, portes… Le joueur doit activer « Game Telemetry Actions » dans les options du jeu. La licence (sections 4 et 5) exige que chaque action vienne d'un geste du joueur, sans automatisation.

## Décision

- Un écran Actions liste les actions que le jeu propose, groupées par catégorie. La liste vient du jeu, jamais d'une liste codée en dur.
- Verrou par défaut : garder le cadenas appuyé 1 s pour déverrouiller ; il se reverrouille après 60 s sans appui.
- Un appui = une action. Aucun minuteur, aucune règle, aucun changement d'état de l'app ne déclenche d'action. Le moteur refuse deux envois de la même action à moins de 200 ms.
- Chaque envoi est noté dans le journal (`action_envoyee`, source `app`) avec son résultat.
- Le maintien (hold) n'est pas proposé dans l'interface pour l'instant ; le moteur le plafonne à 10 s comme le jeu.

## Conséquences

- La v0.2 n'envoie rien tant que le joueur n'a pas activé l'option dans le jeu et déverrouillé l'écran.
- Un futur Stream Deck ou boîtier passerait par la même commande, avec les mêmes garde-fous.

## Précision du 23 décembre 2026

Liste relevée sur le jeu 5.0 en partie, option allumée : 191 actions (`donnees/patchs/5.0.0/actions-telemetrie.json`). Les interrupteurs d'énergie y sont ; les priorités d'énergie (`v_engineering_assignment_*`) et les leurres (`v_weapon_countermeasure_*`) n'y sont pas. L'app ne simule pas de touche pour les envoyer quand même : la section 4 de la licence limite les outils aux commandes documentées de l'interface officielle. Elle montre la commande du joueur à la place, et les boutons reviennent d'eux-mêmes si un patch ouvre ces actions.
