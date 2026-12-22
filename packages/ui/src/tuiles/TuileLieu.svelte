<script lang="ts">
  import Tuile from '../composants/Tuile.svelte';
  import Valeur from '../composants/Valeur.svelte';
  import Pastille from '../composants/Pastille.svelte';
  import type { Lieu } from '../types';

  let { lieu }: { lieu: Lieu | null } = $props();
  // Le lieu précis en grand ; ses parents, du plus proche au plus lointain, en dessous.
  const nom = $derived(lieu?.chemin.at(-1) ?? null);
  const parents = $derived(lieu ? lieu.chemin.slice(0, -1).reverse().join(', ') : '');
</script>

<Tuile etiquette="Lieu" icone="lieu">
  {#if lieu && nom}
    <Valeur valeur={nom} taille="moyen" />
    {#if parents}<span class="sous">{parents}</span>{/if}
    <div class="pastilles">
      {#if lieu.juridiction}<Pastille>Juridiction {lieu.juridiction}</Pastille>{/if}
      {#if lieu.armistice}<Pastille ton="ok">Armistice</Pastille>{/if}
      {#if lieu.crimeStat > 0}<Pastille ton="danger">CrimeStat {lieu.crimeStat}</Pastille>{/if}
    </div>
  {:else}
    <span class="vide">Lieu inconnu pour l'instant</span>
  {/if}
</Tuile>

<style>
  .sous { font-size: var(--t-petit); color: var(--c-texte-doux); }
  .pastilles { display: flex; flex-wrap: wrap; gap: var(--e-2); margin-top: var(--e-1); }
  .vide { font-size: var(--t-petit); color: var(--c-texte-discret); }
</style>
