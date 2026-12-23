<script lang="ts">
  // Un champ pour choisir un lieu ou une zone : on tape quelques lettres, la liste se resserre, on choisit.
  // Flèches et Entrée au clavier, Échap pour refermer, la croix pour vider.
  export interface ChoixDeZone { id: string; nom: string; detail: string; nombre: number; zone?: boolean }
  let { value = $bindable(null), choix, etiquette, invite }: { value?: string | null; choix: ChoixDeZone[]; etiquette: string; invite: string } = $props();

  const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let texte = $state('');
  let ouverte = $state(false);
  let survol = $state(0);
  const choisi = $derived(choix.find((c) => c.id === value) ?? null);
  const visibles = $derived.by(() => {
    const mots = normal(texte).split(/\s+/).filter(Boolean);
    return choix.filter((c) => mots.every((m) => normal(`${c.nom} ${c.detail}`).includes(m))).slice(0, 60);
  });
  function prendre(c: ChoixDeZone) { value = c.id; texte = ''; ouverte = false; }
  function clavier(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); ouverte = true; survol = Math.min(visibles.length - 1, survol + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); survol = Math.max(0, survol - 1); }
    else if (e.key === 'Enter' && ouverte && visibles[survol]) { e.preventDefault(); prendre(visibles[survol]); }
    else if (e.key === 'Escape' && ouverte) { e.stopPropagation(); ouverte = false; }
  }
</script>

<div class="champ" onfocusout={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) ouverte = false; }}>
  <span class="c-mot">{etiquette}</span>
  <div class={['saisie', { plein: !!choisi }]}>
    <input type="text" role="combobox" aria-label={etiquette} aria-expanded={ouverte} aria-controls="liste-{etiquette}" autocomplete="off" spellcheck="false"
      placeholder={choisi ? '' : invite} bind:value={texte}
      onfocus={() => { ouverte = true; survol = 0; }} oninput={() => { ouverte = true; survol = 0; }} onkeydown={clavier} />
    {#if choisi && !texte}
      <span class="valeur" aria-hidden="true"><b>{choisi.nom}</b><small>{choisi.detail}</small></span>
      <button type="button" class="vider" aria-label="Vider {etiquette}" onclick={() => { value = null; texte = ''; }}>×</button>
    {/if}
  </div>
  {#if ouverte}
    <ul class="liste" id="liste-{etiquette}" role="listbox">
      {#each visibles as c, i (c.id)}
        <li role="option" aria-selected={c.id === value}>
          <button type="button" tabindex="-1" class={{ survol: i === survol, zone: c.zone }} onpointerenter={() => (survol = i)} onclick={() => prendre(c)}>
            <span class="noms"><b>{c.nom}</b><small>{c.detail}</small></span>
            <span class="nombre">{c.nombre}</span>
          </button>
        </li>
      {:else}
        <li class="c-vide rien">Aucun lieu de fret de ce nom.</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .champ { position: relative; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .saisie { position: relative; }
  input { width: 100%; height: 52px; font-size: var(--t-corps); }
  .saisie.plein input { box-shadow: inset 0 0 0 1px var(--c-accent); }
  .valeur { position: absolute; inset: 0 44px 0 14px; display: flex; flex-direction: column; justify-content: center; pointer-events: none; min-width: 0; }
  .valeur b { font-weight: 600; color: var(--c-texte-fort); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .valeur small { font-size: var(--t-mini); color: var(--c-texte-doux); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vider { position: absolute; right: 8px; top: 10px; width: 32px; height: 32px; min-height: 0; padding: 0; background: none; box-shadow: none; font-size: 1.25rem; color: var(--c-texte-doux); }
  .vider:hover { color: var(--c-texte-fort); background: var(--c-voile); box-shadow: none; }
  .liste { position: absolute; z-index: 30; left: 0; right: 0; top: calc(100% + 4px); margin: 0; padding: 4px; list-style: none; max-height: calc(52 * var(--vh, 1vh)); overflow: auto;
    background: var(--c-opaque); border-radius: var(--r-grand); box-shadow: inset 0 0 0 1px var(--c-trait-fort), 0 18px 48px rgba(0, 0, 0, 0.55); }
  .liste button { display: flex; align-items: center; gap: var(--e-2); width: 100%; min-height: 46px; padding: 5px 10px; background: none; box-shadow: none; text-align: left; font-weight: 400; border-radius: var(--r-moyen); }
  .liste button.survol { background: var(--c-voile-fort); }
  .liste button.zone b { color: var(--c-accent-texte); }
  .noms { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .noms b { font-weight: 550; font-size: var(--t-petit); }
  .noms small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .nombre { font-variant-numeric: tabular-nums; color: var(--c-texte-doux); font-size: var(--t-petit); }
  .rien { padding: 10px; }
</style>
