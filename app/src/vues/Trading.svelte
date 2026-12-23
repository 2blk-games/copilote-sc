<script lang="ts">
  // Trading : les routes de commerce (page v1, habillée par l'app) et les contrats de livraison,
  // sous un seul titre et une seule rangée d'onglets. La page v1 reste montée : y revenir ne relance pas ses calculs.
  import { Onglets } from '@copilote/ui';
  import { nav } from '../lib/navigation.svelte';
  import TradingV1 from '../trading/TradingV1.svelte';
  import Livraisons from '../trading/Livraisons.svelte';

  const onglets = [
    { id: 'routes', nom: 'Routes' },
    { id: 'plans', nom: 'Enchaînements' },
    { id: 'livraisons', nom: 'Livraisons' },
    { id: 'journal', nom: 'Carnet de ventes' },
    { id: 'doc', nom: 'Méthode' },
  ];
  const vue = $derived(nav.vues.trading ?? 'routes');
  let v1 = $state<'routes' | 'plans' | 'journal' | 'doc'>('routes');
  $effect(() => { if (vue !== 'livraisons') v1 = vue as typeof v1; });
</script>

<div class="ecran">
  <header>
    <h1>Trading</h1>
    <Onglets nom="Vues" choix={onglets} actif={vue} onchoisir={(id: string) => (nav.vues.trading = id)} />
    <span class="c-legende">{vue === 'livraisons' ? 'Contrats de transport, fichiers du jeu' : 'Prix et stocks relevés par UEX'}</span>
  </header>
  <div class="corps" hidden={vue === 'livraisons'}><TradingV1 onglet={v1} /></div>
  {#if vue === 'livraisons'}<div class="corps"><Livraisons /></div>{/if}
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - var(--page-haut) - var(--page-bas)); display: flex; flex-direction: column; gap: var(--e-4); }
  header { flex: none; display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  header .c-legende { margin-left: auto; }
  h1 { margin: 0; }
  .corps { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .corps[hidden] { display: none; }
</style>
