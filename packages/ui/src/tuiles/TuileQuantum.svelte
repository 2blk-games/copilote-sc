<script lang="ts">
  import Tuile from '../composants/Tuile.svelte';
  import Valeur from '../composants/Valeur.svelte';
  import { formatDistance, formatDuree } from '../format';
  import type { Quantum } from '../types';

  let { quantum }: { quantum: Quantum | null } = $props();
  const libelles: Record<Quantum['etat'], string> = {
    off: 'Moteur quantum coupé',
    pret: 'Prêt',
    alignement: 'Alignement',
    voyage: 'En voyage',
    refroidissement: 'Refroidissement'
  };
</script>

<Tuile etiquette="Quantum">
  {#if quantum && quantum.etat === 'voyage' && quantum.etaS != null}
    <Valeur valeur={formatDuree(quantum.etaS)} ton="info" />
  {:else if quantum}
    <span class="etat">{libelles[quantum.etat]}</span>
  {:else}
    <span class="vide">Pas de vaisseau</span>
  {/if}
  {#if quantum?.destination}
    <span class="sous">vers {quantum.destination}{quantum.distanceM != null ? `, ${formatDistance(quantum.distanceM)}` : ''}</span>
  {/if}
</Tuile>

<style>
  .etat { font-family: var(--police-titre); font-stretch: var(--etroit); font-size: var(--t-chiffre-moyen); font-weight: 650; line-height: 1; color: var(--c-texte-fort); }
  .sous { font-size: var(--t-corps); color: var(--c-texte-doux); }
  .vide { font-size: var(--t-corps); color: var(--c-texte-discret); }
</style>
