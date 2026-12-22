# @copilote/ui

Design tokens et composants Svelte 5 du Copilote : le second écran et le HUD posé sur le jeu. Maquette de référence : <https://claude.ai/artifact/7Tt5Ybgpfj1mBy3WdGC42B>.

Ce paquet ne contient que de l'affichage. Il ne lit ni la télémétrie ni le journal : l'app lui passe l'état en props (les sous-objets d'`EtatDirect` de `@copilote/domaine`).

## Utilisation

```svelte
<script lang="ts">
  import '@copilote/ui/tokens.css';
  import '@copilote/ui/base.css';
  import { TuileLieu, TuileMission, TuileQuantum, TuileSolde } from '@copilote/ui';
  import { etat } from '$lib/etat.svelte';
</script>

<div class="c-grille">
  <TuileLieu lieu={etat.lieu} />
  <TuileMission mission={etat.mission} maintenant={Date.now()} />
  <TuileQuantum quantum={etat.quantum} />
  <TuileSolde solde={etat.solde} />
</div>
```

Dans la fenêtre HUD, on importe `tokens.css` et `hud.css` (fond transparent) à la place de `base.css`, puis `<Hud forme="complet" lieu={…} mission={…} quantum={…} />`.

## Contenu

| Fichier | Rôle |
| --- | --- |
| `src/styles/tokens.css` | Couleurs, typo, espacements, rayons. Seule source : aucun composant ne code une couleur en dur. |
| `src/styles/base.css` | Base des fenêtres : forme des boutons, champs, listes, bascules et curseurs natifs (spécificité nulle), plaque `.c-plaque`, tableau `.c-tableau`, grille `.c-grille`. |
| `src/styles/hud.css` | Base de la fenêtre HUD. |
| `src/composants/` | Briques : `Tuile` (plaque), `Cadran` (pièce ronde centrale et ses arcs), `Valeur`, `Pastille`, `Jauge`, `Curseur`, `ListeDeroulante`, `Alerte`, `Onglets`, `BarreModules`, `EtatConnexion`, `Logo`. |
| `src/tuiles/` | Les quatre tuiles fixes du tableau de bord, branchées sur l'état : lieu, mission, quantum, solde. |
| `src/hud/Hud.svelte` | Le HUD, en forme complète, en bande, ou en alerte. |
| `src/format.ts` | Mise en forme des nombres, durées et distances (testée avec Vitest). |

## Règles

- Lisible à un mètre : aucun texte sous 14 px, grands chiffres à chasse fixe.
- Identité « Laiton » (docs/adr/0008-identite-laiton.md). Quatre tons porteurs de sens : laiton pour ce qui demande l'attention et l'élément actif, vert-de-gris pour ce qui est en cours et pour la voix du copilote, lichen et vermillon pour bon et mauvais. Un état ne repose jamais sur la couleur seule (texte ou forme en plus).
- Pas de bordure sur les plaques, casse normale partout, titres et chiffres en largeur étroite (`font-stretch: var(--etroit)`).
- Mouvement : seul ce qui change bouge, avec la courbe `--courbe` ; tout est coupé sous « réduire les animations ».
- Contrôles d'au moins 44 px, vrais `<button>`, focus visible au clavier.
- HUD : pas d'ombre, pas de flou, pas d'animation, police système, aucun minuteur dans le composant. Il ne se redessine que si ses props changent.
- Aucun visuel de CIG, mention « non officiel » dans le menu (licence du SDK).
- Police : Bricolage Grotesque variable (licence OFL), à embarquer par l'app avec `@fontsource-variable/bricolage-grotesque/standard.css` (axes de largeur et de graisse). Sans elle, le repli système s'affiche.

## Vérifier

```
npm run check   # svelte-check
npm test        # Vitest
```
