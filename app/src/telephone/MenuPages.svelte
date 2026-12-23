<script lang="ts">
  // Le menu des pages : en ouvrir une à la main, et choisir laquelle s'ouvre dans chaque situation.
  import { Icone } from '@copilote/ui';
  import { PAGES_PAR_DEFAUT, SITUATIONS, type ChoixPage } from '@copilote/domaine';
  import { enregistrerPages, ouvrirPage, pages, PAGES, suivreSituation } from './pages.svelte';

  let regler = $state(false);
</script>

<div class="t-vue menu">
  <section class="t-bloc suivre">
    <button type="button" class={['auto', { actif: pages.auto }]} role="switch" aria-checked={pages.auto} onclick={() => suivreSituation(!pages.auto)}>
      <i aria-hidden="true"></i><span><b>Pages automatiques</b><small>{pages.auto ? 'La page suit ce que tu fais en jeu.' : 'La page reste celle que tu choisis.'}</small></span>
    </button>
    <button type="button" aria-pressed={regler} disabled={!pages.auto} onclick={() => (regler = !regler)}><Icone nom="reglages" taille={20} />{regler ? 'Pages' : 'Régler'}</button>
  </section>
  {#if regler && pages.auto}
    <section class="t-bloc t-defile reglages">
      {#each SITUATIONS as s (s.id)}
        <label>
          <span><b>{s.nom}</b><small>{s.quand}</small></span>
          <select value={pages.choix[s.id] ?? PAGES_PAR_DEFAUT[s.id]} onchange={(e) => { pages.choix[s.id] = e.currentTarget.value as ChoixPage; enregistrerPages(); }}>
            {#each PAGES as p (p.id)}<option value={p.id}>{p.nom}</option>{/each}
            <option value="rester">Ne pas changer</option>
          </select>
        </label>
      {/each}
    </section>
  {:else}
    <section class="grille" aria-label="Ouvrir une page">
      {#each PAGES as p (p.id)}
        <button type="button" class={{ actif: p.id === pages.page }} onclick={() => ouvrirPage(p.id)}><Icone nom={p.icone} taille={30} />{p.nom}</button>
      {/each}
    </section>
  {/if}
</div>

<style>
  .menu { grid-template-rows: auto minmax(0, 1fr); }
  .suivre { display: flex; align-items: center; gap: 0.4rem; padding: 0.5rem; }
  .suivre > button { display: flex; align-items: center; gap: 0.6rem; min-height: 3.4rem; font-size: 1.1rem; white-space: nowrap; }
  .auto { flex: 1; min-width: 0; padding: 0 0.4rem; text-align: left; background: none; box-shadow: none; white-space: normal !important; }
  .auto i { position: relative; flex: none; width: 3.2rem; height: 1.8rem; border-radius: 1rem; background: var(--c-voile); box-shadow: inset 0 0 0 1.5px var(--c-texte-doux); }
  .auto i::after { content: ''; position: absolute; top: 0.3rem; left: 0.3rem; width: 1.2rem; height: 1.2rem; border-radius: 50%; background: var(--c-texte-doux); transition: transform 0.15s; }
  .auto.actif i { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  .auto.actif i::after { transform: translateX(1.4rem); background: var(--c-accent); }
  span { min-width: 0; display: grid; gap: 2px; }
  b { font-weight: 600; font-size: 1.15rem; color: var(--c-texte-fort); }
  small { font-size: 0.95rem; color: var(--c-texte-doux); }
  .grille { min-height: 0; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: minmax(0, 1fr); gap: 8px; }
  .grille button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.4rem; min-height: 0; font-size: 1.2rem; font-weight: 600; color: var(--c-texte-fort); }
  .grille .actif { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1.5px var(--c-accent); color: var(--c-accent-texte); }
  .reglages { display: grid; grid-auto-rows: max-content; gap: 0.6rem; align-content: start; }
  label { display: grid; grid-template-columns: minmax(0, 1fr) 9.5rem; align-items: center; gap: 0.8rem; min-height: 3.2rem; }
  select { width: 100%; min-height: 3rem; font-size: 1.1rem; }
  @media (orientation: landscape) {
    .grille { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .reglages { grid-template-columns: 1fr 1fr; column-gap: 2rem; }
  }
</style>
