<script lang="ts">
  // Comparateur d'armes de vaisseau : toutes les armes du patch, filtrées par taille et par genre,
  // triées par la colonne qui t'intéresse.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { GENRES_DEGATS, aMunitions, alpha, autonomie, correspond, dps, genrePrincipal, nomAffiche, portee, sansJumelles, tirsParSeconde, type Arme, type Arsenal } from '@copilote/equipement';
  import Prix from '../composants/Prix.svelte';
  import Achat from '../composants/Achat.svelte';
  import { prixMini, ventesDe } from '../lib/ventes.svelte';

  let { ars }: { ars: Arsenal } = $props();

  let taille = $state('');
  let genre = $state('');
  let texte = $state('');
  let propres = $state(false);
  let enVente = $state(false);
  let ouvert = $state<string | null>(null);
  let tri = $state<'dps' | 'alpha' | 'portee' | 'vitesse' | 'cadence' | 'prix'>('dps');

  const TRIS = { dps: 'Dégâts par seconde', alpha: 'Dégâts par tir', portee: 'Portée', vitesse: 'Vitesse du projectile', cadence: 'Cadence', prix: 'Prix, le moins cher d’abord' };
  const valeur = (a: Arme) =>
    (tri === 'prix' ? -(prixMini({ classe: a.id }) ?? Infinity) : tri === 'dps' ? dps(a) : tri === 'alpha' ? alpha(a) : tri === 'portee' ? portee(a) : tri === 'vitesse' ? a.vitesse_m_s : tirsParSeconde(a)) ?? -1;
  const tailles = $derived([...new Set(ars.paquet.armes.map((a) => a.taille ?? 0))].sort((a, b) => a - b));
  // Seulement les genres que des armes de vaisseau infligent d'après les fiches : pas de filtre toujours vide.
  const genres = $derived(Object.entries(GENRES_DEGATS).filter(([id]) => ars.paquet.armes.some((a) => genrePrincipal(a) === id)));
  const liste = $derived(
    sansJumelles(ars.paquet.armes)
      .filter((a) => (propres || !a.propre) && (!enVente || prixMini({ classe: a.id }) !== null) && (taille === '' || a.taille === Number(taille))
        && (genre === '' || (genre === 'munitions' ? aMunitions(a) : genre === 'sans' ? !aMunitions(a) : genrePrincipal(a) === genre))
        && correspond(`${a.nom} ${a.nom_fr ?? ''} ${a.fabricant ?? ''}`, texte))
      .sort((x, y) => valeur(y) - valeur(x) || 0)); // deux armes sans prix : Infinity − Infinity n'est pas un nombre
  const maxi = $derived(Math.max(1, ...liste.map((a) => dps(a) ?? 0)));
  const n = (x: number | null | undefined, chiffres = 0) =>
    x === null || x === undefined ? '—' : chiffres ? x.toLocaleString('fr-FR', { maximumFractionDigits: chiffres }) : formatNombre(Math.round(x));
  const MODES = { coup: 'Coup par coup', rafale: 'Rafale', charge: 'À charge', faisceau: 'Faisceau', salve: 'Salve' };
</script>

<div class="vue">
<div class="filtres">
  <label><span class="c-legende">Taille</span>
    <select bind:value={taille}><option value="">Toutes</option>{#each tailles as t (t)}<option value={String(t)}>Taille {t}</option>{/each}</select>
  </label>
  <label><span class="c-legende">Genre</span>
    <select bind:value={genre}>
      <option value="">Tous</option>
      <option value="sans">Sans munitions (énergie)</option>
      <option value="munitions">À munitions</option>
      {#each genres as [id, nom] (id)}<option value={id}>Dégâts : {nom.toLowerCase()}</option>{/each}
    </select>
  </label>
  <label><span class="c-legende">Trier par</span>
    <select bind:value={tri}>{#each Object.entries(TRIS) as [id, nom] (id)}<option value={id}>{nom}</option>{/each}</select>
  </label>
  <label class="large"><span class="c-legende">Nom ou fabricant</span>
    <input type="search" bind:value={texte} placeholder="Ex. : panther, behr" />
  </label>
  <label class="case"><input type="checkbox" bind:checked={propres} /> Montrer aussi les armes propres à un vaisseau</label>
  <label class="case"><input type="checkbox" bind:checked={enVente} /> En vente seulement</label>
</div>

<div class="tableau">
<Tuile etiquette="Armes de vaisseau" icone="armes" note={`${liste.length} arme${liste.length > 1 ? 's' : ''}`} nue>
  <div class="defile c-defile-bas">
    <table class="c-tableau">
      <thead><tr><th>Arme</th><th>Taille</th><th>Tir</th><th>Dégâts</th><th class="nombre">Dég./s</th><th class="barre"></th><th class="nombre">Par tir</th><th class="nombre">Tirs/s</th><th class="nombre">Portée</th><th class="nombre">Vitesse</th><th class="nombre">Munitions</th><th class="nombre">Prix</th></tr></thead>
      <tbody>
        {#each liste as a (a.id)}
          <tr>
            <td><span class="nom">{nomAffiche(a)}</span>{#if a.nom_fr && a.nom_fr !== a.nom}<span class="c-legende"> {a.nom}</span>{/if}{#if a.propre} <span class="c-etiq">Propre à un vaisseau</span>{/if}</td>
            <td>T{a.taille}</td>
            <td class="fixe">{MODES[a.mode]}{a.plombs ? `, ${a.plombs} plombs` : ''}{a.salve ? ` de ${a.salve}` : ''}</td>
            <td class="fixe">{GENRES_DEGATS[genrePrincipal(a) ?? ''] ?? '—'}</td>
            <td class="nombre fort">{n(dps(a))}</td>
            <td class="barre"><div class="c-barre" style="--p:{((dps(a) ?? 0) / maxi) * 100}"><i></i></div></td>
            <td class="nombre">{n(alpha(a))}</td>
            <td class="nombre">{n(tirsParSeconde(a), 1)}</td>
            <td class="nombre">{portee(a) ? `${n(portee(a))} m` : '—'}</td>
            <td class="nombre">{a.vitesse_m_s ? `${n(a.vitesse_m_s)} m/s` : '—'}</td>
            <td class="nombre">{aMunitions(a) ? `${n(a.munitions)}${autonomie(a) ? ` · ${n(autonomie(a))} s` : ''}` : '—'}</td>
            <td class="nombre"><Prix article={{ classe: a.id }} ouvert={ouvert === a.id} onclick={() => (ouvert = ouvert === a.id ? null : a.id)} /></td>
          </tr>
          {#if ouvert === a.id}<tr class="detail"><td colspan="12"><Achat ventes={ventesDe({ classe: a.id })} /></td></tr>{/if}
        {:else}
          <tr><td colspan="12" class="c-vide">Aucune arme ne correspond à ces filtres.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</Tuile>
</div>
<p class="c-legende note">Valeurs de base des fiches du jeu {ars.paquet.version_jeu}, sans surchauffe ni réserve d'énergie. « Munitions » donne aussi le temps de tir continu avant d'être à sec. Les armes propres à un vaisseau (canon de nez, tourelle d'origine) ne se montent pas ailleurs : elles sont masquées tant que tu ne coches pas la case. Une arme « salve » tire plusieurs coups par pression : sa cadence n'est pas dans les fiches de façon sûre, donc pas de dégâts par seconde. Les dégâts des armes à distorsion sont d'un autre genre que ceux des autres armes : la colonne « genre » le dit, ne les additionne pas sans y penser.</p>
</div>

<style>
  /* Le tableau prend la hauteur qui reste et défile seul ; court, il ne s'étire pas. */
  .vue { height: 100%; display: flex; flex-direction: column; }
  .tableau { flex: 0 1 auto; min-height: 0; display: flex; }
  .tableau > :global(.tuile) { flex: 1; }
  .filtres, .note { flex: none; }
  .filtres { display: flex; gap: var(--e-3); align-items: end; margin-bottom: var(--e-3); flex-wrap: wrap; }
  label { display: flex; flex-direction: column; gap: 4px; }
  label.case { flex-direction: row; align-items: center; gap: 8px; min-height: 36px; }
  label.large { flex: 1; min-width: 220px; max-width: 420px; }
  .defile { min-height: 0; overflow: auto; }
  table { width: 100%; }
  thead th { position: sticky; top: 0; background: var(--c-fond-haut); z-index: 1; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fort, .nom { color: var(--c-texte-fort); font-weight: 600; }
  td .c-legende { margin-left: 8px; }
  .barre { width: 120px; }
  tr.detail > td { background: var(--c-voile); }
  .note { margin: var(--e-3) 0 0; max-width: 1500px; }
</style>
