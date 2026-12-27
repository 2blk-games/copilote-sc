<script lang="ts">
  // Voyage quantique : le moteur d'un vaisseau et ceux qu'on peut monter à la place, l'autonomie d'un plein,
  // et pour un trajet donné le temps et le carburant. Estimations à partir des fiches du jeu.
  import { onMount } from 'svelte';
  import { Tuile, formatDuree, formatNombre } from '@copilote/ui';
  import {
    autonomieQuantique, bilanTrajet, moteurDorigine, moteursCompatibles, nomAffiche, nomRole,
    type Arsenal, type MoteurQuantique, type Vaisseau,
  } from '@copilote/equipement';
  import { etat } from '../lib/etat.svelte';
  import { regard } from '../lib/hangar.svelte';
  import { chargerLieux, lieuConnu, lieuxPrets, nomsDeLieux, trajetLieux } from '../lib/lieux.svelte';
  import ChoixVaisseau from './ChoixVaisseau.svelte';
  import Prix from '../composants/Prix.svelte';
  import Achat from '../composants/Achat.svelte';
  import { ventesDe } from '../lib/ventes.svelte';

  let { ars }: { ars: Arsenal } = $props();
  onMount(() => { chargerLieux(); });

  const aBord = $derived(ars.vaisseau(etat.vaisseau?.classe));
  const v = $derived<Vaisseau | undefined>(ars.vaisseau(regard.id));
  function voir(x: Vaisseau) {
    if (regard.id?.toLowerCase() !== x.id.toLowerCase()) { regard.id = x.id; regard.cle = null; regard.choix = {}; }
    choisi = '';
  }
  $effect(() => { if (!regard.id && aBord) voir(aBord); });

  const origine = $derived(v ? moteurDorigine(ars, v) : undefined);
  const possibles = $derived(v ? moteursCompatibles(ars, v) : []);
  let choisi = $state('');
  const q = $derived<MoteurQuantique | undefined>(possibles.find((m) => m.id === choisi) ?? origine);
  const reservoir = $derived(v?.reservoir_quantique_scu ?? null);
  const autonomie = $derived(q ? autonomieQuantique(q, reservoir) : null);

  const ici = $derived(etat.lieu?.chemin[etat.lieu.chemin.length - 1] ?? '');
  let de = $state('');
  let deTouche = $state(false);
  let vers = $state('');
  $effect(() => { if (!deTouche && ici && lieuxPrets() && lieuConnu(ici)) de = ici; });
  const noms = $derived(lieuxPrets() ? nomsDeLieux() : []);
  const route = $derived(lieuxPrets() && de.trim() && vers.trim() ? trajetLieux(de, vers) : null);
  /** Le moteur dont on regarde les boutiques. */
  let achete = $state<string | null>(null);
  const metres = $derived(route ? route.km * 1000 : null);
  const b = $derived(q && metres !== null && route ? bilanTrajet(q, metres, reservoir, route.vols) : null);

  const n = (x: number | null | undefined, chiffres = 0) =>
    x === null || x === undefined ? '—' : chiffres ? x.toLocaleString('fr-FR', { maximumFractionDigits: chiffres, minimumFractionDigits: chiffres }) : formatNombre(Math.round(x));
  const gm = (m: number | null) => (m === null ? '—' : n(m / 1e9, m < 100e9 ? 1 : 0));
</script>

<datalist id="lieux-quantique">{#each noms as nom (nom)}<option value={nom}></option>{/each}</datalist>

<div class="haut">
  <ChoixVaisseau {ars} onchoisir={voir} />
  {#if aBord && aBord.id !== v?.id}
    <button type="button" class="petit" onclick={() => voir(aBord)}>Mon vaisseau actuel : {nomAffiche(aBord)}</button>
  {/if}
</div>

{#if !v}
  <div class="c-ecran-vide">
    <h2>Aucun vaisseau choisi</h2>
    <p>Cherche un vaisseau pour voir son moteur quantique, la distance qu'il franchit avec un plein, et combien de temps et de carburant demande un trajet.</p>
    <p class="c-legende">Quand tu es assis dans un vaisseau, la vue s'ouvre sur lui.</p>
  </div>
{:else if !q}
  <div class="c-plaque vide"><p>{nomAffiche(v)} n'a pas de moteur quantique dans son équipement d'origine.</p></div>
{:else}
  <div class="titre">
    <div>
      <h2>{nomAffiche(v)}</h2>
      <span class="c-legende">{nomRole(v.role) ?? 'Rôle non renseigné'} · moteur quantique de taille {q.taille}</span>
    </div>
    <label class="moteur"><span class="c-legende">Moteur monté</span>
      <select value={q.id} onchange={(e) => (choisi = e.currentTarget.value)}>
        {#each possibles as m (m.id)}<option value={m.id}>{nomAffiche(m)} · {n(m.vitesse_m_s / 1000)} km/s{m.id === origine?.id ? ' (origine)' : ''}</option>{/each}
      </select>
    </label>
  </div>

  <div class="chiffres">
    <Tuile etiquette="Vitesse de croisière" icone="vitesse" ton={q.id !== origine?.id ? 'voix' : 'neutre'}>
      <div><span class="c-n1">{n(q.vitesse_m_s / 1000)}</span><span class="c-unite">km/s</span></div>
      <span class="c-legende">Mise en route {n(q.mise_en_route_s, 1)} s · repos {n(q.repos_s, 1)} s après le saut</span>
    </Tuile>
    <Tuile etiquette="Autonomie d'un plein" icone="quantum">
      <div><span class="c-n2">{gm(autonomie)}</span><span class="c-unite">Gm</span></div>
      <span class="c-legende">{reservoir ? `Réservoir de ${n(reservoir, 2)} SCU · ${n(q.carburant_scu_par_gm * 1000, 1)} millièmes de SCU par Gm` : 'Réservoir non trouvé dans la fiche du vaisseau'}</span>
    </Tuile>
    <Tuile etiquette="Ce trajet" icone="horloge" ton={b && b.suffisant === false ? 'alerte' : 'neutre'}>
      {#if b}
        <div><span class="c-n2">{formatDuree(b.duree)}</span></div>
        <span class="c-legende">{gm(b.metres)} Gm{route && route.vols > 1 ? ` en ${route.vols} sauts, portail compris` : ''} · {n(b.carburant, 2)} SCU de carburant</span>
      {:else}
        <div><span class="c-n2">—</span></div>
        <span class="c-legende">{de.trim() && vers.trim() && lieuxPrets() ? 'Lieu inconnu de la carte : choisis-le dans la liste.' : 'Indique un départ et une arrivée ci-dessous.'}</span>
      {/if}
    </Tuile>
    <Tuile etiquette="Part du plein" icone="hydrogene" ton={b && b.suffisant === false ? 'alerte' : 'neutre'}>
      {#if b && b.part !== null}
        <div><span class="c-n2">{n(b.part * 100)}</span><span class="c-unite">%</span></div>
        <div class="c-barre" style="--p:{Math.min(100, b.part * 100)}"><i></i></div>
        <span class="c-legende">{b.suffisant ? (b.fois && b.fois > 1 ? `Un plein fait ${b.fois} fois ce trajet` : 'Un plein suffit, sans marge pour le retour') : 'Un plein ne suffit pas : prévois un ravitaillement en route'}</span>
      {:else}
        <div><span class="c-n2">—</span></div>
        <span class="c-legende">Calculé dès que le trajet est connu</span>
      {/if}
    </Tuile>
  </div>

  <div class="bloc"><Tuile etiquette="Trajet" icone="carte">
    <div class="trajet">
      <label><span class="c-legende">Je pars de</span>
        <input type="text" list="lieux-quantique" bind:value={de} oninput={() => (deTouche = true)} placeholder="Ex. : Area18" /></label>
      <label><span class="c-legende">Je vais à</span>
        <input type="text" list="lieux-quantique" bind:value={vers} placeholder="Ex. : New Babbage" /></label>
      <button type="button" class="petit" disabled={!de || !vers} onclick={() => { [de, vers] = [vers, de]; deTouche = true; }}>Inverser</button>
    </div>
  </Tuile></div>

  <Tuile etiquette="Moteurs de cette taille" icone="quantum" note={`${possibles.length} moteur${possibles.length > 1 ? 's' : ''}`} nue>
    <div class="defile c-defile-bas">
      <table class="c-tableau">
        <thead><tr><th>Moteur</th><th class="nombre">Vitesse</th><th class="nombre">Mise en route</th><th class="nombre">Repos</th><th class="nombre">Carburant</th><th class="nombre">Autonomie</th><th class="nombre">Ce trajet</th><th class="nombre">Carburant du trajet</th><th class="nombre">Prix</th><th></th></tr></thead>
        <tbody>
          {#each possibles as m (m.id)}
            {const bm = $derived(metres !== null && route ? bilanTrajet(m, metres, reservoir, route.vols) : null)}
            <tr class={{ actif: m.id === q.id }}>
              <td><span class="nom">{nomAffiche(m)}</span>{#if m.id === origine?.id} <span class="c-etiq">Origine</span>{/if}</td>
              <td class="nombre fort">{n(m.vitesse_m_s / 1000)} km/s</td>
              <td class="nombre">{n(m.mise_en_route_s, 1)} s</td>
              <td class="nombre">{n(m.repos_s, 1)} s</td>
              <td class="nombre">{n(m.carburant_scu_par_gm * 1000, 1)} /Gm</td>
              <td class="nombre">{gm(autonomieQuantique(m, reservoir))} Gm</td>
              <td class="nombre">{bm ? formatDuree(bm.duree) : '—'}</td>
              <td class={['nombre', bm && bm.suffisant === false && 'c-ton-alerte']}>{bm ? `${n(bm.carburant, 2)} SCU` : '—'}</td>
              <td class="nombre"><Prix article={{ classe: m.id }} ouvert={achete === m.id} onclick={() => (achete = achete === m.id ? null : m.id)} /></td>
              <td><button type="button" class="petit" disabled={m.id === q.id} onclick={() => (choisi = m.id)}>Essayer</button></td>
            </tr>
            {#if achete === m.id}<tr class="detail"><td colspan="10"><Achat ventes={ventesDe({ classe: m.id })} /></td></tr>{/if}
          {/each}
        </tbody>
      </table>
    </div>
  </Tuile>
  <p class="c-legende note">Estimations à partir des fiches du jeu {ars.paquet.version_jeu}. La durée suppose une accélération puis un freinage réguliers autour de la vitesse de croisière : le jeu fait un peu plus doux, compte quelques secondes d'écart. L'unité du carburant n'est pas écrite dans les fiches (lecture retenue : millièmes de SCU par mégamètre) : vérifie une fois en jeu sur un trajet que tu connais. La distance est la ligne droite entre les deux lieux de la carte ; entre deux systèmes, elle passe par les portails. « Carburant » est en millièmes de SCU par Gm. L'app ne monte rien dans le jeu.</p>
{/if}

<style>
  tr.detail > td { background: var(--c-voile); }
  .haut { display: grid; grid-template-columns: minmax(280px, 520px) auto; gap: var(--e-3); align-items: center; justify-content: start; margin-bottom: var(--e-4); }
  .vide { padding: var(--e-5); max-width: 640px; }
  .titre { display: flex; justify-content: space-between; align-items: end; gap: var(--e-4); margin-bottom: var(--e-4); flex-wrap: wrap; }
  h2 { margin: 0; font-size: var(--t-titre); color: var(--c-texte-fort); }
  label { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .titre .moteur { flex-direction: row; align-items: center; gap: var(--e-3); }
  .titre select { min-width: 320px; }
  .chiffres { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--e-4); margin-bottom: var(--e-4); }
  .chiffres .c-barre { margin: 6px 0; }
  .defile { overflow: auto; }
  .bloc { margin-bottom: var(--e-4); }
  .trajet { display: grid; grid-template-columns: 1fr 1fr auto; gap: var(--e-3); align-items: end; }
  .trajet input { width: 100%; }
  table { width: 100%; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fort, .nom { color: var(--c-texte-fort); font-weight: 600; }
  tr.actif td:first-child { box-shadow: inset 3px 0 0 var(--c-accent); }
  .note { margin: var(--e-4) 0 0; max-width: 1100px; }
  @container (max-width: 1100px) { .chiffres { grid-template-columns: repeat(2, 1fr); } }
</style>
