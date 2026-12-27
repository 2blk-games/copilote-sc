<script lang="ts">
  // Trading : les routes de commerce et la session qui les enchaîne, les contrats de livraison, le carnet de ventes et la méthode,
  // sous un seul titre et une seule rangée d'onglets. Tout est dessiné par l'app (la page v1 n'est plus montée ici).
  import BugsConnus from '../composants/BugsConnus.svelte';
  import { onMount } from 'svelte';
  import { Onglets } from '@copilote/ui';
  import { nav, vueDe } from '../lib/navigation.svelte';
  import { ouvrirMarche } from '../lib/marche.svelte';
  import { tenirSessionTrading } from '../lib/session-trading.svelte';
  import Situation from '../trading/Situation.svelte';
  import Routes from '../trading/Routes.svelte';
  import Livraisons from '../trading/Livraisons.svelte';
  import Carnet from '../trading/Carnet.svelte';
  import Methode from '../trading/Methode.svelte';
  import Loi from '../trading/Loi.svelte';

  const onglets = [
    { id: 'routes', nom: 'Routes' },
    { id: 'livraisons', nom: 'Livraisons' },
    { id: 'loi', nom: 'Loi' },
    { id: 'journal', nom: 'Carnet de ventes' },
    { id: 'doc', nom: 'Méthode' },
  ];
  const vue = $derived(vueDe('trading', onglets));
  onMount(() => {
    const fermerMarche = ouvrirMarche(), fermerSession = tenirSessionTrading();
    return () => { fermerSession(); fermerMarche(); };
  });
</script>

<div class="ecran">
  <header>
    <h1>Trading</h1>
    <Onglets nom="Vues" choix={onglets} actif={vue} onchoisir={(id: string) => (nav.vues.trading = id)} />
    <span class="c-legende">{vue === 'livraisons' ? 'Contrats de transport, fichiers du jeu' : vue === 'loi' ? 'Interdits et infractions, fichiers du jeu' : vue === 'journal' ? 'Achats et ventes lus dans le journal du jeu' : 'Prix et stocks relevés par UEX'}</span>
  </header>
  <BugsConnus ecran="trading" />
  <div class="corps">
    {#if vue === 'livraisons'}<Livraisons />
    {:else if vue === 'loi'}<Loi />
    {:else if vue === 'journal'}<Carnet />
    {:else if vue === 'doc'}<Methode />
    {:else}
      <Situation replie />
      <Routes />
    {/if}
  </div>
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - var(--page-haut) - var(--page-bas)); display: flex; flex-direction: column; gap: var(--e-4); }
  header { flex: none; display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  header .c-legende { margin-left: auto; }
  h1 { margin: 0; }
  .corps { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: var(--e-4); }
</style>
