<script lang="ts">
  // Paramètres › Voix (ADR 0032) : à gauche ce que le Copilote dit, à droite ce qu'on peut lui demander.
  import { onMount } from 'svelte';
  import { ecran, moteur, ordre, relireVoix } from '../lib/voix.svelte';
  import Annonces from '../voix/Annonces.svelte';
  import Commandes from '../voix/Commandes.svelte';
  import ListeAnnonces from '../voix/ListeAnnonces.svelte';
  import ListeCommandes from '../voix/ListeCommandes.svelte';

  onMount(() => {
    ecran.ouvert = true;
    void relireVoix();
    return () => { ecran.ouvert = false; };
  });
  // Les appareils se relisent à l'ouverture : un casque a pu être branché entre-temps.
  let demande = false;
  $effect(() => {
    if (demande || !moteur.vue?.modeles.some((m) => m.present)) return;
    demande = true;
    void ordre({ op: 'appareils' });
  });
</script>

<div class="colonnes">
  <div><Annonces /><ListeAnnonces /></div>
  <div><Commandes /><ListeCommandes /></div>
</div>

<style>
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(560px, 100%), 1fr)); gap: var(--e-4); align-items: start; }
  .colonnes > div { display: grid; gap: var(--e-4); min-width: 0; }
</style>
