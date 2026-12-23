<script lang="ts">
  // Écran Hangar : l'équipement de combat d'un vaisseau (celui du jeu, puis le tien), le comparateur d'armes,
  // le voyage quantique et ta flotte. Les chiffres viennent des fiches du jeu du patch ; rien n'est réglé dans le jeu depuis ici.
  import { onMount } from 'svelte';
  import { Onglets } from '@copilote/ui';
  import { chargerArsenal, hangar, maFlotte, regard } from '../lib/hangar.svelte';
  import Equipement from '../hangar/Equipement.svelte';
  import Armes from '../hangar/Armes.svelte';
  import Flotte from '../hangar/Flotte.svelte';
  import Quantique from '../hangar/Quantique.svelte';

  onMount(() => { chargerArsenal(); });

  const onglets = $derived([
    { id: 'equipement', nom: 'Équipement' },
    { id: 'armes', nom: 'Armes' },
    { id: 'quantique', nom: 'Quantique' },
    { id: 'flotte', nom: maFlotte.liste.length ? `Ma flotte (${maFlotte.liste.length})` : 'Ma flotte' },
  ]);
</script>

<div class="ecran">
  <header>
    <h1>Hangar</h1>
    <Onglets nom="Vues" choix={onglets} actif={regard.vue} onchoisir={(id: string) => (regard.vue = id)} />
    {#if hangar.arsenal}
      <span class="c-legende">Fiches du jeu {hangar.arsenal.paquet.version_jeu}, lues le {new Date(hangar.arsenal.paquet.lu_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span>
    {/if}
  </header>
  <div class="corps">
    {#if hangar.erreur}
      <p class="c-vide">Les données d'équipement n'ont pas pu être lues : {hangar.erreur}</p>
    {:else if !hangar.arsenal}
      <p class="c-vide">Lecture des fiches du jeu…</p>
    {:else if regard.vue === 'equipement'}<Equipement ars={hangar.arsenal} />
    {:else if regard.vue === 'armes'}<Armes ars={hangar.arsenal} />
    {:else if regard.vue === 'quantique'}<Quantique ars={hangar.arsenal} />
    {:else}<Flotte ars={hangar.arsenal} />{/if}
  </div>
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - var(--page-haut) - var(--page-bas)); display: flex; flex-direction: column; gap: var(--e-4); }
  header { flex: none; display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  header .c-legende { margin-left: auto; }
  h1 { margin: 0; }
  .corps { flex: 1; min-height: 0; overflow: auto; container-type: inline-size; }
</style>
