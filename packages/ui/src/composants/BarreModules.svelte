<script lang="ts">
  // Rail de gauche : la marque, puis un bouton rond par module, son nom dessous. Le module actif est en laiton.
  // `pied` reçoit ce qui va en bas du rail (état des connexions).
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
  <div class="marque" title="Copilote SC, application non officielle"><Logo taille={38} /><span class="mention">non officiel</span></div>
  <div class="liste">
    {#each modules as m (m.id)}
      <button type="button" class={{ actif: m.id === actif }} aria-current={m.id === actif ? 'page' : undefined} onclick={() => onchoisir(m.id)}>
        <span class="rond"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={m.icone} /></svg></span>
        <span class="nom">{m.nom}</span>
      </button>
    {/each}
  </div>
  {#if pied}<div class="pied">{@render pied()}</div>{/if}
</nav>

<style>
  nav {
    width: 104px;
    height: calc(100 * var(--vh, 1vh));
    padding: 18px 8px 14px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--e-4);
    overflow: hidden auto;
    scrollbar-width: none;
  }
  .marque { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .mention { font-size: 0.6875rem; color: var(--c-texte-discret); white-space: nowrap; }
  .liste { display: flex; flex-direction: column; gap: 6px; width: 100%; }
  button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    width: 100%;
    min-height: 0;
    padding: 4px 0;
    border-radius: var(--r-moyen);
    background: none;
    box-shadow: none;
    color: var(--c-texte-doux);
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1.15;
    text-align: center;
  }
  .rond {
    display: grid;
    place-items: center;
    width: 46px;
    height: 46px;
    border-radius: 50%;
    background: rgba(241, 232, 216, 0.05);
    transition: background 200ms, color 200ms, transform var(--duree) var(--courbe);
  }
  button:hover:not(:disabled) { background: none; box-shadow: none; color: var(--c-texte-fort); }
  button:hover .rond { background: rgba(241, 232, 216, 0.11); }
  button.actif { background: none; box-shadow: none; color: var(--c-accent-texte); }
  button.actif .rond { background: var(--c-accent); color: var(--c-sur-accent); transform: scale(1.06); box-shadow: 0 8px 20px -8px rgba(233, 172, 76, 0.75); }
  .pied { margin-top: auto; display: flex; flex-direction: column; gap: 6px; width: 100%; padding-top: var(--e-3); }
</style>
