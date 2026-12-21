<script lang="ts">
  // Menu de gauche : un bouton par module, le module actif en ambre.
  // `pied` reçoit ce qui va en bas du menu (état des connexions, lien vers le HUD).
  import type { Snippet } from 'svelte';
  import type { ModuleNav } from '../types';

  let { modules, actif, onchoisir, pied }: {
    modules: ModuleNav[];
    actif: string;
    onchoisir: (id: string) => void;
    pied?: Snippet;
  } = $props();
</script>

<nav aria-label="Modules">
  <div class="marque"><span class="nom">COPILOTE</span><span class="mention">non officiel</span></div>
  {#each modules as m (m.id)}
    <button type="button" class={{ actif: m.id === actif }} aria-current={m.id === actif ? 'page' : undefined} onclick={() => onchoisir(m.id)}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={m.icone} /></svg>
      <span>{m.nom}</span>
    </button>
  {/each}
  {#if pied}<div class="pied">{@render pied()}</div>{/if}
</nav>

<style>
  nav {
    box-sizing: border-box;
    background: var(--c-rail);
    border-right: 1px solid var(--c-trait);
    padding: 20px 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .marque { display: flex; align-items: baseline; gap: var(--e-2); padding: 4px 10px var(--e-4); }
  .nom { font-family: var(--police-chiffres); font-size: 1.75rem; font-weight: 600; letter-spacing: 0.04em; color: var(--c-accent); }
  .mention { font-size: var(--t-legende); color: var(--c-texte-discret); white-space: nowrap; }
  button {
    display: flex;
    align-items: center;
    gap: var(--e-3);
    min-height: 48px;
    padding: 0 var(--e-3);
    border-radius: var(--r-moyen);
    border: 1px solid transparent;
    background: transparent;
    color: var(--c-texte);
    font-size: var(--t-corps);
    font-weight: 500;
    text-align: left;
  }
  button:hover { border-color: var(--c-trait-fort); }
  button.actif { background: var(--c-accent-fond); border-color: var(--c-accent); color: var(--c-accent-texte); }
  .pied { margin-top: auto; display: flex; flex-direction: column; gap: var(--e-2); padding-top: var(--e-4); }
</style>
