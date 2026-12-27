<script lang="ts">
  // Minage : le calculateur de casse (vaisseau), le nombre du radar traduit en minerai et, pour le minage
  // à la main et au ROC, quoi ramasser, sur quel astre et où le vendre.
  import BugsConnus from '../composants/BugsConnus.svelte';
  import { Onglets, formatJour } from '@copilote/ui';
  import { paquet } from '../lib/minage.svelte';
  import { nav, vueDe } from '../lib/navigation.svelte';
  import Minage from '../modules/Minage.svelte';
  import AuSol from '../minage/AuSol.svelte';
  import Signature from '../minage/Signature.svelte';

  const onglets = [{ id: 'casse', nom: 'Casse de roche' }, { id: 'radar', nom: 'Radar' }, { id: 'pied', nom: 'À pied et au ROC' }];
  const vue = $derived(vueDe('minage', onglets));
</script>

<div class="ecran">
  <header>
    <h1>Minage</h1>
    <Onglets nom="Vues" choix={onglets} actif={vue} onchoisir={(id: string) => (nav.vues.minage = id)} />
    <span class="c-legende">{vue === 'radar' ? 'Quel minerai, combien de roches' : vue === 'casse' ? `Fichiers du jeu ${paquet.version_jeu}, lus le ${formatJour(paquet.lu_le)}` : 'Gisements des fichiers du jeu, prix relevés par UEX'}</span>
  </header>
  <BugsConnus ecran="minage" />
  <div class="corps">
    {#if vue === 'casse'}<Minage />{:else if vue === 'radar'}<Signature />{:else}<AuSol />{/if}
  </div>
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - var(--page-haut) - var(--page-bas)); display: flex; flex-direction: column; gap: var(--e-4); }
  header { flex: none; display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  header .c-legende { margin-left: auto; }
  h1 { margin: 0; }
  .corps { flex: 1; min-height: 0; display: flex; flex-direction: column; }
</style>
