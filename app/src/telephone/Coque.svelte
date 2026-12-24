<script lang="ts">
  // La coque en chiffre, et les boucliers face par face tout autour.
  import { boucliersCoupes, FACES, tonNiveau } from '@copilote/domaine';
  import { etat } from '../lib/etat.svelte';

  const v = $derived(etat.vaisseau);
  const pc = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 100);
  const coupes = $derived(boucliersCoupes(v));
  const COULEURS = { ok: 'var(--c-accent)', attention: 'var(--c-attention)', danger: 'var(--c-danger)' } as Record<string, string>;
  const couleur = (n: number) => (coupes ? 'var(--c-texte-discret)' : COULEURS[tonNiveau(n)]);

  // Un arc par face, sur un cercle de rayon 88 : avant en haut, puis arrière, gauche et droite.
  const CENTRES = [0, 180, 270, 90];
  const arcs = $derived.by(() => {
    const f = v?.boucliers?.faces ?? [];
    const ouverture = f.length <= 1 ? 359.9 : f.length === 2 ? 164 : 76;
    return f.map((part, i) => {
      const p = (deg: number) => [100 + 88 * Math.sin((deg * Math.PI) / 180), 100 - 88 * Math.cos((deg * Math.PI) / 180)].map((n) => n.toFixed(2)).join(' ');
      const [a, b] = [CENTRES[i] - ouverture / 2, CENTRES[i] + ouverture / 2];
      return { part, nom: f.length <= 1 ? 'Bulle' : FACES[i].nom, d: `M${p(a)}A88 88 0 ${ouverture > 180 ? 1 : 0} 1 ${p(b)}` };
    });
  });
</script>

<section class="t-bloc coque" aria-label="Coque et boucliers">
  <svg viewBox="0 0 200 200" role="img" aria-label="Boucliers : {arcs.map((a) => `${a.nom} ${pc(a.part)} %`).join(', ') || 'aucun'}">
    {#each arcs as a, i (i)}
      <path class="piste" d={a.d} />
      <path class="niveau" d={a.d} pathLength="1" stroke-dasharray="0 {((1 - a.part) / 2).toFixed(3)} {a.part.toFixed(3)} 2" style:stroke={couleur(a.part)} opacity={a.part > 0.005 ? 1 : 0} />
    {/each}
    <text class="titre" x="100" y="66">COQUE</text>
    <text class={['chiffre', v?.coque != null && tonNiveau(v.coque)]} x="100" y="116">{v?.coque != null ? pc(v.coque) : '—'}<tspan class="unite" dx="3">{v?.coque != null ? '%' : ''}</tspan></text>
    {#if v?.boucliers}<text class="sous" x="100" y="142">{coupes ? 'Boucliers coupés' : `Boucliers ${pc(v.boucliers.niveau)} %`}</text>{/if}
  </svg>
  <span class="nom">{v?.nom ?? ''}</span>
</section>

<style>
  .coque { padding: 0.5rem; display: flex; flex-direction: column; align-items: center; gap: 0.3rem; }
  svg { flex: 1; min-height: 0; width: 100%; }
  path { fill: none; stroke-width: 15; }
  .piste { stroke: rgba(140, 185, 255, 0.14); }
  .niveau { transition: stroke-dasharray 250ms linear, stroke 250ms; }
  text { text-anchor: middle; fill: var(--c-texte-doux); font-weight: 600; }
  .titre { font-size: 14px; letter-spacing: 1px; }
  .chiffre { font-size: 58px; font-stretch: 84%; fill: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .chiffre.attention { fill: var(--c-attention); }
  .chiffre.danger { fill: var(--c-danger); }
  .unite { font-size: 20px; fill: var(--c-texte-doux); }
  .sous { font-size: 15px; fill: var(--c-texte); }
  /* Un long nom de vaisseau passe sur deux lignes plutôt que d'être coupé. */
  .nom { max-width: 100%; font-size: 1rem; line-height: 1.2; text-align: center; text-wrap: balance; color: var(--c-texte-doux); }
</style>
