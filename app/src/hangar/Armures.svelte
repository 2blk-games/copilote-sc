<script lang="ts">
  // Les armures par ensemble : ce que leur classe arrête, les températures qu'elles supportent, leur rangement.
  // « Il fait combien dehors ? » ne garde que celles qui tiennent.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { arret, correspond, ensembles, type Ensemble, type PaquetArmurerie } from '@copilote/equipement';
  import Prix from '../composants/Prix.svelte';
  import Achat from '../composants/Achat.svelte';
  import { aUEC, prixMini, sansPrix, ventesDe, type Article } from '../lib/ventes.svelte';

  let { paquet }: { paquet: PaquetArmurerie } = $props();

  let classe = $state('');
  let texte = $state('');
  let dehors = $state<number | null>(null);
  let completes = $state(true);
  let tri = $state<'froid' | 'chaud' | 'rangement' | 'prix' | 'nom'>('froid');
  let ouvert = $state<string | null>(null);
  let enVente = $state(false);
  /** La pièce dont on regarde les boutiques. */
  let achete = $state<string | null>(null);
  const article = (id: string): Article => ({ classe: id, habillages: 'armure' });
  /** Le moins cher de chaque pièce en vente, tous habillages confondus, et combien de pièces se vendent. */
  function coutEnsemble(e: Ensemble) {
    const prix = e.pieces.map((p) => prixMini(article(p.id))).filter((x): x is number => x !== null);
    return { total: prix.reduce((s, x) => s + x, 0), vendues: prix.length };
  }
  // Un ensemble qui ne se vend qu'en partie passe après ceux qu'on peut acheter en entier.
  const rangPrix = (e: Ensemble) => { const c = coutEnsemble(e); return (e.pieces.length - c.vendues) * 1e9 + c.total; };

  const CLASSES = { legere: 'Légère', moyenne: 'Moyenne', lourde: 'Lourde' };
  const PIECES = { casque: 'Casque', torse: 'Torse', bras: 'Bras', jambes: 'Jambes', sac: 'Sac', combinaison: 'Combinaison' };
  const TRIS = { froid: 'Tient le plus grand froid', chaud: 'Tient la plus forte chaleur', rangement: 'Rangement', prix: 'Prix, le moins cher d’abord', nom: 'Nom' };
  const tous = $derived(ensembles(paquet));
  const complet = (e: Ensemble) => (['casque', 'torse', 'bras', 'jambes'] as const).every((p) => e.pieces.some((x) => x.piece === p));
  const tientDehors = (e: Ensemble) =>
    dehors === null || (e.temperature_min_c !== null && e.temperature_max_c !== null && dehors >= e.temperature_min_c && dehors <= e.temperature_max_c);
  const liste = $derived(
    tous
      .filter((e) => (!completes || complet(e)) && (classe === '' || e.classe === classe) && tientDehors(e) && (!enVente || coutEnsemble(e).vendues === e.pieces.length)
        && correspond(`${e.nom} ${e.pieces.map((p) => p.nom).join(' ')}`, texte))
      .sort((a, b) =>
        tri === 'froid' ? (a.temperature_min_c ?? 999) - (b.temperature_min_c ?? 999)
        : tri === 'chaud' ? (b.temperature_max_c ?? -999) - (a.temperature_max_c ?? -999)
        : tri === 'prix' ? rangPrix(a) - rangPrix(b)
        : tri === 'rangement' ? b.rangement_uscu - a.rangement_uscu
        : a.nom.localeCompare(b.nom, 'fr')));
  const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)} %`);
  const temp = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${x > 0 ? '+' : ''}${formatNombre(Math.round(x))} °C`);
  // Le jeu compte le rangement en millionièmes de SCU ; à l'écran, en milliers (« K µSCU » dans le jeu).
  const rangement = (u: number | undefined) => (u ? `${(u / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} K µSCU` : '—');
  const protections = $derived(
    (['legere', 'moyenne', 'lourde'] as const).map((c) => {
      const p = paquet.protections[{ legere: 'lightarmor', moyenne: 'mediumarmor', lourde: 'heavyarmor' }[c]];
      return { c, physique: arret(p, 'physique'), energie: arret(p, 'energie'), etourdissement: arret(p, 'etourdissement') };
    }));
</script>

<div class="vue">
<div class="classes">
  {#each protections as p (p.c)}
    <Tuile etiquette={`Armure ${CLASSES[p.c].toLowerCase()}`} icone="coque">
      <div class="c-n1">{pct(p.physique)}<span class="c-unite"> de dégâts en moins</span></div>
      <div class="c-legende">Balles et lasers : {pct(p.physique)} et {pct(p.energie)}. Étourdissement : {pct(p.etourdissement)}.</div>
    </Tuile>
  {/each}
</div>

<div class="filtres">
  <label><span class="c-legende">Il fait combien dehors ? (°C)</span>
    <input type="number" bind:value={dehors} placeholder="Ex. : -85" step="5" />
  </label>
  <label><span class="c-legende">Classe</span>
    <select bind:value={classe}><option value="">Toutes</option>{#each Object.entries(CLASSES) as [id, nom] (id)}<option value={id}>{nom}</option>{/each}</select>
  </label>
  <label><span class="c-legende">Trier par</span>
    <select bind:value={tri}>{#each Object.entries(TRIS) as [id, nom] (id)}<option value={id}>{nom}</option>{/each}</select>
  </label>
  <label class="large"><span class="c-legende">Nom</span>
    <input type="search" bind:value={texte} placeholder="Ex. : novikov, pembroke, adp" />
  </label>
  <label class="case" title="Casque, torse, bras et jambes"><input type="checkbox" bind:checked={completes} /> Ensembles complets</label>
  <label class="case"><input type="checkbox" bind:checked={enVente} /> Toutes les pièces en vente</label>
</div>

<div class="tableau">
<Tuile etiquette="Armures" icone="coque" note={`${liste.length} ensemble${liste.length > 1 ? 's' : ''}${dehors !== null ? ` qui tiennent ${temp(dehors)}` : ''}`} nue>
  <div class="defile c-defile-bas">
    <table class="c-tableau">
      <thead><tr><th>Ensemble</th><th>Classe</th><th>Pièces</th><th class="nombre">Froid supporté</th><th class="nombre">Chaleur supportée</th><th class="nombre">Dégâts en moins</th><th class="nombre">Rangement</th><th class="nombre">Prix dès</th><th></th></tr></thead>
      <tbody>
        {#each liste as e (e.id)}
          {const cout = $derived(coutEnsemble(e))}
          <tr>
            <td><span class="nom">{e.nom}</span></td>
            <td>{e.classe ? CLASSES[e.classe] : '—'}</td>
            <td>{e.pieces.map((p) => PIECES[p.piece]).join(', ')}</td>
            <td class="nombre fort">{temp(e.temperature_min_c)}</td>
            <td class="nombre fort">{temp(e.temperature_max_c)}{#if !e.plage_unie}<span class="c-legende"> selon la pièce</span>{/if}</td>
            <td class="nombre">{pct(arret(e.protection ? paquet.protections[e.protection] : undefined))}</td>
            <td class="nombre">{rangement(e.rangement_uscu)}</td>
            <td class="nombre">{#if cout.vendues}<span class="fort">{aUEC(cout.total)}</span>{#if cout.vendues < e.pieces.length}<span class="c-legende sous">{cout.vendues} pièce{cout.vendues > 1 ? 's' : ''} sur {e.pieces.length}</span>{/if}{:else if sansPrix()}<span class="c-absent">…</span>{:else}<span class="c-absent" title="Aucun vendeur connu de UEX" aria-label="Aucun vendeur connu">—</span>{/if}</td>
            <td class="fixe"><button class="petit" onclick={() => { ouvert = ouvert === e.id ? null : e.id; achete = null; }}>{ouvert === e.id ? 'Fermer' : 'Pièces et boutiques'}</button></td>
          </tr>
          {#if ouvert === e.id}
            {#each e.pieces as p (p.id)}
              <tr class="detail">
                <td>{p.nom_fr ?? p.nom}{#if p.nom_fr && p.nom_fr !== p.nom}<span class="c-legende"> {p.nom}</span>{/if}</td>
                <td>{p.classe ? CLASSES[p.classe] : '—'}</td>
                <td>{PIECES[p.piece]}{#if p.variantes}<span class="c-legende"> {p.variantes} habillage{p.variantes > 1 ? 's' : ''}</span>{/if}</td>
                <td class="nombre">{temp(p.temperature_min_c)}</td>
                <td class="nombre">{temp(p.temperature_max_c)}</td>
                <td class="nombre">{pct(arret(p.protection ? paquet.protections[p.protection] : undefined))}</td>
                <td class="nombre">{rangement(p.rangement_uscu)}</td>
                <td class="nombre"><Prix article={article(p.id)} ouvert={achete === p.id} onclick={() => (achete = achete === p.id ? null : p.id)} /></td>
                <td></td>
              </tr>
              {#if achete === p.id}<tr class="detail"><td colspan="9"><Achat ventes={ventesDe(article(p.id))} /></td></tr>{/if}
            {/each}
          {/if}
        {:else}
          <tr><td colspan="9" class="c-vide">Aucune armure ne correspond{dehors !== null ? ` : aucune fiche ne tient ${temp(dehors)}` : ' à ces filtres'}.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</Tuile>
</div>
<p class="c-legende note">Valeurs des fiches du jeu {paquet.meta.version_jeu}. La protection dépend seulement de la classe (légère, moyenne, lourde), pas du modèle : deux armures lourdes arrêtent la même part des dégâts. Les températures sont celles écrites dans chaque pièce ; pour un ensemble, la plage affichée est la plus étroite de ses pièces. Comment le jeu combine armure et sous-combinaison n'est pas écrit dans les fiches : fie-toi à l'affichage du casque une fois dehors. Les habillages (couleurs, éditions) d'un même modèle ont les mêmes chiffres. « Prix dès » additionne l'habillage le moins cher de chaque pièce, qui n'est pas forcément dans la même boutique ni de la même couleur : ouvre « Pièces et boutiques » pour choisir.</p>
</div>

<style>
  .vue { height: 100%; display: flex; flex-direction: column; }
  .classes { flex: none; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--e-3); margin-bottom: var(--e-4); }
  .tableau { flex: 0 1 auto; min-height: 240px; display: flex; }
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
  td .c-legende.sous { display: block; margin-left: 0; }
  tr.detail > td { background: var(--c-voile); }
  tr.detail > td:first-child { padding-left: var(--e-5); }
  .note { margin: var(--e-3) 0 0; max-width: 1500px; }
  @container (max-width: 900px) { .classes { grid-template-columns: 1fr; } }
</style>
