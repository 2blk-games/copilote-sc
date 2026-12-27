<script lang="ts">
  // Où en sont les prix UEX : quand ils ont été demandés, ce qui a échoué, et le bouton pour les redemander.
  import { formatJour } from '@copilote/ui';
  import { chargerPrix, prix } from '../lib/encyclopedie.svelte';

  const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const quand = (ms: number) => (formatJour(ms) === formatJour(Date.now()) ? `à ${heure(ms)}` : `le ${formatJour(ms)} à ${heure(ms)}`);
</script>

<div class="etat">
  <span class="c-legende" role="status">
    {#if prix.etat === 'chargement'}Demande des prix à UEX…
    {:else if prix.message}{prix.message}{#if prix.demande_le} Prix affichés : ceux demandés {quand(prix.demande_le)}.{/if}
    {:else if prix.etat === 'pret' && prix.demande_le}Prix UEX demandés {quand(prix.demande_le)}{/if}
  </span>
  <button type="button" class="petit" onclick={() => chargerPrix(true).catch(() => {})} disabled={prix.etat === 'chargement'} title="Redemande les prix des boutiques à UEX">Actualiser</button>
</div>

<style>
  .etat { display: flex; align-items: center; gap: var(--e-3); }
</style>
