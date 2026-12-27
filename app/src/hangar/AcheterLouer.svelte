<script lang="ts">
  // Tout ce qui s'achète ou se loue en jeu, vaisseaux et véhicules au sol, d'après les relevés UEX :
  // le prix le plus bas de chaque côté, et un clic pour voir les boutiques et les loueurs.
  import { Tuile } from '@copilote/ui';
  import { normaliser, offresVehicules, type OffreVehicule } from '@copilote/encyclopedie';
  import type { Arsenal } from '@copilote/equipement';
  import Achat from '../composants/Achat.svelte';
  import { lIndex, prix } from '../lib/encyclopedie.svelte';
  import { regarder } from '../lib/hangar.svelte';
  import { aUEC, sansPrix } from '../lib/ventes.svelte';

  let { ars }: { ars: Arsenal | null } = $props();

  let quoi = $state<'' | 'location' | 'achat'>('');
  let genre = $state<'' | 'vaisseau' | 'vehicule'>('');
  let tri = $state<'nom' | 'location' | 'achat'>('nom');
  let texte = $state('');
  let ouvert = $state<string | null>(null);

  const TRIS = { nom: 'Nom', location: 'Location la moins chère', achat: 'Achat le moins cher' };
  const tout = $derived.by(() => { void prix.revision; const i = lIndex(); return i ? offresVehicules(i) : []; });
  const mini = (o: OffreVehicule, q: 'location' | 'achat') => (q === 'location' ? o.locations : o.achats)[0]?.prix ?? Infinity;
  const liste = $derived.by(() => {
    const mots = normaliser(texte).split(' ').filter(Boolean), q = tri;
    const l = tout.filter((o) =>
      (!quoi || (quoi === 'location' ? o.locations : o.achats).length) && (!genre || o.genre === genre)
      && mots.every((m) => normaliser(`${o.nom} ${o.nom_en ?? ''} ${o.role ?? ''}`).includes(m)));
    // Sans prix de ce côté, en bas de liste ; à égalité, l'ordre alphabétique reste.
    return q === 'nom' ? l : l.sort((a, b) => (mini(a, q) === mini(b, q) ? 0 : mini(a, q) - mini(b, q)));
  });
  const louables = $derived(tout.filter((o) => o.locations.length).length);
  const GENRES = { vaisseau: 'Vaisseau', vehicule: 'Véhicule au sol' };
  const offres = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
</script>

<div class="vue">
<div class="filtres">
  <label><span class="c-legende">Je veux</span>
    <select bind:value={quoi}><option value="">Acheter ou louer</option><option value="location">Louer</option><option value="achat">Acheter</option></select>
  </label>
  <label><span class="c-legende">Quoi</span>
    <select bind:value={genre}><option value="">Vaisseaux et véhicules</option><option value="vaisseau">Vaisseaux</option><option value="vehicule">Véhicules au sol</option></select>
  </label>
  <label><span class="c-legende">Trier par</span>
    <select bind:value={tri}>{#each Object.entries(TRIS) as [id, nom] (id)}<option value={id}>{nom}</option>{/each}</select>
  </label>
  <label class="large"><span class="c-legende">Nom ou rôle</span>
    <input type="search" bind:value={texte} placeholder="Ex. : cutlass, ROC, transport" />
  </label>
</div>

<div class="tableau">
<Tuile etiquette="Vaisseaux et véhicules" icone="solde" note={tout.length ? `${liste.length} sur ${tout.length}` : null} nue>
  <div class="defile c-defile-bas">
    <table class="c-tableau">
      <thead><tr><th>Modèle</th><th>Genre</th><th>Rôle</th><th class="nombre">Louer, un jour</th><th class="nombre">Acheter</th><th></th></tr></thead>
      <tbody>
        {#each liste as o (o.id)}
          {const v = $derived(ars?.vaisseau(o.classe))}
          {const basculer = () => (ouvert = ouvert === o.id ? null : o.id)}
          <tr>
            <td><button type="button" class="nom" aria-expanded={ouvert === o.id} onclick={basculer}>{o.nom}{#if o.nom_en}<small>{o.nom_en}</small>{/if}</button></td>
            <td class="doux">{o.genre ? GENRES[o.genre] : '—'}</td>
            <td class="doux">{o.role ?? '—'}</td>
            <td class="nombre">{#if o.locations.length}<span class="fort">{aUEC(o.locations[0].prix)}</span><small>{offres(o.locations.length, 'loueur')}</small>{:else}<span class="c-absent" title="Aucun loueur connu de UEX" aria-label="Aucun loueur connu">—</span>{/if}</td>
            <td class="nombre">{#if o.achats.length}<span class="fort">{aUEC(o.achats[0].prix)}</span><small>{offres(o.achats.length, 'vendeur')}</small>{:else}<span class="c-absent" title="Aucun vendeur connu de UEX" aria-label="Aucun vendeur connu">—</span>{/if}</td>
            <td class="nombre"><button type="button" class="petit" onclick={basculer}>{ouvert === o.id ? 'Fermer' : 'Voir où'}</button></td>
          </tr>
          {#if ouvert === o.id}
            <tr class="detail"><td colspan="6">
              <div class="deux">
                <section><h3>Où le louer</h3><Achat ventes={o.locations} quoi="location" vide="Aucun loueur en jeu connu de UEX." /></section>
                <section><h3>Où l'acheter</h3><Achat ventes={o.achats} vide="Aucun vendeur en jeu connu de UEX." /></section>
              </div>
              {#if v}<button type="button" class="petit" onclick={() => regarder(v.id)}>Voir son équipement</button>{/if}
            </td></tr>
          {/if}
        {:else}
          <tr><td colspan="6" class="c-vide">{tout.length ? 'Rien ne correspond à ces filtres.' : (sansPrix() ?? 'UEX n’a donné aucun prix.')}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</Tuile>
</div>
<p class="c-legende note">Relevés de joueurs sur UEX, prix pour un jour de location.{#if tout.length}{' '}UEX connaît un loueur pour {louables} modèles sur {tout.length} : un modèle sans loueur ici se loue peut-être quand même, sans que personne l'ait relevé.{/if}</p>
</div>

<style>
  .vue { height: 100%; display: flex; flex-direction: column; }
  .filtres, .note { flex: none; }
  .filtres { display: flex; gap: var(--e-3); align-items: end; margin-bottom: var(--e-3); flex-wrap: wrap; }
  label { display: flex; flex-direction: column; gap: 4px; }
  label.large { flex: 1; min-width: 220px; max-width: 420px; }
  .tableau { flex: 0 1 auto; min-height: 240px; display: flex; }
  .tableau > :global(.tuile) { flex: 1; }
  .defile { min-height: 0; overflow: auto; }
  table { width: 100%; }
  .defile > table > thead th { position: sticky; top: 0; background: var(--c-fond-haut); z-index: 1; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fort { color: var(--c-texte-fort); font-weight: 600; }
  .doux, small { color: var(--c-texte-doux); }
  small { display: block; font-size: var(--t-mini); font-weight: 400; }
  .nom { min-height: 0; padding: 0; background: none; box-shadow: none; color: var(--c-texte-fort); font: inherit; font-weight: 600; text-align: left; }
  .nom:hover { background: none; box-shadow: none; color: var(--c-accent-texte); }
  tr.detail > td { background: var(--c-voile); }
  .deux { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e-5); align-items: start; margin-bottom: var(--e-2); }
  h3 { margin: 0 0 var(--e-2); font-size: var(--t-petit); color: var(--c-texte-fort); }
  .note { margin: var(--e-3) 0 0; }
  @container (max-width: 1000px) { .deux { grid-template-columns: 1fr; } }
</style>
