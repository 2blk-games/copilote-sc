<script lang="ts">
  // Rail de gauche : la marque, puis un bouton par module, son nom dessous, rangés par groupes titrés.
  // Le module actif porte un trait glacier sur son bord. `onrechercher` ajoute le bouton de recherche en tête. `pied` reçoit ce qui va en bas du rail (état des connexions).
  import type { Snippet } from 'svelte';
  import type { ModuleNav } from '../types';
  import Logo from './Logo.svelte';

  let { modules, actif, onchoisir, onrechercher, pied }: {
    modules: ModuleNav[];
    actif: string;
    onchoisir: (id: string) => void;
    onrechercher?: () => void;
    pied?: Snippet;
  } = $props();
</script>

<nav aria-label="Modules">
  <div class="marque" title="Copilote SC, application non officielle"><Logo taille={32} /><span class="mention">non officiel</span></div>
  <div class="liste">
    {#if onrechercher}
      <button type="button" class="recherche" onclick={onrechercher} title="Rechercher ou poser une question (Ctrl+K)">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5" /></svg>
        <span class="nom">Rechercher</span>
      </button>
    {/if}
    {#each modules as m, i (m.id)}
      {#if m.groupe !== undefined && m.groupe !== modules[i - 1]?.groupe}
        <div class="groupe" role="presentation"><span>{m.groupe}</span></div>
      {/if}
      <button type="button" class={{ actif: m.id === actif }} aria-current={m.id === actif ? 'page' : undefined} onclick={() => onchoisir(m.id)}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d={m.icone} /></svg>
        <span class="nom">{m.nom}</span>
      </button>
    {/each}
  </div>
  {#if pied}<div class="pied">{@render pied()}</div>{/if}
</nav>

<style>
  nav {
    container-type: size;
    width: 92px;
    height: calc(100 * var(--vh, 1vh));
    padding: 12px 0 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--e-2);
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
    gap: 3px;
    width: 100%;
    min-height: 0;
    padding: 6px 2px 5px;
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
  button.actif { background: linear-gradient(90deg, rgba(var(--rvb-accent), 0.16), rgba(var(--rvb-accent), 0)); color: var(--c-texte-fort); }
  button.actif svg { color: var(--c-accent); }
  button.actif::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 2px; background: var(--c-accent); box-shadow: 0 0 10px var(--c-accent); }
  button.recherche svg { color: var(--c-accent-texte); }
  /* Titre de groupe : un filet et un mot discret, pour lire le menu par blocs. */
  .groupe { display: flex; align-items: center; justify-content: center; min-height: 16px; margin: 5px 10px 0; border-top: 1px solid var(--c-trait); }
  .groupe span { margin-top: 5px; font-size: 0.625rem; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--c-texte-discret); white-space: nowrap; }
  .pied { margin-top: auto; display: flex; flex-direction: column; gap: 5px; width: 100%; padding-top: var(--e-3); }
  /* Fenêtre basse : le rail se resserre pour garder toutes ses entrées visibles. */
  @container (max-height: 960px) {
    .mention { display: none; }
    .groupe { margin-top: 4px; }
    button { padding: 4px 2px; gap: 2px; }
    button svg { width: 19px; height: 19px; }
  }
</style>
