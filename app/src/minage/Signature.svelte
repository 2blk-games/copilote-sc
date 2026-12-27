<script lang="ts">
  // « Radar » : tu tapes le nombre affiché par le radar, l'app dit quel minerai c'est et combien de roches.
  // À droite, l'aide-mémoire : ce que le radar affiche pour chaque minerai, avec ceux que tu vises en tête.
  // `compact` : la version du tableau de bord, sans l'aide-mémoire complet.
  import { onMount } from 'svelte';
  import { Pastille, Tuile, formatJour, formatNombre, type Ton } from '@copilote/ui';
  import { lireNombre, lireSignature, valeursAttendues, type FamilleSignature, type NiveauPiste, type PisteSignature } from '@copilote/minage';
  import { chargerSignatures, detailFamille, gisementsIci, lesFamilles, nomFamille, paquetSignatures, radar, viser } from '../lib/signatures.svelte';

  let { compact = false }: { compact?: boolean } = $props();
  let erreur = $state('');
  let champ = $state<HTMLInputElement | null>(null);
  onMount(() => {
    chargerSignatures().catch((e) => (erreur = String(e)));
    if (!compact) { champ?.focus(); champ?.select(); }
  });

  const paquet = $derived(paquetSignatures());
  const ici = $derived(gisementsIci());
  const valeur = $derived(lireNombre(radar.saisie));
  const lecture = $derived(paquet && valeur ? lireSignature(paquet, valeur, { zones: ici?.zones }) : null);
  const premiere = $derived(lecture?.pistes[0] ?? null);
  const suivantes = $derived(lecture?.pistes.slice(1, 4) ?? []);
  const liste = $derived(lesFamilles());
  const partIci = (f: FamilleSignature) => ici
    ? Math.max(...ici.zones.map((z) => (z.modes[f.mode]?.parts ?? []).filter((x) => f.materiaux.includes(x.materiau)).reduce((s, x) => s + x.part_pct, 0)))
    : null;
  const vises = $derived(liste.filter((f) => radar.vises.includes(f.id)));
  // Les minerais visés d'abord, puis par valeur : c'est l'ordre dans lequel on cherche un nombre.
  const lignes = $derived([...vises, ...liste.filter((f) => !radar.vises.includes(f.id)).sort((a, b) => Number(a.mode !== 'vaisseau') - Number(b.mode !== 'vaisseau'))].map((f) => ({ f, vise: radar.vises.includes(f.id), part: partIci(f) })));
  const colonnes = [1, 2, 3, 4, 5, 6];

  const TONS: Record<NiveauPiste, Ton> = { sure: 'ok', probable: 'ok', possible: 'attention', rare: 'neutre' };
  const MOTS: Record<NiveauPiste, string> = { sure: 'Sûr', probable: 'Le plus probable', possible: 'Possible', rare: 'Peu probable' };
  const roches = (n: number) => `${n} roche${n > 1 ? 's' : ''}`;
  const pourcent = (x: number) => (x > 0 && x < 1 ? "moins d'1 %" : `${Math.round(x)} %`);

  function explication(p: PisteSignature): string {
    const f = p.famille, l: string[] = [];
    if (p.ecart) l.push(`Le nombre juste serait ${formatNombre(p.roches * f.signature)} : relis le radar.`);
    if (p.taille === 'entame') l.push('Un groupe entier en compte plus : il a sans doute déjà été entamé.');
    if (p.taille === 'trop') l.push(`Le jeu ne fait pas de groupe de plus de ${f.roches_max} : ce seraient deux groupes côte à côte.`);
    if (p.part_pct === 0) l.push(`Les fichiers du jeu n'en placent pas sur ${ici!.nom} : tu es peut-être plus loin que l'app ne le croit.`);
    else if (p.part_pct != null && f.mode === 'vaisseau') l.push(`${pourcent(p.part_pct)} des gisements de vaisseau sur ${ici!.nom}.`);
    return l.join(' ');
  }
  const AUTRES = { epave: 'une épave entière', debris: "des morceaux d'épave", plante: 'des plantes à cueillir' } as const;
</script>

{#snippet lecteur()}
  <form class="lecteur" onsubmit={(e) => { e.preventDefault(); champ?.select(); }}>
    <label for="signature-{compact}">Nombre lu sur le radar</label>
    <input id="signature-{compact}" bind:this={champ} type="text" inputmode="numeric" autocomplete="off" maxlength="11" placeholder="Ex. : {formatNombre((liste.find((f) => f.id === 'gold')?.signature ?? 0) * 2)}"
      bind:value={radar.saisie} onfocus={() => champ?.select()} onkeydown={(e) => { if (e.key === 'Escape' && radar.saisie) { e.stopPropagation(); radar.saisie = ''; } }}
      aria-invalid={radar.saisie.trim() !== '' && !valeur} />
  </form>

  <div class="reponse" role="status">
    {#if erreur}
      <p class="c-ton-attention">Les signatures n'ont pas pu être lues : {erreur}</p>
    {:else if !lecture}
      <p class="c-vide">{radar.saisie.trim() ? 'Tape seulement des chiffres.' : "Vise l'écho avec le radar du vaisseau et recopie son nombre : le minerai et le nombre de roches s'affichent ici."}</p>
    {:else if premiere}
      {#if !lecture.juste}<p class="c-ton-attention">Aucun minerai ne tombe juste sur {formatNombre(lecture.valeur)}. Les plus proches :</p>{/if}
      <div class={['piste', 'premiere', { visee: radar.vises.includes(premiere.famille.id) }]}>
        <div class="titre"><b class="nom">{nomFamille(premiere.famille)}</b><Pastille ton={TONS[premiere.niveau]}>{MOTS[premiere.niveau]}</Pastille></div>
        <span class="combien">{roches(premiere.roches)}</span>
        {#if detailFamille(premiere.famille)}<p>Le nombre est le même pour toutes : {detailFamille(premiere.famille)}.</p>{/if}
        {#if explication(premiere)}<p class="c-legende">{explication(premiere)}</p>{/if}
      </div>
      {#each suivantes as p (p.famille.id)}
        <div class="piste">
          <div class="titre"><b>{nomFamille(p.famille)}</b><span>{roches(p.roches)}</span><Pastille ton={TONS[p.niveau]}>{MOTS[p.niveau]}</Pastille></div>
          {#if explication(p)}<p class="c-legende">{explication(p)}</p>{/if}
        </div>
      {/each}
      {#if lecture.juste && lecture.autres.length}<p class="c-legende">Même nombre pour {lecture.autres.map((a) => AUTRES[a.genre]).join(' ou ')}.</p>{/if}
    {:else if lecture.autres.length}
      <div class="piste premiere"><div class="titre"><b class="nom">Pas du minerai</b></div><p>Ce nombre est celui {lecture.autres.map((a) => `d${AUTRES[a.genre].startsWith('une') ? "'" : 'e '}${AUTRES[a.genre].replace(/^des /, '')}`).join(' ou ')}.</p></div>
    {:else}
      <p class="c-vide">Aucun minerai connu ne donne {formatNombre(lecture.valeur)}. Plusieurs échos différents se mélangent peut-être : approche-toi pour les séparer.</p>
    {/if}
  </div>
{/snippet}

{#if compact}
  <Tuile etiquette="Radar" icone="capteurs">
    {@render lecteur()}
    {#if vises.length}
      <ul class="vises" aria-label="Minerais visés">
        {#each vises as f (f.id)}<li><span>{nomFamille(f)}</span><b>{valeursAttendues(f).slice(0, 4).map((v) => formatNombre(v.valeur)).join(' · ')}</b></li>{/each}
      </ul>
    {/if}
  </Tuile>
{:else}
  <div class="deux">
    <div class="gauche">
      <Tuile etiquette="L'écho" icone="capteurs">{@render lecteur()}</Tuile>
      {#if paquet}
        <p class="c-legende source">Valeurs lues le {formatJour(paquet.lu_le)} dans les fichiers du jeu {paquet.version_jeu}. Un groupe affiche la somme de ses roches : c'est ce que relèvent les joueurs, à confirmer sur ton radar.</p>
      {/if}
    </div>
    <section class="aide c-plaque" aria-label="Aide-mémoire">
      <header>
        <h2>Ce que le radar affiche</h2>
        <p class="c-legende">Coche ce que tu cherches : la ligne passe en tête et reste retenue. {#if ici}Part des gisements sur {ici.nom}.{:else}En jeu, l'app ajoute la part de chaque minerai là où tu es.{/if}</p>
      </header>
      <div class="defile c-defile-bas">
        <table class="c-tableau">
          <thead><tr><th scope="col">Minerai</th>{#each colonnes as n (n)}<th scope="col" class="nombre">{n === 1 ? 'Seule' : `${n} roches`}</th>{/each}{#if ici}<th scope="col" class="nombre">Ici</th>{/if}</tr></thead>
          <tbody>
            {#each lignes as { f, vise, part } (f.id)}
              <tr class={{ vise, absent: part === 0 }}>
                <th scope="row" class="fixe"><label><input type="checkbox" checked={vise} onchange={() => viser(f.id)} />{nomFamille(f)}</label></th>
                {#each colonnes as n (n)}
                  <td class={['nombre', { lu: valeur === f.signature * n && n <= f.roches_max, hors: n > f.roches_max, entame: !f.tailles[n] }]} title={n <= f.roches_max && !f.tailles[n] ? 'Groupe déjà entamé' : undefined}>
                    {#if n <= f.roches_max}<button type="button" class="valeur" onclick={() => (radar.saisie = String(f.signature * n))}>{formatNombre(f.signature * n)}</button>{/if}
                  </td>
                {/each}
                {#if ici}<td class="nombre">{!part ? '–' : f.mode === 'vaisseau' ? pourcent(part) : 'présentes'}</td>{/if}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="c-legende pied">En clair, les tailles de groupe que le jeu fait apparaître ; en gris, un groupe déjà entamé.</p>
    </section>
  </div>
{/if}

<style>
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(340px, 440px) minmax(0, 1fr); gap: var(--e-5); }
  .gauche { display: flex; flex-direction: column; gap: var(--e-3); min-height: 0; overflow: auto; }
  .source { margin: 0; line-height: 1.45; }
  .lecteur { display: flex; flex-direction: column; gap: 6px; }
  .lecteur label { color: var(--c-texte-doux); font-size: var(--t-petit); }
  .lecteur input { width: 100%; min-height: 64px; font-size: 2.25rem; font-weight: 600; font-stretch: var(--etroit); font-variant-numeric: tabular-nums; }
  .lecteur input::placeholder { font-weight: 400; }
  .lecteur input[aria-invalid='true'] { box-shadow: inset 0 0 0 1.5px var(--c-attention); }
  .reponse { display: flex; flex-direction: column; gap: var(--e-3); min-height: 120px; }
  .reponse p { margin: 0; line-height: 1.45; }
  .piste { display: flex; flex-direction: column; gap: 6px; padding: 10px 14px; border-radius: var(--r-moyen); background: var(--c-voile); }
  .piste.premiere { padding: 14px 16px 16px; }
  .piste.visee { box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  .titre { display: flex; align-items: center; gap: var(--e-3); }
  .titre :global(.pastille) { margin-left: auto; }
  .titre b { color: var(--c-texte-fort); font-weight: 600; }
  .titre .nom { font-size: var(--t-ecran); font-stretch: var(--etroit); line-height: 1.1; }
  .combien { font-size: var(--t-fort); color: var(--c-accent-texte); font-variant-numeric: tabular-nums; }

  .aide { display: flex; flex-direction: column; min-height: 0; padding: var(--e-4) var(--e-5) var(--e-3); gap: var(--e-3); }
  .aide header { flex: none; display: flex; align-items: baseline; gap: var(--e-2) var(--e-4); flex-wrap: wrap; }
  .aide h2, .aide p { margin: 0; }
  .defile { flex: 1; min-height: 0; overflow: auto; }
  thead th { position: sticky; top: 0; z-index: 1; background: var(--c-opaque); }
  tbody th { font-weight: 500; color: var(--c-texte-fort); }
  tbody th label { display: flex; align-items: center; gap: var(--e-3); cursor: pointer; }
  .c-tableau th, .c-tableau td { padding: 5px 10px; }
  .c-tableau thead th { padding: 9px 10px; }
  .valeur { min-height: 28px; padding: 0 6px; background: none; box-shadow: none; font-weight: 500; font-size: var(--t-petit); font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .valeur:hover { background: var(--c-voile-fort); }
  .entame .valeur { color: var(--c-texte-discret); }
  .vise > * { background: var(--c-accent-fond); }
  .absent th, .absent .valeur { color: var(--c-texte-discret); }
  tr .lu .valeur { background: var(--c-accent); color: var(--c-sur-accent); font-weight: 650; }
  .vises { list-style: none; margin: 0; padding: var(--e-2) 0 0; border-top: 1px solid var(--c-trait); display: flex; flex-direction: column; gap: 4px; font-size: var(--t-petit); }
  .vises li { display: flex; justify-content: space-between; gap: var(--e-3); }
  .vises b { font-weight: 500; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  @media (max-width: 1150px) { .deux { grid-template-columns: 1fr; overflow: auto; } .aide { min-height: 420px; } }
</style>
