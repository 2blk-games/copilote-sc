<script lang="ts">
  // Ce qu'il faut réunir pour une cible (plan ou échange Wikelo), avec une case par ligne.
  import { besoinsDe, nomDe, type Cible } from '@copilote/missions';
  import { ouTrouver, quantiteDe } from '../lib/plans';
  import { cocher, donnees, mesPlans } from '../lib/plans.svelte';

  let { cible, ou = true }: { cible: Cible; ou?: boolean } = $props();
  const d = $derived(donnees()!);
  const lignes = $derived(besoinsDe(d.cat, cible));
  const faits = $derived(mesPlans.coches[cible] ?? []);
</script>

<ul>
  {#each lignes as e, i (i)}
    {const fait = $derived(faits.includes(i))}
    {const choix = $derived((e.choisir ?? e.options.length) < e.options.length)}
    <li class={{ fait }}>
      <label>
        <input type="checkbox" checked={fait} onchange={(x) => cocher(cible, i, x.currentTarget.checked)} aria-label="Réuni : {e.options.map(nomDe).join(' ou ')}" />
        <span class="quoi">
          {#each e.options as m, k (m.nom)}
            {#if k}<span class="c-legende">{choix ? 'ou' : 'et'}</span>{/if}
            <span class="matiere"><b>{nomDe(m)}</b>{#if (m.qualite_min ?? 0) > 1}<small>qualité {m.qualite_min} ou plus</small>{/if}<span class="combien">{quantiteDe(m)}</span></span>
            {const lieux = $derived(ou && !fait ? ouTrouver(d.gisements(m.nom)) : null)}
            {#if lieux}<small class="lieux">{lieux}</small>{/if}
          {/each}
        </span>
      </label>
    </li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li + li { border-top: 1px solid rgba(140, 185, 255, 0.1); }
  label { display: flex; align-items: flex-start; gap: var(--e-3); padding: 9px 0; cursor: pointer; }
  input { margin-top: 1px; }
  .quoi { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .matiere { display: flex; align-items: baseline; gap: var(--e-2); }
  b { font-weight: 550; color: var(--c-texte-fort); }
  small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .combien { margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--c-texte-fort); }
  .fait b, .fait .combien { color: var(--c-texte-discret); font-weight: 400; text-decoration: line-through; }
</style>
