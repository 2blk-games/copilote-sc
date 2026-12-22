<script lang="ts">
  // Les contrats qui donnent un plan : chance, condition de rang, systèmes. Les accessibles d'abord.
  import { originesTriees } from '@copilote/missions';
  import { ACCES, chanceLisible, lignesOrigines, titreDe } from '../lib/plans';
  import { donnees, mesPlans } from '../lib/plans.svelte';

  let { id }: { id: string } = $props();
  const d = $derived(donnees()!);
  const liste = $derived(lignesOrigines(d.cat.paquet, originesTriees(d.cat, id, mesPlans.rangs)));
  const evenements = $derived(d.cat.evenements(id));
  let tout = $state(false);
  const vus = $derived(tout ? liste : liste.slice(0, 6));
</script>

{#if liste.length}
  <ul>
    {#each vus as { cle, o, conditions, lieux, variantes } (cle)}
      {const a = $derived(ACCES[o.acces])}
      <li>
        <span class="chance"><b class="c-n3">{chanceLisible(o.chance)}</b></span>
        <span class="quoi">
          <b>{titreDe(o.contrat)}</b>
          {#each conditions as c (c)}<small>{c}</small>{/each}
          <small>{[lieux, variantes > 1 ? `${variantes} variantes` : null, o.parmi > 1 ? `un plan tiré parmi ${o.parmi}` : null, o.contrat.evenement ? 'pendant un événement' : null, o.contrat.suite ? "après d'autres contrats" : null].filter(Boolean).join(' · ')}</small>
          {#if o.contrat.a_confirmer}<small class="c-ton-attention">Activé par le serveur : pas certain qu'il soit en jeu</small>{/if}
        </span>
        <span class="c-mot c-ton-{a.ton}">{a.mot}</span>
      </li>
    {/each}
  </ul>
  {#if liste.length > 6}<button type="button" class="lien" onclick={() => (tout = !tout)}>{tout ? 'Montrer moins' : `Voir les ${liste.length - 6} autres contrats`}</button>{/if}
{/if}
{#each evenements as e (e.camp + e.points)}
  <p class="c-legende">Événement {e.camp} : palier de {e.points.toLocaleString('fr-FR')} points{e.parmi > 1 ? `, un plan parmi ${e.parmi}` : ''}.</p>
{/each}
{#if !liste.length && !evenements.length}
  <p class="c-vide">{d.cat.plan(id)?.depart ? 'Tout le monde a ce plan dès le départ.' : "Aucun contrat du jeu ne donne ce plan dans cette version. Il peut venir d'ailleurs, ou ne pas être encore en jeu."}</p>
{/if}

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: var(--e-3); align-items: start; padding: 9px 0; }
  li + li { border-top: 1px solid rgba(140, 185, 255, 0.1); }
  .chance b { white-space: normal; }
  .quoi { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .quoi b { font-weight: 550; color: var(--c-texte-fort); }
  small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  small.c-ton-attention { color: var(--c-attention); }
  .c-mot { padding-top: 2px; }
  p { margin: 0; }
  button { align-self: flex-start; }
</style>
