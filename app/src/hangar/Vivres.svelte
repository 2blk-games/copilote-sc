<script lang="ts">
  // Ce qui se mange et se boit : faim et soif rendues, effets et leur durée, pour choisir quoi emporter.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { EFFETS_VIVRES, dureeEffets, effetsConnus, estGenant, filtrerVivres, nomEffet, type PaquetVivres } from '@copilote/equipement';
  import Prix from '../composants/Prix.svelte';
  import Achat from '../composants/Achat.svelte';
  import { ventesDe } from '../lib/ventes.svelte';

  let { paquet }: { paquet: PaquetVivres } = $props();

  let genre = $state<'' | 'boisson' | 'nourriture'>('');
  let effet = $state('');
  let sansGene = $state(false);
  let ouvert = $state<string | null>(null);
  let texte = $state('');
  let tri = $state<'faim' | 'soif' | 'duree' | 'nom'>('faim');

  const TRIS = { faim: 'Nourrit le plus', soif: 'Désaltère le plus', duree: 'Effet le plus long', nom: 'Nom' };
  const liste = $derived(filtrerVivres(paquet, { genre, effet, sansGene, texte, tri }));
  const maxFaim = $derived(Math.max(1, ...paquet.vivres.map((v) => v.faim)));
  const maxSoif = $derived(Math.max(1, ...paquet.vivres.map((v) => v.soif)));
  const minutes = (s: number | undefined) => (s ? `${Math.round(s / 60)} min` : '');
  const nombre = (x: number) => (x > 0 ? formatNombre(Math.round(x)) : '—');
</script>

<div class="vue">
<div class="filtres">
  <label><span class="c-legende">Quoi</span>
    <select bind:value={genre}><option value="">Tout</option><option value="nourriture">À manger</option><option value="boisson">À boire</option></select>
  </label>
  <label><span class="c-legende">Avec l'effet</span>
    <select bind:value={effet}>
      <option value="">Peu importe</option>
      {#each effetsConnus(paquet) as e (e)}<option value={e}>{nomEffet(e)}</option>{/each}
    </select>
  </label>
  <label><span class="c-legende">Trier par</span>
    <select bind:value={tri}>{#each Object.entries(TRIS) as [id, nom] (id)}<option value={id}>{nom}</option>{/each}</select>
  </label>
  <label class="large"><span class="c-legende">Nom</span>
    <input type="search" bind:value={texte} placeholder="Ex. : burrito, ration, smoothie" />
  </label>
  <label class="case"><input type="checkbox" bind:checked={sansGene} /> Sans effet gênant ni alcool</label>
</div>

<div class="tableau">
<Tuile etiquette="Vivres" icone="commerce" note={`${liste.length} sur ${paquet.vivres.length}`} nue>
  <div class="defile c-defile-bas">
    <table class="c-tableau">
      <thead><tr><th>Produit</th><th class="jauge">Faim rendue</th><th class="jauge">Soif rendue</th><th>Effets</th><th class="nombre">Durée</th><th class="nombre">Prix</th></tr></thead>
      <tbody>
        {#each liste as v (v.id)}
          <tr>
            <td><span class="nom">{v.nom_fr ?? v.nom}</span>{#if v.nom_fr && v.nom_fr !== v.nom}<span class="c-legende">{v.nom}</span>{/if}</td>
            <td class="jauge"><span class="fort">{nombre(v.faim)}</span><div class="c-barre" style={`--p:${(v.faim / maxFaim) * 100}`}><i></i></div></td>
            <td class="jauge"><span class="fort">{nombre(v.soif)}</span><div class="c-barre" style={`--p:${(v.soif / maxSoif) * 100}`}><i></i></div></td>
            <td>
              {#each v.effets as e (e.type)}<span class={['effet', { genant: EFFETS_VIVRES[e.type]?.genant }]}>{nomEffet(e.type)}</span>{/each}
              {#if v.bdl > 0}<span class="effet genant">Alcool, taux de drogue +{nombre(v.bdl)}</span>{/if}
              {#if !v.effets.length && v.bdl <= 0}<span class="c-legende">aucun</span>{/if}
            </td>
            <td class="nombre">{minutes(dureeEffets(v)) || '—'}</td>
            <td class="nombre"><Prix article={{ classe: v.id }} ouvert={ouvert === v.id} onclick={() => (ouvert = ouvert === v.id ? null : v.id)} /></td>
          </tr>
          {#if ouvert === v.id}<tr class="detail"><td colspan="6"><Achat ventes={ventesDe({ classe: v.id })} /></td></tr>{/if}
        {:else}
          <tr><td colspan="6" class="c-vide">Rien ne correspond à ces filtres.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</Tuile>
</div>
<p class="c-legende note">Valeurs des fiches du jeu {paquet.meta.version_jeu} pour l'objet entier ; ce sont celles que le jeu écrit dans la description (valeur nutritive, indice d'hydratation, effets). Les habillages d'un même produit ne sont listés qu'une fois. Ce que fait précisément chaque effet n'est pas écrit dans les fiches, donc l'écran ne l'explique pas. Une boisson se boit en plusieurs gorgées : la durée de ses effets n'est pas donnée.</p>
</div>

<style>
  tr.detail > td { background: var(--c-voile); }
  .vue { height: 100%; display: flex; flex-direction: column; }
  .filtres, .note { flex: none; }
  .filtres { display: flex; gap: var(--e-3); align-items: end; margin-bottom: var(--e-3); flex-wrap: wrap; }
  label { display: flex; flex-direction: column; gap: 4px; }
  label.case { flex-direction: row; align-items: center; gap: 8px; min-height: 36px; }
  label.large { flex: 1; min-width: 220px; max-width: 420px; }
  .tableau { flex: 0 1 auto; min-height: 240px; display: flex; }
  .tableau > :global(.tuile) { flex: 1; }
  .defile { min-height: 0; overflow: auto; }
  table { width: 100%; }
  thead th { position: sticky; top: 0; background: var(--c-fond-haut); z-index: 1; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fort, .nom { color: var(--c-texte-fort); font-weight: 600; }
  td .c-legende { margin-left: 8px; }
  .jauge { width: 170px; }
  td.jauge { font-variant-numeric: tabular-nums; }
  td.jauge .fort { display: inline-block; width: 34px; }
  td.jauge .c-barre { display: inline-block; width: 100px; vertical-align: middle; }
  .effet { display: inline-block; margin: 2px 6px 2px 0; padding: 2px 8px; border-radius: 10px; border: 1px solid var(--c-trait, rgba(140, 185, 255, 0.25)); color: var(--c-texte-fort); font-size: 0.92em; }
  .effet.genant { color: var(--c-attention); border-color: color-mix(in srgb, var(--c-attention) 45%, transparent); }
  .note { margin: var(--e-3) 0 0; max-width: 1500px; }
</style>
