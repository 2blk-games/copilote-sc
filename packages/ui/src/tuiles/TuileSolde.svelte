<script lang="ts">
  import Tuile from '../composants/Tuile.svelte';
  import Valeur from '../composants/Valeur.svelte';
  import Pastille from '../composants/Pastille.svelte';
  import { formatEcart, formatNombre } from '../format';
  import type { Solde } from '../types';

  let { solde }: { solde: Solde | null } = $props();
  const gain = $derived(solde && solde.debutSession != null ? solde.aUEC - solde.debutSession : null);
</script>

<Tuile etiquette="Solde" icone="solde">
  {#if solde}
    <Valeur valeur={formatNombre(solde.aUEC)} />
    <span class="sous">aUEC</span>
    {#if gain != null}
      <div><Pastille ton={gain > 0 ? 'ok' : gain < 0 ? 'danger' : 'neutre'}>{formatEcart(gain)} cette session</Pastille></div>
    {/if}
  {:else}
    <span class="vide">Solde inconnu : la télémétrie n'est pas connectée</span>
  {/if}
</Tuile>

<style>
  .sous { font-size: var(--t-petit); color: var(--c-texte-doux); }
  .vide { font-size: var(--t-petit); color: var(--c-texte-discret); }
</style>
