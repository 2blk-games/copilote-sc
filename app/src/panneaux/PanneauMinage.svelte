<script lang="ts">
  // Au volant d'un ROC, le calculateur des lasers de vaisseau ne sert à rien : les gemmes au sol prennent sa place.
  import { etat } from '../lib/etat.svelte';
  import Minage from '../modules/Minage.svelte';
  import AuSol from '../minage/AuSol.svelte';
</script>

{#if etat.vehiculeSol?.minage}<AuSol auVolant />{:else}<Minage compact />{/if}
