<script lang="ts">
  // Graphismes (ADR 0030) : ce que le PC peut tenir, des réglages appliqués sur un clic, et des mesures pour
  // savoir s'ils servent. Rien n'est écrit sans clic, et seulement jeu fermé.
  import BugsConnus from '../composants/BugsConnus.svelte';
  import { onMount } from 'svelte';
  import { Alerte, Onglets } from '@copilote/ui';
  import { changements } from '@copilote/graphismes';
  import { graphismes as g } from '../lib/graphismes.svelte';
  import { nav } from '../lib/navigation.svelte';
  import MonPc from '../graphismes/MonPc.svelte';
  import Reglages from '../graphismes/Reglages.svelte';
  import Mesures from '../graphismes/Mesures.svelte';
  import Outils from '../graphismes/Outils.svelte';

  const VUES = [{ id: 'reglages', nom: 'Réglages' }, { id: 'mesures', nom: 'Mesures' }, { id: 'outils', nom: 'Aller plus loin' }];
  const vue = $derived(VUES.find((v) => v.id === nav.vues.graphismes)?.id ?? 'reglages');

  onMount(() => {
    const relire = () => void g.relire(changements(g.enPlace, g.vue ? g.valeurs : {}));
    relire();
    // Le joueur ferme le jeu puis revient ici : on relit à son retour.
    window.addEventListener('focus', relire);
    return () => window.removeEventListener('focus', relire);
  });
</script>

<div class="ecran">
  <header>
    <h1>Graphismes</h1>
    <Onglets nom="Vues" choix={VUES} actif={vue} onchoisir={(id: string) => (nav.vues.graphismes = id)} />
  </header>
  <BugsConnus ecran="graphismes" />
  {#if g.erreur}<Alerte ton="danger">{g.erreur}</Alerte>{/if}
  {#if g.message}<Alerte ton="accent">{g.message}</Alerte>{/if}
  {#if g.vue}
    {#if vue === 'reglages'}<MonPc /><Reglages />
    {:else if vue === 'mesures'}<Mesures />
    {:else}<Outils />{/if}
  {/if}
</div>

<style>
  .ecran { display: grid; gap: var(--e-4); min-width: 0; }
  header { display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  h1 { margin: 0; }
</style>
