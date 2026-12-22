<script lang="ts">
  // Rail de gauche : la marque, puis un bouton par module, son nom dessous. Le module actif porte
  // un trait glacier sur son bord. `pied` reçoit ce qui va en bas du rail (état des connexions).
  import type { Snippet } from 'svelte';
  import type { ModuleNav } from '../types';
  import Logo from './Logo.svelte';

  let { modules, actif, onchoisir, pied }: {
    modules: ModuleNav[];
    actif: string;
    onchoisir: (id: string) => void;
    pied?: Snippet;
  } = $props();
</script>

<nav aria-label="Modules">
  <div class="marque" title="Copilote SC, application non officielle"><Logo taille={32} /><span class="mention">non officiel</span></div>
  <div class="liste">
    {#each modules as m (m.id)}
      <button type="button" class={{ actif: m.id === actif }} aria-current={m.id === actif ? 'page' : undefined} onclick={() => onchoisir(m.id)}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d={m.icone} /></svg>
        <span class="nom">{m.nom}</span>
      </button>
    {/each}
  </div>
  {#if pied}<div class="pied">{@render pied()}</div>{/if}
</nav>

<style>
  nav {
    width: 92px;
    height: calc(100 * var(--vh, 1vh));
    padding: 12px 0 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--e-3);
    overflow: hidden auto;
    scrollbar-width: none;
    border-right: 1px solid var(--c-trait);
    background: rgba(8, 14, 27, 0.72);
  }
  .marque { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .mention { font-size: 0.6875rem; color: var(--c-texte-discret); white-space: nowrap; }
  .liste { display: flex; flex-direction: column; width: 100%; }
  button {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    width: 100%;
    min-height: 0;
    padding: 10px 2px 9px;
    border-radius: 0;
    background: none;
    box-shadow: none;
    color: var(--c-texte-doux);
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1.15;
    text-align: center;
  }
  button:hover:not(:disabled) { background: var(--c-voile); box-shadow: none; color: var(--c-texte-fort); }
  button:active:not(:disabled) { transform: none; }
  button.actif { background: linear-gradient(90deg, rgba(127, 208, 255, 0.16), rgba(127, 208, 255, 0)); color: var(--c-texte-fort); }
  button.actif svg { color: var(--c-accent); }
  button.actif::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 2px; background: var(--c-accent); box-shadow: 0 0 10px var(--c-accent); }
  .pied { margin-top: auto; display: flex; flex-direction: column; gap: 6px; width: 100%; padding-top: var(--e-3); }
</style>
