<script lang="ts">
  // Ce que les contrats en cours peuvent rapporter : plans de fabrication et objets.
  import { onMount } from 'svelte';
  import { Tuile } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { chargerPlans, donnees, relireRecus } from '../lib/plans.svelte';
  import Gains from '../plans/Gains.svelte';

  let erreur = $state(false);
  onMount(() => { relireRecus(); });
  // Les données ne se chargent qu'au premier contrat : rien à payer tant qu'il n'y en a pas.
  $effect(() => { if (etat.contrats.length) chargerPlans().catch(() => (erreur = true)); });
</script>

<Tuile etiquette="À gagner" icone="plan" note={etat.contrats.length ? `${etat.contrats.length} contrat${etat.contrats.length > 1 ? 's' : ''}` : null}>
  {#if !etat.contrats.length}<span class="c-vide">Accepte un contrat : les plans et objets qu'il peut donner s'affichent ici.</span>
  {:else if erreur}<span class="c-vide">Données des récompenses illisibles.</span>
  {:else if donnees()}<Gains max={3} />{/if}
</Tuile>
