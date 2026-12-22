<script lang="ts">
  // Armes et leurres du vaisseau : le groupe d'armes actif, chaque arme avec sa lampe
  // (prête, alimentée ou coupée), et le stock de leurres et de brouilleurs. Tout vient de `etat.armes`.
  import { Tuile } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const a = $derived(etat.armes);
  const LEURRES = { leurre: 'Leurres', brouillage: 'Brouilleurs' } as const;
  const etatArme = (x: { alimentee: boolean; prete: boolean }) => (x.prete ? 'prete' : x.alimentee ? 'alimentee' : 'coupee');
  const LIBELLE = { prete: 'prête', alimentee: 'en charge', coupee: 'coupée' } as const;
  const pretes = $derived(a ? a.liste.filter((x) => x.prete).length : 0);
</script>

<Tuile etiquette="Armes et leurres">
  {#if a}
    <div class="tete">
      <strong>{a.groupe || 'Armes'}</strong>
      {#if a.liste.length}<span class="compte"><b>{pretes}</b> sur {a.liste.length} prêtes</span>{/if}
    </div>
    {#if a.liste.length}
      <ul class="armes">
        {#each a.liste as arme, i (i)}
          <li class={[etatArme(arme), { hors: !arme.dansGroupe }]}><i aria-hidden="true"></i><span>{arme.nom}</span><em>{LIBELLE[etatArme(arme)]}</em></li>
        {/each}
      </ul>
    {/if}
    {#if a.leurres.length}
      <div class="leurres">
        {#each a.leurres as l (l.genre)}
          <div class={{ vide: l.quantite === 0 }}><b>{l.quantite}</b><span>{LEURRES[l.genre]}</span></div>
        {/each}
      </div>
    {/if}
  {:else}
    <span class="doux">Les armes et les leurres s'affichent ici quand tu es aux commandes.</span>
  {/if}
</Tuile>

<style>
  .tete { display: flex; align-items: baseline; justify-content: space-between; gap: var(--e-3); }
  .tete strong { font-family: var(--police-titre); font-stretch: var(--etroit); font-size: var(--t-titre); font-weight: 650; color: var(--c-texte-fort); }
  .compte { color: var(--c-texte-doux); font-size: var(--t-legende); white-space: nowrap; }
  .compte b { color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .armes { list-style: none; margin: var(--e-2) 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 4px 6px; }
  .armes li { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: var(--r-petit); background: var(--c-creux); font-size: var(--t-legende); line-height: 1.2; color: var(--c-texte-fort); min-width: 0; }
  .armes li span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .armes i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--c-ok); box-shadow: 0 0 8px var(--c-ok); }
  .armes em { margin-left: auto; font-style: normal; font-size: 0.75rem; color: var(--c-texte-discret); white-space: nowrap; }
  .armes .alimentee i { background: var(--c-accent); box-shadow: none; }
  .armes .alimentee em { color: var(--c-accent-texte); }
  .armes .coupee { color: var(--c-texte-doux); background: none; box-shadow: inset 0 0 0 1px var(--c-trait); }
  .armes .coupee i { background: none; box-shadow: inset 0 0 0 1.5px var(--c-texte-discret); }
  .armes .hors { opacity: 0.6; }
  .leurres { display: flex; gap: var(--e-5); margin-top: var(--e-3); padding-top: var(--e-3); border-top: 1px solid var(--c-trait); }
  .leurres div { display: flex; align-items: baseline; gap: 8px; color: var(--c-texte-doux); font-size: var(--t-legende); }
  .leurres b { font-stretch: var(--etroit); font-weight: 700; font-size: var(--t-fort); line-height: 1; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .leurres .vide b { color: var(--c-danger); }
  .doux { color: var(--c-texte-discret); font-size: var(--t-petit); }
</style>
