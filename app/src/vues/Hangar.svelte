<script lang="ts">
  // Écran Hangar : l'équipement de combat d'un vaisseau (celui du jeu, puis le tien), le comparateur d'armes, le comparateur de vaisseaux,
  // le voyage quantique, ce qui s'achète et se loue, ta flotte, et l'équipement à pied (armes, armures, soins, vivres). Les chiffres viennent des fiches du jeu du patch ; rien n'est réglé dans le jeu depuis ici.
  import BugsConnus from '../composants/BugsConnus.svelte';
  import { onMount, untrack } from 'svelte';
  import { Onglets, formatJour } from '@copilote/ui';
  import { nav } from '../lib/navigation.svelte';
  import { armurerie, chargerArmurerie, chargerArsenal, chargerSoins, chargerVivres, hangar, maFlotte, regard, soins, vivres } from '../lib/hangar.svelte';
  import Equipement from '../hangar/Equipement.svelte';
  import Armes from '../hangar/Armes.svelte';
  import Flotte from '../hangar/Flotte.svelte';
  import Quantique from '../hangar/Quantique.svelte';
  import AcheterLouer from '../hangar/AcheterLouer.svelte';
  import Comparer from '../hangar/Comparer.svelte';
  import ArmesPied from '../hangar/ArmesPied.svelte';
  import Armures from '../hangar/Armures.svelte';
  import Soins from '../hangar/Soins.svelte';
  import Vivres from '../hangar/Vivres.svelte';
  import EtatPrix from '../composants/EtatPrix.svelte';
  import { suivrePrix } from '../lib/encyclopedie.svelte';

  onMount(() => {
    chargerArsenal();
    return suivrePrix();
  });
  const aPied = $derived(regard.vue === 'armes-pied' || regard.vue === 'armures');
  $effect(() => { if (aPied) chargerArmurerie(); });
  $effect(() => { if (regard.vue === 'soins') chargerSoins(); });
  $effect(() => { if (regard.vue === 'vivres') chargerVivres(); });

  const onglets = $derived([
    { id: 'equipement', nom: 'Équipement' },
    { id: 'armes', nom: 'Armes' },
    { id: 'quantique', nom: 'Quantique' },
    { id: 'comparer', nom: 'Comparer' },
    { id: 'marche', nom: 'Acheter, louer' },
    { id: 'flotte', nom: maFlotte.liste.length ? `Ma flotte (${maFlotte.liste.length})` : 'Ma flotte' },
    { id: 'armes-pied', nom: 'Armes à pied' },
    { id: 'armures', nom: 'Armures' },
    { id: 'soins', nom: 'Soins' },
    { id: 'vivres', nom: 'Vivres' },
  ]);
  // La vue du Hangar est retenue comme celles des autres écrans ; une vue retirée depuis ramène à l'équipement.
  // Dans les deux sens : un retour en arrière change la vue retenue, et le Hangar la suit.
  $effect(() => {
    const v = nav.vues.hangar;
    if (v && v !== untrack(() => regard.vue) && onglets.some((o) => o.id === v)) regard.vue = v;
  });
  $effect(() => {
    if (!onglets.some((o) => o.id === regard.vue)) regard.vue = 'equipement';
    nav.vues.hangar = regard.vue;
  });
</script>

<div class="ecran">
  <header>
    <h1>Hangar</h1>
    <Onglets nom="Vues" choix={onglets} actif={regard.vue} onchoisir={(id: string) => (regard.vue = id)} />
    <div class="droite">
    {#if hangar.arsenal}
      <span class="c-legende">Fichiers du jeu {hangar.arsenal.paquet.version_jeu}, lus le {formatJour(hangar.arsenal.paquet.lu_le)}</span>
    {/if}
    <EtatPrix />
    </div>
  </header>
  <BugsConnus ecran="hangar" />
  <div class="corps">
    {#if regard.vue === 'marche'}<AcheterLouer ars={hangar.arsenal} />
    {:else if regard.vue === 'soins'}
      {#if soins.erreur}<p class="c-vide">Les données de soins n'ont pas pu être lues : {soins.erreur}</p>
      {:else if !soins.paquet}<p class="c-vide">Lecture des fiches du jeu…</p>
      {:else}<Soins paquet={soins.paquet} />{/if}
    {:else if regard.vue === 'vivres'}
      {#if vivres.erreur}<p class="c-vide">Les données des vivres n'ont pas pu être lues : {vivres.erreur}</p>
      {:else if !vivres.paquet}<p class="c-vide">Lecture des fiches du jeu…</p>
      {:else}<Vivres paquet={vivres.paquet} />{/if}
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
  .droite { margin-left: auto; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
  h1 { margin: 0; }
  .corps { flex: 1; min-height: 0; overflow: auto; container-type: inline-size; }
</style>
