<script lang="ts">
  import { Tuile, TuileQuantum } from '@copilote/ui';
  import SuiteTrajet from '../composants/SuiteTrajet.svelte';
  import { etat } from '../lib/etat.svelte';
  import { effacerTrajet, guidage } from '../lib/guidage.svelte';
</script>

{#if guidage.plan}
  <Tuile etiquette="Ton trajet" icone="quantum">
    {#snippet outils()}<button type="button" class="petit" onclick={effacerTrajet}>Effacer</button>{/snippet}
    <SuiteTrajet />
  </Tuile>
{:else}
  <TuileQuantum quantum={etat.quantum} />
{/if}
