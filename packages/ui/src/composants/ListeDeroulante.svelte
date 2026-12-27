<script lang="ts">
  // Liste déroulante de l'app : un bouton qui montre le choix, une liste qui s'ouvre en douceur dessous.
  // Clavier : flèches pour parcourir, Entrée pour choisir, Échap pour refermer.
  // Une longue liste s'ouvre avec un champ de recherche ; taper un nom sur la liste fermée l'ouvre aussi.
  import { filtrerChoix, SEUIL_RECHERCHE } from '../recherche';
  import type { ChoixListe } from '../types';

  let { value = $bindable(''), choix, nom, onchange }: {
    value?: string;
    choix: ChoixListe[];
    nom: string;
    onchange?: (id: string) => void;
  } = $props();

  let ouverte = $state(false);
  let survol = $state(0);
  let texte = $state('');
  let racine: HTMLDivElement;
  let bouton: HTMLButtonElement;
  const idListe = $props.id();
  const cherchable = $derived(choix.length > SEUIL_RECHERCHE);
  const visibles = $derived(cherchable ? filtrerChoix(choix, texte) : choix);
  const courant = $derived(choix.find((c) => c.id === value) ?? choix[0]);

  function ouvrir(debut = '') {
    texte = debut;
    survol = debut ? 0 : Math.max(0, choix.findIndex((c) => c.id === value));
    ouverte = true;
  }
  function fermer() {
    ouverte = false;
    bouton.focus();
  }
  function choisir(c: ChoixListe) {
    fermer();
    if (c.id === value) return;
    value = c.id;
    onchange?.(c.id);
  }
  function clavier(e: KeyboardEvent) {
    if (!ouverte) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ouvrir(); }
      else if (cherchable && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); ouvrir(e.key); }
      return;
    }
    // La liste ouverte garde ses touches pour elle (Échap ne doit pas vider un formulaire autour).
    e.stopPropagation();
    if (e.key === 'Escape') fermer();
    else if (e.key === 'ArrowDown') { e.preventDefault(); survol = Math.max(0, Math.min(visibles.length - 1, survol + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); survol = Math.max(0, survol - 1); }
    else if (e.key === 'Enter' || (e.key === ' ' && !cherchable)) { e.preventDefault(); if (visibles[survol]) choisir(visibles[survol]); }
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
<div class={{ liste: true, ouverte }} bind:this={racine} onkeydown={clavier}
  onfocusout={(e) => { if (e.relatedTarget && !racine.contains(e.relatedTarget as Node)) ouverte = false; }}>
  <button type="button" class="bouton" bind:this={bouton} aria-haspopup="listbox" aria-expanded={ouverte} aria-label="{nom} : {courant?.nom ?? ''}" onclick={() => (ouverte ? (ouverte = false) : ouvrir())}>
    <span class="choisi">{courant?.nom ?? ''}</span>
    <svg class="chevron" width="14" height="9" viewBox="0 0 14 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5 7 7l5.5-5.5" /></svg>
  </button>
  {#if ouverte}
    <div class="panneau">
      {#if cherchable}
        <input type="text" role="combobox" aria-label="Chercher : {nom}" aria-expanded="true" aria-controls={idListe} aria-autocomplete="list"
          aria-activedescendant={visibles[survol] ? `${idListe}-${survol}` : undefined} autocomplete="off" spellcheck="false" placeholder="Taper un nom…"
          bind:value={texte} oninput={() => (survol = 0)} {@attach (champ) => champ.focus()} />
      {/if}
      <ul role="listbox" id={idListe} aria-label={nom}>
        {#each visibles as c, i (c.id)}
          <!-- pointermove et non pointerenter : la liste qui se resserre sous une souris immobile ne doit pas changer le choix. -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <li role="option" id="{idListe}-{i}" aria-selected={c.id === value} data-survol={i === survol} class={{ survol: i === survol }} onpointermove={() => (survol = i)} onclick={() => choisir(c)}>
            <span>{c.nom}</span>{#if c.detail}<small>{c.detail}</small>{/if}
          </li>
        {:else}
          <li class="rien" role="presentation">Rien à ce nom.</li>
        {/each}
      </ul>
    </div>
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
    padding: 0 13px;
    border-radius: var(--r-moyen);
    background: var(--c-creux);
    box-shadow: inset 0 0 0 1px var(--c-trait);
    color: var(--c-texte-fort);
    font-weight: 500;
    text-align: left;
  }
  .bouton:hover:not(:disabled) { background: var(--c-creux); box-shadow: inset 0 0 0 1px var(--c-trait-fort); }
  .bouton:active:not(:disabled) { transform: none; }
  .choisi { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chevron { flex: none; color: var(--c-accent); transition: transform 220ms var(--courbe); }
  .ouverte .chevron { transform: rotate(180deg); }
  .ouverte .bouton { box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  .panneau {
    position: absolute;
    z-index: 30;
    top: calc(100% + 6px);
    left: 0;
    min-width: 100%;
    max-height: 300px;
    display: flex;
    flex-direction: column;
    border-radius: var(--r-grand);
    background: var(--c-opaque);
    box-shadow: 0 24px 48px -12px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(var(--rvb-accent), 0.45);
    transform-origin: 50% 0;
    animation: c-ouverture 200ms var(--courbe);
  }
  .panneau input { flex: none; margin: 6px 6px 1px; min-width: 0; }
  ul { flex: 1; min-height: 0; overflow: auto; margin: 0; padding: 5px; list-style: none; }
  li { display: flex; align-items: baseline; justify-content: space-between; gap: var(--e-4); padding: 8px 11px; border-radius: var(--r-petit); cursor: pointer; white-space: nowrap; color: var(--c-texte); }
  li small { color: var(--c-texte-discret); font-size: var(--t-legende); }
  li.rien { cursor: default; color: var(--c-texte-discret); }
  li.survol { background: var(--c-voile-fort); color: var(--c-texte-fort); }
  li[aria-selected='true'] { color: var(--c-accent-texte); font-weight: 600; }
  li[aria-selected='true']::after { content: ''; order: 3; width: 7px; height: 7px; border-radius: 50%; background: var(--c-accent); align-self: center; }
</style>
