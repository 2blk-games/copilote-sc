<script lang="ts">
  // Liste déroulante de l'app : un bouton qui montre le choix, une liste qui s'ouvre en douceur dessous.
  // Clavier : flèches pour parcourir, Entrée pour choisir, Échap pour refermer.
  import type { ChoixListe } from '../types';

  let { value = $bindable(''), choix, nom, onchange }: {
    value?: string;
    choix: ChoixListe[];
    nom: string;
    onchange?: (id: string) => void;
  } = $props();

  let ouverte = $state(false);
  let survol = $state(0);
  let racine: HTMLDivElement;
  const courant = $derived(choix.find((c) => c.id === value) ?? choix[0]);

  function ouvrir() {
    survol = Math.max(0, choix.findIndex((c) => c.id === value));
    ouverte = true;
  }
  function choisir(c: ChoixListe) {
    ouverte = false;
    if (c.id === value) return;
    value = c.id;
    onchange?.(c.id);
  }
  function clavier(e: KeyboardEvent) {
    if (!ouverte) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ouvrir(); }
      return;
    }
    // La liste ouverte garde ses touches pour elle (Échap ne doit pas vider un formulaire autour).
    e.stopPropagation();
    if (e.key === 'Escape') ouverte = false;
    else if (e.key === 'ArrowDown') { e.preventDefault(); survol = Math.min(choix.length - 1, survol + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); survol = Math.max(0, survol - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(choix[survol]); }
  }
  $effect(() => {
    if (!ouverte) return;
    const dehors = (e: PointerEvent) => { if (!racine.contains(e.target as Node)) ouverte = false; };
    document.addEventListener('pointerdown', dehors, true);
    return () => document.removeEventListener('pointerdown', dehors, true);
  });
  $effect(() => {
    if (ouverte) racine.querySelector('[data-survol="true"]')?.scrollIntoView({ block: 'nearest' });
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={{ liste: true, ouverte }} bind:this={racine} onkeydown={clavier}>
  <button type="button" class="bouton" aria-haspopup="listbox" aria-expanded={ouverte} aria-label="{nom} : {courant?.nom ?? ''}" onclick={() => (ouverte ? (ouverte = false) : ouvrir())}>
    <span class="choisi">{courant?.nom ?? ''}</span>
    <svg class="chevron" width="14" height="9" viewBox="0 0 14 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5 7 7l5.5-5.5" /></svg>
  </button>
  {#if ouverte}
    <ul role="listbox" aria-label={nom}>
      {#each choix as c, i (c.id)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li role="option" aria-selected={c.id === value} data-survol={i === survol} class={{ survol: i === survol }} onpointerenter={() => (survol = i)} onclick={() => choisir(c)}>
          <span>{c.nom}</span>{#if c.detail}<small>{c.detail}</small>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .liste { position: relative; min-width: 0; }
  .bouton {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--e-3);
    width: 100%;
    min-height: var(--cible);
    padding: 0 16px;
    border-radius: var(--r-moyen);
    background: var(--c-creux);
    box-shadow: inset 0 0 0 1px var(--c-trait), inset 0 2px 6px rgba(0, 0, 0, 0.35);
    color: var(--c-texte-fort);
    font-weight: 500;
    text-align: left;
  }
  .bouton:hover:not(:disabled) { background: var(--c-creux); box-shadow: inset 0 0 0 1px var(--c-trait-fort), inset 0 2px 6px rgba(0, 0, 0, 0.35); }
  .bouton:active:not(:disabled) { transform: none; }
  .choisi { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chevron { flex: none; color: var(--c-accent); transition: transform 220ms var(--courbe); }
  .ouverte .chevron { transform: rotate(180deg); }
  .ouverte .bouton { box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  ul {
    position: absolute;
    z-index: 30;
    top: calc(100% + 6px);
    left: 0;
    min-width: 100%;
    max-height: 300px;
    overflow: auto;
    margin: 0;
    padding: 6px;
    list-style: none;
    border-radius: 18px;
    background: #2e2720;
    box-shadow: inset 0 1px 0 rgba(241, 232, 216, 0.08), 0 24px 48px -12px rgba(0, 0, 0, 0.85), 0 0 0 1px var(--c-trait);
    transform-origin: 50% 0;
    animation: c-ouverture 200ms var(--courbe);
  }
  li { display: flex; align-items: baseline; justify-content: space-between; gap: var(--e-4); padding: 9px 12px; border-radius: 12px; cursor: pointer; white-space: nowrap; color: var(--c-texte); }
  li small { color: var(--c-texte-discret); font-size: var(--t-legende); }
  li.survol { background: rgba(241, 232, 216, 0.08); color: var(--c-texte-fort); }
  li[aria-selected='true'] { color: var(--c-accent-texte); font-weight: 600; }
  li[aria-selected='true']::after { content: ''; order: 3; width: 7px; height: 7px; border-radius: 50%; background: var(--c-accent); align-self: center; }
</style>
