<script lang="ts">
  // Le schéma d'un SOL-R 2 : le manche vu de face en haut, le socle vu de dessus en bas.
  // Plan simplifié dessiné pour l'app (pas à l'échelle, aucune image du constructeur).
  // Chaque commande est cliquable ; son aspect dit si elle sert dans la situation affichée.
  import type { Controle, Cote } from '@copilote/commandes';
  import { ecran, SOLR2 } from './etat.svelte';

  let { cote, xDe }: { cote: Cote; xDe: (c: Controle) => number } = $props();

  function etatDe(c: Controle) {
    const parties = ecran.parties(cote, c);
    const occupe = parties.some((p) => ecran.affectations(cote, c, p).some((a) => ecran.dansContexte(a)));
    const fonction = parties.some((p) => !!ecran.fonction(cote, c, p)?.modes.length);
    return {
      occupe, fonction,
      choisi: ecran.selection?.cote === cote && ecran.selection.controle === c.id,
      survol: ecran.survol?.cote === cote && ecran.survol.controle === c.id,
      trouve: ecran.trouve(cote, c),
    };
  }
  function choisir(c: Controle) {
    ecran.selection = ecran.selection?.cote === cote && ecran.selection.controle === c.id ? null : { cote, controle: c.id };
  }
  const numero = (c: Controle) => /^bouton(\d+)$/.exec(c.id)?.[1] ?? '';
</script>

<svg viewBox="0 0 300 620" role="group" aria-label={cote === 'G' ? 'Stick gauche' : 'Stick droit'}>
  <!-- Silhouette : tête du manche, poignée, soufflet, socle -->
  <g class="corps">
    <path d="M58 44 Q58 18 96 16 L204 16 Q242 18 242 44 L242 112 Q242 132 222 136 L214 138 L214 300 Q214 318 196 318 L104 318 Q86 318 86 300 L86 138 L78 136 Q58 132 58 112 Z" />
    <path class="soufflet" d="M100 318 L200 318 L226 362 L74 362 Z" />
    <rect x="16" y="362" width="268" height="246" rx="22" />
    <path class="filet" d="M86 196 H214 M86 252 H214 M92 330 H208 M84 346 H216" />
    <path class="filet" d="M112 380 H188 V480 H112 Z" />
  </g>

  {#each SOLR2 as c (c.id)}
    {const e = $derived(etatDe(c))}
    {const x = $derived(xDe(c))}
    <g class={['commande', c.forme, e]} transform="translate({x} {c.y})" role="button" tabindex="0" aria-label={c.nom} aria-pressed={e.choisi}
      onclick={() => choisir(c)} onkeydown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); choisir(c); } }}
      onpointerenter={() => (ecran.survol = { cote, controle: c.id })} onpointerleave={() => (ecran.survol = null)}>
      <circle class="halo" r={c.forme === 'chapeau' ? 27 : c.forme === 'axe' ? 26 : 20} />
      {#if c.forme === 'chapeau'}
        <circle class="forme" r="18" />
        <path class="trait" d="M0 -13 l4 5 h-8 Z M0 13 l4 -5 h-8 Z M-13 0 l5 4 v-8 Z M13 0 l-5 4 v-8 Z" />
        <circle class="point" r="3.5" />
      {:else if c.forme === 'ministick'}
        <circle class="forme" r="17" />
        <circle class="trait vide" r="9" />
        <circle class="point" r="3" />
      {:else if c.forme === 'bouton'}
        <circle class="forme" r="12" />
        {#if numero(c)}<text class="num" y="4">{numero(c)}</text>{/if}
      {:else if c.forme === 'molette'}
        <rect class="forme" x="-8" y="-17" width="16" height="34" rx="6" />
        <path class="trait vide" d="M-4 -9 H4 M-4 -3 H4 M-4 3 H4 M-4 9 H4" />
      {:else if c.forme === 'bascule'}
        <rect class="forme" x="-10" y="-17" width="20" height="34" rx="5" />
        <path class="trait vide" d="M0 8 V-8" />
        <circle class="point" cy="-8" r="3.5" />
      {:else if c.forme === 'gachette'}
        <path class="forme" d="M-14 -16 H8 Q16 -16 16 -6 V4 Q16 16 2 16 H-14 Z" />
        <path class="trait vide" d="M-6 -8 V8" />
      {:else if c.forme === 'encodeur'}
        <circle class="forme" r="16" />
        <path class="trait vide" d="M0 -16 V-11 M11.3 -11.3 L7.8 -7.8 M16 0 H11 M11.3 11.3 L7.8 7.8 M0 16 V11 M-11.3 11.3 L-7.8 7.8 M-16 0 H-11 M-11.3 -11.3 L-7.8 -7.8" />
        <circle class="point" r="3" />
      {:else if c.forme === 'selecteur'}
        <circle class="forme" r="16" />
        <path class="trait vide" d="M0 0 L-8 -9" />
        <circle class="point" cx="-13" cy="-15" r="1.6" /><circle class="point" cx="-5" cy="-20" r="1.6" /><circle class="point" cx="5" cy="-20" r="1.6" /><circle class="point" cx="13" cy="-15" r="1.6" />
      {:else if c.id === 'gaz'}
        <rect class="forme" x="-9" y="-38" width="18" height="76" rx="6" />
        <rect class="point" x="-13" y="-12" width="26" height="12" rx="3" />
      {:else if c.id === 'manche'}
        <circle class="forme" r="15" />
        <path class="trait vide" d="M0 -10 V10 M-10 0 H10 M0 -10 l-3 4 M0 -10 l3 4 M0 10 l-3 -4 M0 10 l3 -4 M-10 0 l4 -3 M-10 0 l4 3 M10 0 l-4 -3 M10 0 l-4 3" />
      {:else}
        <rect class="forme" x="-30" y="-9" width="60" height="18" rx="6" />
        <circle class="point" cx="-14" r="4" /><path class="trait vide" d="M2 0 H22" />
      {/if}
    </g>
  {/each}
</svg>

<style>
  svg { display: block; width: 100%; height: auto; overflow: visible; }
  .corps path, .corps rect { fill: rgba(140, 185, 255, 0.045); stroke: var(--c-trait-fort); stroke-width: 1.2; }
  .corps .soufflet { fill: rgba(140, 185, 255, 0.02); }
  .corps .filet { fill: none; stroke: var(--c-trait); stroke-width: 1; }

  .commande { cursor: pointer; outline: none; --c: var(--c-texte-discret); }
  .commande .halo { fill: transparent; stroke: none; }
  .commande .forme { fill: var(--c-opaque); stroke: var(--c); stroke-width: 1.4; transition: stroke 150ms, fill 150ms; }
  .commande .trait { fill: var(--c); stroke: none; }
  .commande .trait.vide { fill: none; stroke: var(--c); stroke-width: 1.4; stroke-linecap: round; }
  .commande .point { fill: var(--c); }
  .commande .num { fill: var(--c); font-size: 11px; font-weight: 600; text-anchor: middle; font-variant-numeric: tabular-nums; pointer-events: none; }
  /* Libre dans cette situation : en retrait. Occupée : claire. Bouton de couche : ambre. */
  .commande.occupe { --c: var(--c-texte); }
  .commande.fonction { --c: var(--c-attention); }
  .commande.survol, .commande:focus-visible { --c: var(--c-accent); }
  .commande.survol .halo, .commande:focus-visible .halo { fill: var(--c-accent-fond); }
  .commande.trouve { --c: var(--c-ok); }
  .commande.trouve .halo { fill: var(--c-ok-fond); stroke: var(--c-ok); stroke-width: 1; }
  .commande.choisi { --c: var(--c-accent); }
  .commande.choisi .forme { fill: var(--c-accent-fond); stroke-width: 2; }
  .commande.choisi .halo { fill: var(--c-accent-fond); stroke: var(--c-accent); stroke-width: 1; }
</style>
