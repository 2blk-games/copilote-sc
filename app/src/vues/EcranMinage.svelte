<script lang="ts">
  // Minage : le calculateur de casse (vaisseau) et, pour le minage à la main et au ROC, quoi ramasser et où,
  // repris de la page v1 du trading où ce tableau était rangé.
  import { Onglets } from '@copilote/ui';
  import { nav } from '../lib/navigation.svelte';
  import Minage from '../modules/Minage.svelte';
  import TradingV1 from '../trading/TradingV1.svelte';

  const onglets = [{ id: 'casse', nom: 'Casse de roche' }, { id: 'pied', nom: 'À pied et au ROC' }];
  const vue = $derived(nav.vues.minage ?? 'casse');
</script>

<div class="ecran">
  <header>
    <h1>Minage</h1>
    <Onglets nom="Vues" choix={onglets} actif={vue} onchoisir={(id: string) => (nav.vues.minage = id)} />
    <span class="c-legende">{vue === 'casse' ? 'Lasers et modules des fichiers du jeu' : 'Prix relevés par UEX'}</span>
  </header>
  <div class="corps">
    {#if vue === 'casse'}<Minage />{:else}<TradingV1 onglet="mine" reglages={false} />{/if}
  </div>
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - var(--page-haut) - var(--page-bas)); display: flex; flex-direction: column; gap: var(--e-4); }
  header { flex: none; display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  header .c-legende { margin-left: auto; }
  h1 { margin: 0; }
  .corps { flex: 1; min-height: 0; display: flex; flex-direction: column; }
</style>
