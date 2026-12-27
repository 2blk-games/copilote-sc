<script lang="ts">
  // Le vaisseau vu de dessus à l'instant regardé : un arc par face de bouclier, d'autant plus vif qu'il
  // tient, en rouge pointillé quand il est tombé ; au centre, la coque.
  import { nomsFaces, type Point } from '@copilote/pertes';
  let { point }: { point: Point | null } = $props();

  const faces = $derived(point?.faces ?? []);
  /** Angles de chaque face, en degrés depuis l'avant, dans l'ordre du jeu : avant, arrière, gauche, droite. */
  const ANGLES: Record<number, [number, number][]> = { 1: [[-179.9, 179.9]], 2: [[-86, 86], [94, 266]], 4: [[-41, 41], [139, 221], [229, 311], [49, 131]] };
  function arc([de, a]: [number, number], r = 82) {
    const p = (d: number) => `${(100 + r * Math.sin((d * Math.PI) / 180)).toFixed(1)},${(100 - r * Math.cos((d * Math.PI) / 180)).toFixed(1)}`;
    return `M${p(de)}A${r},${r} 0 ${a - de > 180 ? 1 : 0} 1 ${p(a)}`;
  }
  const arcs = $derived(ANGLES[faces.length] ?? []);
  const coque = $derived(point?.coque);
  const legende = $derived(point === null ? 'Aucun relevé à cet instant' : [
    ...nomsFaces(faces.length).map((n, i) => `${n} ${Math.round(faces[i] * 100)} %`), coque === undefined ? '' : `coque ${Math.round(coque * 100)} %`,
  ].filter(Boolean).join(', '));
</script>

<svg viewBox="0 0 200 200" role="img" aria-label={legende}>
  {#each arcs as a, i (i)}
    <path class="fond" d={arc(a)} />
    <path class={['face', { tombe: faces[i] <= 0.02 }]} d={arc(a)} style:opacity={faces[i] <= 0.02 ? 1 : 0.25 + 0.75 * faces[i]} style:stroke-width={faces[i] <= 0.02 ? 2 : 3 + 7 * faces[i]} />
  {/each}
  <path class={['nef', { mal: (coque ?? 1) <= 0.25 }]} d="M100 44 108 66 111 96 142 122 142 132 112 126 109 146 120 156 80 156 91 146 88 126 58 132 58 122 89 96 92 66Z" />
  <text x="100" y="116">{coque === undefined ? '–' : `${Math.round(coque * 100)} %`}</text>
</svg>

<style>
  svg { flex: none; width: clamp(150px, 24 * var(--vh, 1vh), 210px); }
  path { fill: none; stroke-linecap: round; }
  .fond { stroke: var(--c-voile-fort); stroke-width: 10; }
  .face { stroke: var(--c-accent); }
  .face.tombe { stroke: var(--c-danger); stroke-dasharray: 3 6; }
  .nef { fill: var(--c-surface); stroke: var(--c-trait-fort); stroke-width: 1.5; stroke-linejoin: round; }
  .nef.mal { stroke: var(--c-danger); }
  text { text-anchor: middle; font-size: 19px; font-weight: 600; font-stretch: 86%; fill: var(--c-texte-fort); font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--c-opaque); stroke-width: 4px; }
</style>
