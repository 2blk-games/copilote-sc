# 0021 · L'app dit quelle version elle est, et d'où elle vient

Statut : acceptée (23 décembre 2026), complétée par l'ADR 0035 (numéro et mise à jour des versions de test). Demande de Nate : « ce serait bien d'avoir quelque part dans l'application la version sur laquelle on tourne […] je ne sais pas du tout si j'ai la bonne version ou non ». Il alterne entre les versions publiées et les installeurs d'essai, et deux installeurs d'essai peuvent porter le même numéro de version.

## Décision

- **Le numéro est toujours visible**, en bas du menu, avec un mot dessous : « à jour », « mise à jour » (une version publiée plus récente existe), ou « essai 150 » pour un installeur d'essai. Un clic ouvre Paramètres.
- **Paramètres, tuile « Version »** : numéro, origine (version publiée, version d'essai et son numéro, compilée à la main), date de compilation et commit, état de la mise à jour, bouton « Chercher une mise à jour ».
- **L'origine est écrite à la compilation**, pas devinée : la CI pose `COPILOTE_CANAL` (`publiee` pour un commit `[version]`, `essai` sinon) et `vite.config.ts` écrit dans l'app le canal, le numéro du passage de CI (celui de la préversion GitHub `preversion-<n>`), le début du commit et la date. Sans ces variables, l'app se dit « compilée à la main ».
- **Le numéro vient de Tauri** (`getVersion`), c'est-à-dire de ce que Windows a installé, pas d'une constante du code de l'interface.
- **Un seul état partagé** (`app/src/lib/version.svelte.ts`) pour le menu, la bulle de mise à jour (ADR 0010) et Paramètres. Les libellés sont des fonctions pures testées (`app/src/lib/version.ts`).

## Écarté

- Lire `latest.json` nous-mêmes pour comparer les numéros : le greffon de mise à jour le fait déjà, et un essai en avance sur la dernière version publiée ne se distingue pas ainsi d'une version à jour.
- Mettre l'origine dans le numéro de version (`0.11.1-essai.150`) : l'installeur NSIS et la comparaison des versions par le greffon s'en accommodent mal, et la règle « un essai porte un numéro au-dessus de la dernière version publiée » resterait à tenir.

## Limites

- Un installeur d'essai ne se met pas à jour seul vers l'essai suivant : l'app le dit dans Paramètres.
- L'app ne sait pas quel est le dernier installeur d'essai : le numéro affiché se compare à celui de la préversion sur GitHub.
- Pas encore vu sur un vrai Windows : le numéro rendu par `getVersion` et les variables de la CI se vérifieront au premier installeur construit avec ce changement.
