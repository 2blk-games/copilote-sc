<script lang="ts">
  // La case « prix » d'un tableau : le moins cher des relevés UEX, et un clic pour voir toutes les boutiques.
  import { prix } from '../lib/encyclopedie.svelte';
  import { aUEC, ventesDe, type Article } from '../lib/ventes.svelte';

  let { article, ouvert = false, onclick }: { article: Article; ouvert?: boolean; onclick: () => void } = $props();
  const v = $derived(ventesDe(article));
</script>

{#if v.length}
  <button type="button" class="prix" aria-expanded={ouvert} {onclick} title="Voir où l'acheter">
    <span>{aUEC(v[0].prix)}</span><small>{ouvert ? 'Fermer' : v.length > 1 ? `${v.length} offres` : v[0].terminal}</small>
  </button>
{:else if prix.etat === 'pret'}<span class="c-absent" title="Aucun vendeur connu de UEX" aria-label="Aucun vendeur connu">—</span>
{:else}<span class="c-absent">{prix.etat === 'erreur' ? '—' : '…'}</span>{/if}

<style>
  .prix { display: inline-flex; flex-direction: column; align-items: flex-end; min-height: 0; padding: 2px 6px; margin: -2px -6px; background: none; box-shadow: none;
    color: var(--c-accent-texte); font: inherit; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; text-align: right; }
  .prix:hover { background: var(--c-voile); box-shadow: none; }
  small { font-size: var(--t-mini); font-weight: 400; color: var(--c-texte-doux); }
</style>
