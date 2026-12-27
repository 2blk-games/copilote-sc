<script lang="ts">
  // Où trouver une demande de mission : boutiques, butin, gisements, ou mission qui la donne.
  // Trois lignes suffisent pour décider ; le reste s'ouvre sur un clic.
  import type { Demande } from '@copilote/missions';
  import { ouvrirFiche, lIndex, prix } from '../lib/encyclopedie.svelte';
  import { nomLieu, sourcesDe } from '../lib/fiche-mission';
  import { distanceDepuis, lieuxPrets } from '../lib/lieux.svelte';
  import { km } from '../carte/libelles';

  let { demande, chemin }: { demande: Demande; chemin: string[] } = $props();
  let tout = $state(false);
  const COURT = 3;

  const s = $derived.by(() => { void prix.revision; const i = lIndex(); return i ? sourcesDe(i, demande) : null; });
  const boutiques = $derived((s?.boutiques ?? [])
    .map((b) => ({ ...b, km: b.detail && lieuxPrets() ? distanceDepuis(chemin, nomLieu(b.detail)) : null }))
    .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || a.prix! - b.prix!));
  const lignes = $derived([
    ...boutiques.map((b) => ({ quoi: b.nom, ou: b.detail ?? '', fait: `${b.prix!.toLocaleString('fr-FR')} aUEC`, plus: b.km === 0 ? 'tu y es' : b.km ? km(b.km) : '' })),
    ...(s?.gisements ?? []).map((g) => ({ quoi: g.nom, ou: g.detail ?? '', fait: `${g.chance_pct!.toLocaleString('fr-FR')} %`, plus: 'des gisements' })),
    ...(s?.butin ?? []).map((b) => ({ quoi: b.nom, ou: 'butin', fait: `${b.chance_pct!.toLocaleString('fr-FR')} %`, plus: 'par tirage' })),
  ]);
  const caches = $derived(lignes.length - COURT);
  const sansPrix = $derived(!!demande.objet && !boutiques.length && prix.etat !== 'pret');
</script>

{#if s}
  <div class="ou">
    {#if lignes.length}
      <ul>
        {#each lignes.slice(0, tout ? 60 : COURT) as l, i (i)}
          <li><span class="quoi">{l.quoi}<small>{l.ou}</small></span><span class="fait">{l.fait}<small>{l.plus}</small></span></li>
        {/each}
      </ul>
    {/if}
    {#if s.missions.length}<p>Se gagne aussi en mission : {s.missions.slice(0, 3).join(', ')}{s.missions.length > 3 ? ` et ${s.missions.length - 3} autres` : ''}.</p>{/if}
    {#if sansPrix}
      <p>{prix.etat === 'chargement' ? 'Demande des boutiques à UEX…' : 'Les boutiques viennent de UEX, qui ne répond pas pour l’instant.'}</p>
    {:else if !lignes.length && !s.missions.length}
      <p>Ni boutique, ni butin, ni gisement connu : les fichiers du jeu ne disent pas où le trouver.</p>
    {/if}
    {#if s.piege}<p class="piege">Un autre objet du jeu porte le même nom et ne compterait pas. Fie-toi seulement aux endroits listés ici.</p>{/if}
    <div class="suite">
      {#if caches > 0}<button type="button" class="petit" onclick={() => (tout = !tout)}>{tout ? 'Réduire' : `${caches} autre${caches > 1 ? 's' : ''} endroit${caches > 1 ? 's' : ''}`}</button>{/if}
      {#if s.fiche}<button type="button" class="petit" onclick={() => ouvrirFiche(s.fiche!)}>Voir dans l'encyclopédie</button>{/if}
    </div>
  </div>
{/if}

<style>
  .ou { display: flex; flex-direction: column; gap: 6px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: baseline; justify-content: space-between; gap: var(--e-4); padding: 5px 0; font-size: var(--t-petit); }
  li + li { border-top: 1px solid rgba(140, 185, 255, 0.08); }
  .quoi, .fait { display: flex; flex-direction: column; min-width: 0; }
  .fait { flex: none; text-align: right; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  p { margin: 0; font-size: var(--t-petit); color: var(--c-texte-doux); }
  .piege { color: var(--c-attention-texte); }
  .suite { display: flex; flex-wrap: wrap; gap: var(--e-2); }
  .suite:empty { display: none; }
</style>
