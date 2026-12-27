<script lang="ts">
  // Ce que chaque contrat en cours peut rapporter. `onouvrir` : cliquer un plan ouvre sa fiche.
  import { nomDe, possede } from '@copilote/missions';
  import { chanceLisible } from '../lib/plans';
  import { donnees, joueur } from '../lib/plans.svelte';
  import { etat } from '../lib/etat.svelte';

  let { onouvrir, max = 4 }: { onouvrir?: (id: string) => void; max?: number } = $props();
  const d = $derived(donnees());
  const lignes = $derived(!d ? [] : etat.contrats.map((c) => {
    const r = c.contratId ? d.cat.recompenses(c.contratId) : null;
    const contrat = r?.etat === 'connu' ? r.contrat : null;
    return {
      c, contrat, etat: r?.etat ?? 'attente',
      plans: contrat ? d.cat.plansDe(contrat) : [],
      objets: contrat?.objets ?? [],
      tirage: (contrat?.choix ?? []).map((lots) => lots.flatMap((l) => l.objets ?? []).map(nomDe)),
    };
  }));
  const ATTENTE = { attente: 'Récompenses connues dès le premier repère du contrat.', rien: 'Ni plan ni objet : aUEC et réputation.', inconnu: 'Contrat absent des données de cette version.' };
</script>

<ul>
  {#each lignes as l (l.c.missionId)}
    <li>
      <b class="titre">{l.c.titre ?? 'Contrat sans titre'}</b>
      {#if l.contrat}
        <div class="lots">
          {#each l.plans.slice(0, max) as p (p.plan.id)}
            {const mien = $derived(possede(p.plan, joueur()))}
            <svelte:element this={onouvrir ? 'button' : 'span'} type={onouvrir ? 'button' : undefined} role={onouvrir ? undefined : 'note'} class={['lot', { mien }]} onclick={() => onouvrir?.(p.plan.id)}>
              {nomDe(p.plan)}<small>{mien ? 'déjà acquis' : chanceLisible(p.chance)}</small>
            </svelte:element>
          {/each}
          {#if l.plans.length > max}<span class="c-legende">et {l.plans.length - max} autre{l.plans.length - max > 1 ? 's' : ''} plan{l.plans.length - max > 1 ? 's' : ''}</span>{/if}
          {#each l.objets as o, i (i)}<span class="lot">{nomDe(o)}<small>{(o.quantite ?? 1) > 1 ? `× ${o.quantite}` : 'objet'}</small></span>{/each}
          {#each l.tirage as t, i (i)}<span class="lot">{t.slice(0, 2).join(' ou ')}{t.length > 2 ? ' ou…' : ''}<small>au hasard</small></span>{/each}
        </div>
      {:else}<span class="c-legende">{ATTENTE[l.etat as keyof typeof ATTENTE]}</span>{/if}
    </li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr)); gap: var(--e-3) var(--e-5); }
  li { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .titre { font-weight: 600; color: var(--c-texte-fort); }
  .lots { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .lot { display: inline-flex; align-items: baseline; gap: 7px; min-height: 0; padding: 4px 9px; border-radius: var(--r-petit); background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.3); color: var(--c-accent-texte); font-size: var(--t-mini); font-weight: 500; text-align: left; }
  .lot small { font-size: var(--t-mini); font-weight: 400; color: var(--c-texte-doux); }
  .lot.mien { background: var(--c-voile); box-shadow: inset 0 0 0 1px var(--c-trait); color: var(--c-texte-doux); }
</style>
