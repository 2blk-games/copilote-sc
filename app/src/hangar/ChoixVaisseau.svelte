<script lang="ts">
  // Champ de recherche d'un vaisseau du patch, avec la liste des modèles trouvés.
  import { chercherVaisseaux, nomAffiche, type Arsenal, type Vaisseau } from '@copilote/equipement';

  let { ars, onchoisir, invite = 'Chercher un vaisseau : nom, constructeur ou rôle' }: {
    ars: Arsenal; onchoisir: (v: Vaisseau) => void; invite?: string;
  } = $props();

  let texte = $state('');
  const trouves = $derived(chercherVaisseaux(ars, texte, 10));

  function choisir(v: Vaisseau) {
    texte = '';
    onchoisir(v);
  }
</script>

<div class="champ">
  <input type="search" bind:value={texte} placeholder={invite} aria-label={invite}
    onkeydown={(e) => { if (e.key === 'Enter' && trouves[0]) choisir(trouves[0]); }} />
  {#if texte.trim()}
    <ul>
      {#each trouves as v (v.id)}
        <li><button type="button" onclick={() => choisir(v)}><span>{nomAffiche(v)}</span><span class="c-legende">{v.role ?? ''}</span></button></li>
      {:else}
        <li class="c-vide">Aucun vaisseau de ce nom dans les fiches du patch.</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .champ { position: relative; min-width: 0; }
  input { width: 100%; }
  ul { position: absolute; z-index: 5; left: 0; right: 0; top: calc(100% + 4px); margin: 0; padding: 4px; list-style: none; max-height: 320px; overflow: auto;
    border-radius: var(--r-moyen); background: var(--c-fond-haut); box-shadow: 0 0 0 1px var(--c-trait), 0 12px 32px rgba(0, 0, 0, 0.5); }
  li button { width: 100%; display: flex; justify-content: space-between; gap: var(--e-3); align-items: baseline; padding: 8px 10px; border: 0; border-radius: var(--r-petit);
    background: transparent; color: var(--c-texte-fort); font: inherit; text-align: left; cursor: pointer; }
  li button:hover, li button:focus-visible { background: var(--c-voile); outline: none; }
  li.c-vide { padding: 8px 10px; }
</style>
