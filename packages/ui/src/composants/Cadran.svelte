<script lang="ts">
  // Le cadran : la pièce ronde au centre d'un écran. Il est posé directement sur le fond (pas de tuile),
  // avec ses cercles gravés, sa lueur froide et, autour, des arcs de jauge.
  // Quand `cle` change (nouveau verdict, nouveau vaisseau), la couronne graduée fait un quart de tour
  // et se cale : c'est le geste propre à l'app.
  import { untrack, type Snippet } from 'svelte';
  import type { ArcCadran } from '../types';

  // `couronne` : rayon de la couronne graduée (sur 100). À rentrer vers le centre quand plusieurs anneaux occupent le bord.
  let { arcs = [], cle = '', couronne = 87, nom, children }: { arcs?: ArcCadran[]; cle?: string; couronne?: number; nom: string; children?: Snippet } = $props();

  let quarts = $state(0);
  let vue = false;
  $effect(() => {
    cle;
    // `quarts` est lu sans suivi : sinon l'effet se relancerait lui-même.
    if (vue) untrack(() => (quarts += 1));
    vue = true;
  });

  const point = (angle: number, r: number) => {
    const t = (angle * Math.PI) / 180;
    return `${(100 + r * Math.sin(t)).toFixed(2)} ${(100 - r * Math.cos(t)).toFixed(2)}`;
  };
  function trace(a: ArcCadran) {
    const r = a.rayon ?? 93;
    const fin = Math.min(a.a, a.de + 359.9);
    return `M${point(a.de, r)}A${r} ${r} 0 ${fin - a.de > 180 ? 1 : 0} 1 ${point(fin, r)}`;
  }
  const borne = (x: number) => Math.min(1, Math.max(0, x));
  const graduations = Array.from({ length: 60 }, (_, i) => i * 6);
</script>

<div class="cadran" role="group" aria-label={nom}>
  <svg viewBox="0 0 200 200" aria-hidden="true">
    <circle class="grave" cx="100" cy="100" r="99.5" />
    <circle class="grave fin" cx="100" cy="100" r={couronne - 3} />
    {#if couronne > 70}<circle class="grave fin" cx="100" cy="100" r="58" />{/if}
    <g class="couronne" style:transform="rotate({quarts * 90}deg)">
      {#each graduations as g (g)}
        <path class={{ repere: g % 30 === 0 }} d="M{point(g, couronne + 0.5)}L{point(g, g % 30 === 0 ? couronne - 2 : couronne - 0.6)}" />
      {/each}
    </g>
    {#each arcs as a, i (i)}
      <path class="piste" d={trace(a)} stroke-width={a.epaisseur ?? 5} />
      <path class={['arc', a.ton ?? 'info', { vide: a.part <= 0.005 }]} d={trace(a)} stroke-width={a.epaisseur ?? 5}
        pathLength="100" stroke-dasharray="{borne(a.part) * 100} 200" />
    {/each}
  </svg>
  <div class="coeur">{@render children?.()}</div>
</div>

<style>
  .cadran {
    position: relative;
    width: 100%;
    max-width: min(660px, calc(78 * var(--vh, 1vh)));
    aspect-ratio: 1;
    margin: auto;
    border-radius: 50%;
    container-type: inline-size;
    animation: c-arrivee 600ms var(--courbe) backwards;
  }
  /* La lueur sous le cadran. */
  .cadran::before {
    content: '';
    position: absolute;
    inset: -8%;
    border-radius: 50%;
    background: radial-gradient(closest-side, rgba(96, 140, 255, 0.13), rgba(96, 140, 255, 0.04) 58%, transparent 72%);
    pointer-events: none;
  }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .grave { fill: none; stroke: var(--c-trait-fort); stroke-width: 0.5; }
  .grave.fin { stroke: var(--c-trait); stroke-width: 0.4; }
  .couronne { transform-origin: 100px 100px; transition: transform 900ms var(--courbe); }
  .couronne path { stroke: var(--c-texte-discret); stroke-width: 0.4; opacity: 0.6; }
  .couronne path.repere { stroke: var(--c-accent); stroke-width: 0.8; opacity: 0.9; }
  .piste { fill: none; stroke: rgba(140, 185, 255, 0.13); stroke-linecap: round; }
  .arc { fill: none; stroke: var(--c-info); stroke-linecap: round; transition: stroke-dasharray 700ms var(--courbe), stroke 300ms, opacity 300ms; }
  .arc.vide { opacity: 0; }
  .arc.accent { stroke: var(--c-accent); }
  .arc.ok { stroke: var(--c-ok); }
  .arc.attention { stroke: var(--c-attention); }
  .arc.danger { stroke: var(--c-danger); }
  .arc.neutre { stroke: var(--c-texte-doux); }
  .coeur { position: absolute; inset: 9%; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 4px; }
</style>
