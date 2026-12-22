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
| `src/composants/` | Briques : `Tuile` (plaque de verre, titre et picto), `Icone` (pictos de `src/icones.ts`), `Cadran` (cadran à arcs, pour une vraie mesure), `Valeur`, `Pastille`, `Jauge`, `Curseur`, `ListeDeroulante`, `Alerte`, `Onglets`, `BarreModules`, `EtatConnexion`, `Logo`. |
| `src/tuiles/` | Les quatre tuiles fixes du tableau de bord, branchées sur l'état : lieu, mission, quantum, solde. |
| `src/hud/Hud.svelte` | Le HUD, en forme complète, en bande, ou en alerte. |
| `src/format.ts` | Mise en forme des nombres, durées et distances (testée avec Vitest). |

## Règles

- Lisible à un mètre : texte à 13 px au moins dans le dessin de référence (1600 × 900, agrandi avec la fenêtre) ; seuls les libellés du menu latéral et les repères gradués descendent sous cette taille. Grands chiffres à chasse fixe.
- Identité « Verrière » (docs/adr/0011-identite-verriere.md). Un seul accent, bleu glacier, pour l'élément actif et la voix du copilote ; trois tons d'état : `ok` (vert), `attention` (ambre), `danger` (rouge). Un état ne repose jamais sur la couleur seule (mot ou forme en plus).
- Une tuile porte une mesure : grand chiffre (`c-n1` à `c-n3`), unité (`c-unite`), barre (`c-barre`), mot d'état (`c-mot`). Titres de tuile en petites capitales avec un picto (`Icone`, dessins de `icones.ts`).
- Mouvement : seul ce qui change bouge, avec la courbe `--courbe` ; tout est coupé sous « réduire les animations ».
- Boutons d'au moins 40 px, vrais `<button>`, focus visible au clavier. Dans une tuile dense, les petites commandes (bascule, − / +) descendent à 24 px de haut.
- HUD : pas d'ombre, pas de flou, pas d'animation, police système, aucun minuteur dans le composant. Il ne se redessine que si ses props changent.
- Aucun visuel de CIG, mention « non officiel » dans le menu (licence du SDK).
- Police : Archivo variable (licence OFL), à embarquer par l'app avec `@fontsource-variable/archivo/wdth.css` (axes de largeur et de graisse). Sans elle, le repli système s'affiche.

## Vérifier

```
npm run check   # svelte-check
npm test        # Vitest
```
