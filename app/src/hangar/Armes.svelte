<script lang="ts">
  // Comparateur d'armes de vaisseau : toutes les armes du patch, filtrées par taille et par genre,
  // triées par la colonne qui t'intéresse.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { GENRES_DEGATS, aMunitions, alpha, autonomie, dps, genrePrincipal, nomAffiche, portee, tirsParSeconde, type Arme, type Arsenal } from '@copilote/equipement';

  let { ars }: { ars: Arsenal } = $props();

  let taille = $state('');
  let genre = $state('');
  let texte = $state('');
  let propres = $state(false);
  let tri = $state<'dps' | 'alpha' | 'portee' | 'vitesse' | 'cadence'>('dps');

  const TRIS = { dps: 'Dégâts par seconde', alpha: 'Dégâts par tir', portee: 'Portée', vitesse: 'Vitesse du projectile', cadence: 'Cadence' };
  const valeur = (a: Arme) =>
    (tri === 'dps' ? dps(a) : tri === 'alpha' ? alpha(a) : tri === 'portee' ? portee(a) : tri === 'vitesse' ? a.vitesse_m_s : tirsParSeconde(a)) ?? -1;
  const tailles = $derived([...new Set(ars.paquet.armes.map((a) => a.taille ?? 0))].sort((a, b) => a - b));
  const liste = $derived.by(() => {
    const mots = texte.toLowerCase().split(/\s+/).filter(Boolean);
    return ars.paquet.armes
      .filter((a) => (propres || !a.propre) && (taille === '' || a.taille === Number(taille))
        && (genre === '' || (genre === 'munitions' ? aMunitions(a) : genre === 'sans' ? !aMunitions(a) : genrePrincipal(a) === genre))
        && mots.every((m) => `${a.nom} ${a.nom_fr ?? ''} ${a.fabricant ?? ''}`.toLowerCase().includes(m)))
      .sort((x, y) => valeur(y) - valeur(x));
  });
  const maxi = $derived(Math.max(1, ...liste.map((a) => dps(a) ?? 0)));
  const n = (x: number | null | undefined, chiffres = 0) =>
    x === null || x === undefined ? '—' : chiffres ? x.toLocaleString('fr-FR', { maximumFractionDigits: chiffres }) : formatNombre(Math.round(x));
  const MODES = { coup: 'Coup par coup', rafale: 'Rafale', charge: 'À charge', faisceau: 'Faisceau', salve: 'Salve' };
</script>

<div class="filtres">
  <label><span class="c-legende">Taille</span>
    <select bind:value={taille}><option value="">Toutes</option>{#each tailles as t (t)}<option value={String(t)}>Taille {t}</option>{/each}</select>
  </label>
  <label><span class="c-legende">Genre</span>
    <select bind:value={genre}>
      <option value="">Tous</option>
      <option value="sans">Sans munitions (énergie)</option>
      <option value="munitions">À munitions</option>
      {#each Object.entries(GENRES_DEGATS) as [id, nom] (id)}<option value={id}>Dégâts : {nom.toLowerCase()}</option>{/each}
    </select>
  </label>
  <label><span class="c-legende">Trier par</span>
    <select bind:value={tri}>{#each Object.entries(TRIS) as [id, nom] (id)}<option value={id}>{nom}</option>{/each}</select>
  </label>
  <label class="large"><span class="c-legende">Nom ou fabricant</span>
    <input type="search" bind:value={texte} placeholder="Ex. : panther, behr" />
  </label>
  <label class="case"><input type="checkbox" bind:checked={propres} /> Montrer aussi les armes propres à un vaisseau</label>
</div>

<Tuile etiquette="Armes de vaisseau" icone="armes" note={`${liste.length} arme${liste.length > 1 ? 's' : ''}`} nue>
  <div class="defile">
    <table class="c-tableau">
      <thead><tr><th>Arme</th><th>Taille</th><th>Tir</th><th>Dégâts</th><th class="nombre">Dég./s</th><th class="barre"></th><th class="nombre">Par tir</th><th class="nombre">Tirs/s</th><th class="nombre">Portée</th><th class="nombre">Vitesse</th><th class="nombre">Munitions</th></tr></thead>
      <tbody>
        {#each liste as a (a.id)}
          <tr>
            <td><span class="nom">{nomAffiche(a)}</span>{#if a.nom_fr && a.nom_fr !== a.nom}<span class="c-legende"> {a.nom}</span>{/if}{#if a.propre} <span class="c-etiq">Propre à un vaisseau</span>{/if}</td>
            <td>T{a.taille}</td>
            <td>{MODES[a.mode]}{a.plombs ? `, ${a.plombs} plombs` : ''}</td>
            <td>{GENRES_DEGATS[genrePrincipal(a) ?? ''] ?? '—'}</td>
            <td class="nombre fort">{n(dps(a))}</td>
            <td class="barre"><div class="c-barre" style="--p:{((dps(a) ?? 0) / maxi) * 100}"><i></i></div></td>
            <td class="nombre">{n(alpha(a))}</td>
            <td class="nombre">{n(tirsParSeconde(a), 1)}</td>
            <td class="nombre">{portee(a) ? `${n(portee(a))} m` : '—'}</td>
            <td class="nombre">{a.vitesse_m_s ? `${n(a.vitesse_m_s)} m/s` : '—'}</td>
            <td class="nombre">{a.munitions ? `${n(a.munitions)}${autonomie(a) ? ` · ${n(autonomie(a))} s` : ''}` : '—'}</td>
          </tr>
        {:else}
          <tr><td colspan="11" class="c-vide">Aucune arme ne correspond à ces filtres.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</Tuile>
<p class="c-legende note">Valeurs de base des fiches du jeu {ars.paquet.version_jeu}, sans surchauffe ni réserve d'énergie. « Munitions » donne aussi le temps de tir continu avant d'être à sec. Les armes propres à un vaisseau (canon de nez, tourelle d'origine) ne se montent pas ailleurs : elles sont masquées tant que tu ne coches pas la case. Une arme « salve » tire plusieurs coups par pression : sa cadence n'est pas dans les fiches de façon sûre, donc pas de dégâts par seconde.</p>

<style>
  .filtres { display: flex; gap: var(--e-3); align-items: end; margin-bottom: var(--e-3); flex-wrap: wrap; }
  label { display: flex; flex-direction: column; gap: 4px; }
  label.case { flex-direction: row; align-items: center; gap: 8px; min-height: 36px; }
  label.large { flex: 1; min-width: 220px; max-width: 420px; }
  .defile { max-height: calc(100 * var(--vh, 1vh) - 300px); overflow: auto; }
  table { width: 100%; }
  thead th { position: sticky; top: 0; background: var(--c-fond-haut); z-index: 1; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fort, .nom { color: var(--c-texte-fort); font-weight: 600; }
  td .c-legende { margin-left: 8px; }
  .barre { width: 120px; }
  .note { margin: var(--e-3) 0 0; max-width: 1100px; }
</style>
