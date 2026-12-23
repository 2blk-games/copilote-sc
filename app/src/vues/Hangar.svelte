<script lang="ts">
  // Écran Hangar : l'équipement de combat d'un vaisseau (celui du jeu, puis le tien), le comparateur d'armes, le comparateur de vaisseaux,
  // le voyage quantique, ta flotte, et l'équipement à pied (armes, armures, soins). Les chiffres viennent des fiches du jeu du patch ; rien n'est réglé dans le jeu depuis ici.
  import { onMount } from 'svelte';
  import { Onglets, formatJour } from '@copilote/ui';
  import { armurerie, chargerArmurerie, chargerArsenal, chargerSoins, hangar, maFlotte, regard, soins } from '../lib/hangar.svelte';
  import Equipement from '../hangar/Equipement.svelte';
  import Armes from '../hangar/Armes.svelte';
  import Flotte from '../hangar/Flotte.svelte';
  import Quantique from '../hangar/Quantique.svelte';
  import Comparer from '../hangar/Comparer.svelte';
  import ArmesPied from '../hangar/ArmesPied.svelte';
  import Armures from '../hangar/Armures.svelte';
  import Soins from '../hangar/Soins.svelte';

  onMount(() => { chargerArsenal(); });
  const aPied = $derived(regard.vue === 'armes-pied' || regard.vue === 'armures');
  $effect(() => { if (aPied) chargerArmurerie(); });
  $effect(() => { if (regard.vue === 'soins') chargerSoins(); });

  const onglets = $derived([
    { id: 'equipement', nom: 'Équipement' },
    { id: 'armes', nom: 'Armes' },
    { id: 'quantique', nom: 'Quantique' },
    { id: 'comparer', nom: 'Comparer' },
    { id: 'flotte', nom: maFlotte.liste.length ? `Ma flotte (${maFlotte.liste.length})` : 'Ma flotte' },
    { id: 'armes-pied', nom: 'Armes à pied' },
    { id: 'armures', nom: 'Armures' },
    { id: 'soins', nom: 'Soins' },
  ]);
</script>

<div class="ecran">
  <header>
    <h1>Hangar</h1>
    <Onglets nom="Vues" choix={onglets} actif={regard.vue} onchoisir={(id: string) => (regard.vue = id)} />
    {#if hangar.arsenal}
      <span class="c-legende">Fichiers du jeu {hangar.arsenal.paquet.version_jeu}, lus le {formatJour(hangar.arsenal.paquet.lu_le)}</span>
    {/if}
  </header>
  <div class="corps">
    {#if regard.vue === 'soins'}
      {#if soins.erreur}<p class="c-vide">Les données de soins n'ont pas pu être lues : {soins.erreur}</p>
      {:else if !soins.paquet}<p class="c-vide">Lecture des fiches du jeu…</p>
      {:else}<Soins paquet={soins.paquet} />{/if}
    {:else if aPied}
      {#if armurerie.erreur}<p class="c-vide">Les données d'équipement à pied n'ont pas pu être lues : {armurerie.erreur}</p>
      {:else if !armurerie.paquet}<p class="c-vide">Lecture des fiches du jeu…</p>
      {:else if regard.vue === 'armes-pied'}<ArmesPied paquet={armurerie.paquet} />
      {:else}<Armures paquet={armurerie.paquet} />{/if}
    {:else if hangar.erreur}
      <p class="c-vide">Les données d'équipement n'ont pas pu être lues : {hangar.erreur}</p>
    {:else if !hangar.arsenal}
      <p class="c-vide">Lecture des fiches du jeu…</p>
    {:else if regard.vue === 'equipement'}<Equipement ars={hangar.arsenal} />
    {:else if regard.vue === 'armes'}<Armes ars={hangar.arsenal} />
    {:else if regard.vue === 'quantique'}<Quantique ars={hangar.arsenal} />
    {:else if regard.vue === 'comparer'}<Comparer ars={hangar.arsenal} />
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
