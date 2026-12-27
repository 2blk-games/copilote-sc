<script lang="ts">
  // Comparateur des armes à pied : dégâts, cadence, chargeur, et ce qu'il reste des dégâts à la distance où tu te bats.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { GENRES_DEGATS, correspond, degatsADistance, degatsChargeur, dpsArme, genreDominant, meilleurMode, porteeMax, tirsParChargeur,
    type ArmePied, type ModeTir, type PaquetArmurerie } from '@copilote/equipement';
  import Prix from '../composants/Prix.svelte';
  import Achat from '../composants/Achat.svelte';
  import { prixMini, ventesDe, type Article } from '../lib/ventes.svelte';

  let { paquet }: { paquet: PaquetArmurerie } = $props();

  let genre = $state('');
  let famille = $state('');
  let texte = $state('');
  let distance = $state(0);
  let enVente = $state(false);
  let ouvert = $state<string | null>(null);
  /** Le modèle et ses habillages : mêmes chiffres, mais chacun a son prix. */
  const article = (a: ArmePied): Article => ({ classe: a.id, habillages: 'arme' });
  let tri = $state<'dps' | 'tir' | 'chargeur' | 'portee' | 'vitesse' | 'prix'>('dps');

  const TRIS = { dps: 'Dégâts par seconde', tir: 'Dégâts par tir', chargeur: 'Dégâts par chargeur', portee: 'Portée', vitesse: 'Vitesse du projectile', prix: 'Prix, le moins cher d’abord' };
  const MODES = { coup: 'Coup par coup', rafale: 'Rafale', charge: 'À charge', faisceau: 'Faisceau', salve: 'Salve' };
  const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  const armes = $derived(Object.values(paquet.armes));
  const genres = $derived([...new Set(armes.map((a) => a.genre))].sort((a, b) => a.localeCompare(b, 'fr')));
  // Une ligne par arme, sur son mode le plus fort ; les dégâts sont ceux à la distance choisie.
  const ligne = (a: ArmePied) => {
    const m: ModeTir = meilleurMode(a);
    const parTir = degatsADistance(a, m, distance);
    return { a, m, parTir, dps: dpsArme(a, m, parTir), chargeur: degatsChargeur(a, m), portee: m.mode === 'faisceau' ? m.portee_nulle_m ?? null : porteeMax(a) };
  };
  type Ligne = ReturnType<typeof ligne>;
  const valeur = (l: Ligne) =>
    (tri === 'prix' ? -(prixMini(article(l.a)) ?? Infinity) : tri === 'dps' ? l.dps : tri === 'tir' ? l.parTir : tri === 'chargeur' ? l.chargeur : tri === 'portee' ? l.portee : l.a.vitesse_m_s) ?? -1;
  const liste = $derived(
    armes
      .filter((a) => (genre === '' || a.genre === genre) && (famille === '' || a.famille === famille) && (!enVente || prixMini(article(a)) !== null)
        && correspond(`${a.nom} ${a.nom_fr ?? ''} ${a.fabricant} ${a.genre}`, texte))
      .map(ligne)
      .sort((x, y) => valeur(y) - valeur(x) || 0)); // deux armes sans prix : Infinity − Infinity n'est pas un nombre
  const maxi = $derived(Math.max(1, ...liste.map((l) => l.dps ?? 0)));
  const n = (x: number | null | undefined, chiffres = 0) =>
    x === null || x === undefined ? '—' : chiffres ? x.toLocaleString('fr-FR', { maximumFractionDigits: chiffres }) : formatNombre(Math.round(x));
  const autres = (a: ArmePied, m: ModeTir) => a.modes.filter((x) => x !== m).map((x) => MODES[x.mode].toLowerCase());
</script>

<div class="vue">
<div class="filtres">
  <label><span class="c-legende">Genre</span>
    <select bind:value={genre}><option value="">Tous</option>{#each genres as g (g)}<option value={g}>{maj(g)}</option>{/each}</select>
  </label>
  <label><span class="c-legende">Munition</span>
    <select bind:value={famille}><option value="">Toutes</option><option value="balistique">Balistique</option><option value="energie">Énergie</option></select>
  </label>
  <label><span class="c-legende">Trier par</span>
    <select bind:value={tri}>{#each Object.entries(TRIS) as [id, nom] (id)}<option value={id}>{nom}</option>{/each}</select>
  </label>
  <label class="distance"><span class="c-legende">Distance de la cible : {distance === 0 ? 'à bout portant' : `${distance} m`}</span>
    <input type="range" min="0" max="300" step="5" bind:value={distance} />
  </label>
  <label class="large"><span class="c-legende">Nom ou fabricant</span>
    <input type="search" bind:value={texte} placeholder="Ex. : p4, gemini, sniper" />
  </label>
  <label class="case"><input type="checkbox" bind:checked={enVente} /> En vente seulement</label>
</div>

<div class="tableau">
<Tuile etiquette="Armes à pied" icone="armes" note={`${liste.length} arme${liste.length > 1 ? 's' : ''}${distance ? `, dégâts à ${distance} m` : ''}`} nue>
  <div class="defile c-defile-bas">
    <table class="c-tableau">
      <thead><tr><th>Arme</th><th>Genre</th><th>Tir</th><th>Dégâts</th><th class="nombre">Dég./s</th><th class="barre"></th><th class="nombre">Par tir</th><th class="nombre">Cadence</th><th class="nombre">Chargeur</th><th class="nombre">Dég./chargeur</th><th class="nombre">Portée</th><th class="nombre">Vitesse</th><th class="nombre">Prix dès</th></tr></thead>
      <tbody>
        {#each liste as l (l.a.id)}
          {const g = $derived(genreDominant(l.m.mode === 'faisceau' ? l.m.degats_s : l.m.degats_tir))}
          <tr>
            <td><span class="nom">{l.a.nom}</span>{#if l.a.variantes}<span class="c-legende sous">{l.a.variantes} habillage{l.a.variantes > 1 ? 's' : ''}</span>{/if}</td>
            <td>{maj(l.a.genre)}</td>
            <td>{MODES[l.m.mode]}{l.m.plombs ? `, ${l.m.plombs} plombs` : ''}{l.m.salve ? ` de ${l.m.salve}` : ''}{#if autres(l.a, l.m).length}<span class="c-legende"> aussi {autres(l.a, l.m).join(', ')}</span>{/if}</td>
            <td>{GENRES_DEGATS[g ?? ''] ?? '—'}</td>
            <td class="nombre fort">{n(l.dps)}</td>
            <td class="barre"><div class="c-barre" style="--p:{((l.dps ?? 0) / maxi) * 100}"><i></i></div></td>
            <td class="nombre">{n(l.parTir, 1)}{#if l.m.degats_tir_charge}<span class="c-legende"> chargé {n(Object.values(l.m.degats_tir_charge).reduce((s, v) => s + (v ?? 0), 0), 1)}</span>{/if}</td>
            <td class="nombre">{l.m.cadence_tr_min ? `${n(l.m.cadence_tr_min)} tr/min` : '—'}</td>
            <td class="nombre">{tirsParChargeur(l.a, l.m) ?? (l.a.chargeur ? `${l.a.chargeur}` : '—')}</td>
            <td class="nombre">{n(l.chargeur)}</td>
            <td class="nombre">{l.portee ? `${n(l.portee)} m` : '—'}</td>
            <td class="nombre">{l.a.vitesse_m_s && l.m.mode !== 'faisceau' ? `${n(l.a.vitesse_m_s)} m/s` : '—'}</td>
            <td class="nombre"><Prix article={article(l.a)} ouvert={ouvert === l.a.id} onclick={() => (ouvert = ouvert === l.a.id ? null : l.a.id)} /></td>
          </tr>
          {#if ouvert === l.a.id}<tr class="detail"><td colspan="13"><Achat ventes={ventesDe(article(l.a))} /></td></tr>{/if}
        {:else}
          <tr><td colspan="13" class="c-vide">Aucune arme ne correspond à ces filtres.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</Tuile>
</div>
<p class="c-legende note">Valeurs de base des fiches du jeu {paquet.meta.version_jeu}, sans accessoire. Une ligne par arme, sur son tir le plus fort ; les habillages (couleurs, éditions) ont les mêmes chiffres. Les dégâts sont ceux que la cible reçoit sans armure : une armure en retire une part, voir l'onglet « Armures ». « Dég./s » est un tir continu sans rechargement ; pour un tir à charge ou une arme à un seul coup par chargeur, il n'y a pas de chiffre qui ait un sens. Déplace « Distance de la cible » pour voir ce qu'il reste des dégâts de loin. « Portée » est la distance où le projectile disparaît. Quand une arme mêle plusieurs genres de dégâts (énergie et distorsion), « Par tir » les additionne et « Dégâts » nomme le plus fort.</p>
</div>

<style>
  .vue { height: 100%; display: flex; flex-direction: column; }
  .tableau { flex: 0 1 auto; min-height: 0; display: flex; }
  .tableau > :global(.tuile) { flex: 1; }
  .filtres, .note { flex: none; }
  .filtres { display: flex; gap: var(--e-3); align-items: end; margin-bottom: var(--e-3); flex-wrap: wrap; }
  label { display: flex; flex-direction: column; gap: 4px; }
  label.case { flex-direction: row; align-items: center; gap: 8px; min-height: 36px; }
  label.large { flex: 1; min-width: 220px; max-width: 420px; }
  label.distance { min-width: 260px; }
  /* Le curseur occupe la hauteur d'un champ : son libellé s'aligne sur ceux des listes voisines. */
  label.distance input { height: var(--cible); }
  .defile { min-height: 0; overflow: auto; }
  table { width: 100%; }
  thead th { position: sticky; top: 0; background: var(--c-fond-haut); z-index: 1; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fort, .nom { color: var(--c-texte-fort); font-weight: 600; }
  td .c-legende { margin-left: 8px; }
  td .c-legende.sous { display: block; margin-left: 0; }
  .barre { width: 120px; }
  tr.detail > td { background: var(--c-voile); }
  .note { margin: var(--e-3) 0 0; max-width: 1500px; }
</style>
