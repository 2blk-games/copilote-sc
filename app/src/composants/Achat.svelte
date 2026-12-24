<script lang="ts">
  // Où acheter (ou louer) : boutique, lieu, distance depuis toi, prix et date du relevé.
  // Le moins cher d'abord, ou le plus proche quand le jeu dit où tu es.
  import { onMount } from 'svelte';
  import { formatJour } from '@copilote/ui';
  import type { Vente } from '@copilote/encyclopedie';
  import { km } from '../carte/libelles';
  import { etat } from '../lib/etat.svelte';
  import { nomLieu } from '../lib/fiche-mission';
  import { chargerLieux, distanceDepuis, lieuxPrets } from '../lib/lieux.svelte';
  import { aUEC, estVieux, sansPrix } from '../lib/ventes.svelte';

  let { ventes, quoi = 'achat', vide = 'Aucune boutique connue de UEX ne le vend. Il se gagne, se fabrique ou se ramasse peut-être.', court = 8 }:
    { ventes: Vente[]; quoi?: 'achat' | 'location'; vide?: string; court?: number } = $props();

  onMount(() => { chargerLieux().catch(() => {}); }); // sans la carte, pas de distances : la liste reste lisible
  let tout = $state(false);
  let proche = $state(false);

  // L'état du jeu est remplacé quatre fois par seconde : les distances ne se recalculent que si le lieu change.
  const ici = $derived(JSON.stringify(etat.lieu?.chemin ?? []));
  const distances = $derived.by(() => {
    const chemin = JSON.parse(ici) as string[], m = new Map<string, number | null>();
    if (lieuxPrets() && chemin.length) for (const v of ventes) if (v.lieu && !m.has(v.lieu)) m.set(v.lieu, distanceDepuis(chemin, nomLieu(v.lieu)));
    return m;
  });
  const loin = (v: Vente) => (v.lieu ? distances.get(v.lieu) : null) ?? null;
  const situe = $derived(ventes.some((v) => loin(v) !== null));
  const liste = $derived(proche && situe ? [...ventes].sort((a, b) => (loin(a) ?? Infinity) - (loin(b) ?? Infinity) || a.prix - b.prix) : ventes);
  const plusieurs = $derived(new Set(ventes.map((v) => v.ficheId)).size > 1);
</script>

{#if ventes.length}
  <div class="achat">
    <table class="c-tableau">
      <thead><tr>{#if plusieurs}<th>Article</th>{/if}<th>{quoi === 'achat' ? 'Boutique' : 'Loueur'}</th><th class="large">Lieu</th>{#if situe}<th class="nombre">Distance</th>{/if}<th class="nombre">{quoi === 'achat' ? 'Prix' : 'Un jour'}</th><th class="nombre">Relevé le</th></tr></thead>
      <tbody>
        {#each liste.slice(0, tout ? 400 : court) as v, i (i)}
          {const d = $derived(loin(v))}
          <tr>
            {#if plusieurs}<td>{v.article}</td>{/if}
            <td>{v.terminal}<small>{v.lieu ?? ""}</small></td>
            <td class="doux large">{v.lieu ?? '—'}</td>
            {#if situe}<td class="nombre doux">{d === 0 ? 'tu y es' : d === null ? '—' : km(d)}</td>{/if}
            <td class="nombre fort">{aUEC(v.prix)}</td>
            <td class={['nombre', estVieux(v.lu_le) ? 'vieux' : 'doux']} title={estVieux(v.lu_le) ? 'Relevé vieux de plus d’un mois : le prix a pu changer' : undefined}>{v.lu_le ? formatJour(v.lu_le) : 'inconnu'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <div class="suite">
      {#if ventes.length > court}<button type="button" class="petit" onclick={() => (tout = !tout)}>{tout ? 'Réduire' : `Les ${ventes.length} offres`}</button>{/if}
      {#if situe && ventes.length > 1}<button type="button" class="petit" aria-pressed={proche} onclick={() => (proche = !proche)}>{proche ? 'Le moins cher d’abord' : 'Le plus proche d’abord'}</button>{/if}
      <span class="c-legende">Relevés de joueurs sur UEX : le prix en boutique peut avoir changé depuis.</span>
    </div>
  </div>
{:else}<p class="c-vide">{sansPrix() ?? vide}</p>{/if}

<style>
  .achat { min-width: 0; overflow-x: auto; container-type: inline-size; }
  small { display: none; color: var(--c-texte-doux); font-size: var(--t-mini); }
  /* À l'étroit, le lieu passe sous le nom de la boutique. */
  @container (max-width: 640px) { .large { display: none; } small { display: block; } }
  table { width: 100%; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .doux { color: var(--c-texte-doux); }
  .fort { color: var(--c-texte-fort); font-weight: 600; }
  .vieux { color: var(--c-attention-texte); }
  .suite { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-2) var(--e-3); margin-top: var(--e-2); }
  p { margin: 0; }
</style>
