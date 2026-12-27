<script lang="ts">
  // La mission suivie en grand avec ses étapes et ce qu'il reste à réunir (fiche préparée par le PC),
  // puis le solde et les autres contrats en cours.
  import { formatDuree, formatEcart, formatNombre } from '@copilote/ui';
  import { etat, horloge } from '../../lib/etat.svelte';
  import { carnet } from '../liaison.svelte';

  const m = $derived(etat.mission);
  const contrat = $derived(etat.contrats.find((c) => c.titre && c.titre === m?.titre));
  const f = $derived(carnet.fiches.find((x) => x.missionId === contrat?.missionId));
  const reste = $derived(m?.finLe != null ? (m.finLe - horloge.maintenant) / 1000 : null);
  const autres = $derived(etat.contrats.filter((c) => c.titre && c.titre !== m?.titre));
  const gain = $derived(etat.solde?.debutSession != null ? etat.solde.aUEC - etat.solde.debutSession : null);
</script>

<div class="t-vue mission">
  <section class="t-bloc suivie t-defile">
    {#if m}
      <h2 class="t-titre">Mission suivie{m.donneur ? ` · ${m.donneur}` : ''}</h2>
      <p class="titre">{m.titre}</p>
      {#if m.objectif}<p class="objectif">{m.objectif}</p>{/if}
      {#if f && (f.etapes.length > 1 || f.demandes.length)}
        <ol class="etapes">
          {#each f.etapes as e, i (i)}<li class={{ encours: e.encours }} aria-current={e.encours ? 'step' : undefined}><b>{i + 1}</b><span>{e.texte}</span></li>{/each}
        </ol>
        {#if f.demandes.length}
          <ul class="demandes">
            {#each f.demandes as d, i (i)}<li class={d.etat}><b>{d.texte}</b><span>{d.etat === 'livre' ? 'Livré' : d.etat === 'reuni' ? 'Réuni' : (d.ou ?? 'À trouver')}</span></li>{/each}
          </ul>
        {/if}
      {/if}
      <div class="bas">
        {#if m.total > 0}
          <span class="t-grand">{m.faits}<span class="t-unite">sur {m.total}</span></span>
        {/if}
        {#if reste != null}<span class={['t-grand', { presse: reste < 300 }]}>{reste > 0 ? formatDuree(reste) : 'Expirée'}<span class="t-unite">{reste > 0 ? 'restant' : ''}</span></span>{/if}
        {#if m.total > 0}<div class="c-barre" style:--p={Math.min(100, (m.faits / m.total) * 100)}><i></i></div>{/if}
      </div>
    {:else}
      <h2 class="t-titre">Mission suivie</h2>
      <p class="vide">Aucune. Suis un contrat dans le mobiGlas, il s'affiche ici.</p>
    {/if}
  </section>
  <div class="cote">
    <section class="t-bloc">
      <h2 class="t-titre">Solde</h2>
      {#if etat.solde}
        <p class="t-grand solde">{formatNombre(etat.solde.aUEC)}<span class="t-unite">aUEC</span></p>
        {#if gain != null}<p class={gain > 0 ? 'c-ton-ok' : gain < 0 ? 'c-ton-attention' : 'vide'}>{formatEcart(gain)} cette session</p>{/if}
      {:else}<p class="vide">Pas encore transmis.</p>{/if}
    </section>
    <section class="t-bloc contrats t-defile">
      <h2 class="t-titre">Autres contrats</h2>
      <ul>
        {#each autres as c, i (i)}<li><b>{c.titre}</b>{#if c.objectif}<span>{c.objectif}</span>{/if}</li>{:else}<li class="vide">Aucun autre contrat en cours.</li>{/each}
      </ul>
    </section>
  </div>
</div>

<style>
  .mission { grid-template-rows: minmax(0, 1.2fr) minmax(0, 1fr); }
  p { margin: 0; }
  .suivie { display: flex; flex-direction: column; gap: 0.6rem; }
  .titre { font-size: 1.5rem; font-weight: 600; font-stretch: 90%; line-height: 1.15; color: var(--c-texte-fort); }
  .objectif { font-size: 1.3rem; line-height: 1.3; }
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .etapes li { display: flex; gap: 0.7rem; align-items: baseline; color: var(--c-texte-doux); font-size: 1.1rem; }
  .etapes li span { color: inherit; }
  .etapes li b { color: inherit; font-variant-numeric: tabular-nums; }
  .etapes .encours { color: var(--c-accent-texte); }
  .demandes { padding-top: 0.6rem; border-top: 1px solid var(--c-trait); }
  .demandes .reuni b, .demandes .livre b { color: var(--c-texte-doux); font-weight: 400; }
  .demandes .reuni span, .demandes .livre span { color: var(--c-ok); }
  .bas { margin-top: auto; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.7rem 1rem; }
  .bas .c-barre { flex: 1 0 100%; }
  .presse { color: var(--c-attention); }
  .cote { min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 10px; }
  .solde { margin: 0.4rem 0 0.2rem; }
  .vide { color: var(--c-texte-doux); font-size: 1.1rem; }
  ul { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.7rem; }
  li { display: grid; gap: 2px; }
  li b { font-weight: 600; color: var(--c-texte-fort); }
  li span { color: var(--c-texte-doux); }
  @media (orientation: landscape) { .mission { grid-template: minmax(0, 1fr) / minmax(0, 1.35fr) minmax(0, 1fr); } }
</style>
