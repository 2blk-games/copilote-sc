<script lang="ts">
  // L'écran À pied : la silhouette en armure au centre, les constantes à gauche, ce qu'il y a autour à droite.
  // Les relevés viennent de la télémétrie (`etat.pied`). La silhouette est un modèle généré sur le PC depuis le jeu
  // (dossier local des hologrammes) : l'app ne livre aucun modèle. La tenue portée vient du Game.log (`etat.tenue`) ;
  // tant que son modèle n'est pas prêt, une armure d'exemple la remplace, et l'écran le dit.
  import { untrack } from 'svelte';
  import { Pastille, Tuile, type Ton } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { cleTenue, piecesMontrees } from '@copilote/equipement';
  import { api, type IndexHologrammes, type Personnages } from '../lib/api';
  import { alerteTenue, chargerTenue, maTenue } from '../lib/tenue.svelte';
  import TuileTenue from './TuileTenue.svelte';
  import { emprunter, RENDU_TENUE, type Ancre, type Hologramme } from '../lib/hologramme';
  import { placer } from '../lib/etiquettes';
  import { classeLit, NOMS_GRAVITES, NOMS_PARTIES, oxygeneTombe, reserveAir, resteJauge } from '@copilote/domaine';
  import { pouls, suivrePouls, tracePouls } from '../lib/pouls.svelte';

  // Noms essayés dans le dossier des hologrammes, du plus soigné au plus simple.
  const FICHIERS = ['pilote.glb', 'pilote_marine_heavy_pose.glb', 'pilote_marine_heavy.glb'];
  // Seule l'armure fait l'hologramme : pas de cheveux, d'yeux ni de mobiGlas.
  const MASQUER = /hair|brows|lashes|teeth|eyes|eyedetails|scalp|mobiglas/i;

  let toile = $state<HTMLElement | null>(null);
  let silhouette = $state<'attente' | 'ok' | 'absente' | 'sans3d'>('attente');
  let rendu: Hologramme | null = null;
  let pret = $state(false);
  let indexLu = $state(false);

  /** Le modèle affiché : celui de la tenue portée, ou une armure quelconque en attendant. */
  let charge = $state<string | null>(null);
  let versionChargee = '';
  let index = $state.raw<IndexHologrammes | null>(null);
  let qui = $state.raw<Personnages | null>(null);
  const lireIndex = async () => {
    [index, qui] = await Promise.all([api.hologrammesIndex().catch(() => null), api.personnages().catch(() => null)]);
    indexLu = true;
  };
  lireIndex();

  const cle = $derived(cleTenue(piecesMontrees(etat.tenue, qui?.visageDecouvert ?? false)));
  const modele = $derived(index?.tenues?.find((t) => t.cle === cle) ?? null);
  const aJour = $derived(!!modele?.fichier && (modele.rendu ?? 1) >= RENDU_TENUE && (!qui || modele.personnage === qui.empreinte));
  // L'app génère le modèle d'une tenue neuve en fond (ADR 0024), et refait celui d'avant les vraies textures
  // (ADR 0029), ou celui d'un autre personnage (ADR 0035) : on relit l'index jusqu'à ce qu'il soit là, puis de loin
  // en loin, au cas où le joueur réenregistre son personnage dans le jeu.
  $effect(() => {
    const minuteur = setInterval(lireIndex, aJour || modele?.echec ? 20_000 : 3000);
    return () => clearInterval(minuteur);
  });

  async function chargerSilhouette(r: Hologramme, fichiers: string[], version = '') {
    for (const f of fichiers) {
      try {
        const fait = await r.charger(`${f}#${f === fichiers[0] ? version : ''}`, () => api.hologramme(f), { masquer: MASQUER, cadrage: 'debout', couleurs: true });
        if (!fait || rendu !== r) return;
        charge = f;
        versionChargee = version;
        silhouette = 'ok';
        return;
      } catch {
        // fichier absent ou illisible : on essaie le suivant
      }
    }
    if (silhouette === 'attente') silhouette = 'absente';
  }

  $effect(() => {
    if (!toile) return;
    let pret3d: ReturnType<typeof emprunter>;
    try {
      pret3d = emprunter('pied', toile);
    } catch {
      silhouette = 'sans3d';
      return;
    }
    const r = pret3d.rendu;
    r.corps(0.4);
    rendu = r;
    const cadre = toile;
    r.surCadrage = () => {
      ancres = r.ancresZones(blessures.map((b) => b.partie));
      taille = { l: cadre.clientWidth, h: cadre.clientHeight };
    };
    pret = true;
    return () => { pret3d.rendre(); pret = false; charge = null; if (rendu === r) rendu = null; };
  });
  $effect(() => {
    const fichier = modele?.fichier;
    const version = `${modele?.rendu ?? 1}/${modele?.personnage ?? ''}`;
    const r = rendu;
    if (!pret || !r) return;
    // L'index est lu en premier : inutile de charger une armure quelconque si la vraie est prête.
    if (fichier) { if (untrack(() => charge) !== fichier || versionChargee !== version) chargerSilhouette(r, [fichier, ...(untrack(() => charge) ? [] : FICHIERS)], version); }
    else if (indexLu && !untrack(() => charge)) chargerSilhouette(r, FICHIERS);
  });
  /** Ce que montre la silhouette quand ce n'est pas la tenue portée. */
  const avis = $derived.by(() => {
    if (silhouette !== 'ok') return null;
    const vraie = !!modele?.fichier && charge === modele.fichier;
    if (vraie && etat.tenue?.length) return null;
    if (vraie) return 'En combinaison : le jeu n\'a pas encore dit ce que tu portes.';
    if (modele?.echec) return 'Armure d\'exemple : le modèle de ton personnage n\'a pas pu être généré.';
    if (modele?.en_cours) return 'Ton personnage se dessine à partir de ton jeu, quelques secondes…';
    return 'Armure d\'exemple : le modèle de ton personnage n\'est pas encore généré.';
  });

  const casque = $derived(!!etat.tenue?.some((p) => p.emplacement === 'casque'));
  async function basculerCasque() {
    if (!qui) return;
    await api.reglerPersonnage(qui.choix, !qui.visageDecouvert);
    await lireIndex();
  }

  // Les blessures du Game.log : le jeu nomme la partie et la gravité. Il n'écrit pas toujours qu'une blessure est
  // soignée : le joueur peut la retirer d'un clic.
  const blessures = $derived([...etat.blessures].sort((a, b) => b.gravite - a.gravite));
  const cleBlessures = $derived(blessures.map((b) => `${b.partie}${b.gravite}`).join());
  let ancres = $state.raw<Map<string, Ancre>>(new Map());
  let taille = $state({ l: 0, h: 0 });
  $effect(() => {
    void cleBlessures;
    if (silhouette !== 'ok' || !pret) return;
    untrack(() => rendu?.zones(new Map(blessures.map((b) => [b.partie, b.gravite]))));
  });
  const etiquettes = $derived(
    silhouette === 'ok' && taille.l
      ? placer(blessures.flatMap((b) => { const a = ancres.get(b.partie); return a && a.x >= 0 && a.y >= 0 && a.x <= taille.l && a.y <= taille.h ? [{ cle: b.partie, ...a }] : []; }), taille, { l: Math.min(148, taille.l * 0.34), h: 64 })
      : [],
  );
  /** Celles qui n'ont pas de place sur la silhouette, ou pas de silhouette du tout. */
  const enListe = $derived(blessures.filter((b) => silhouette !== 'ok' || !ancres.has(b.partie)));

  chargerTenue();
  const alerte = $derived(alerteTenue());
  const p = $derived(etat.pied);
  $effect(() => rendu?.etat(p?.sante ?? null));

  const ton = (x: number): Ton => (x < 0.25 ? 'danger' : x < 0.5 ? 'attention' : 'ok');
  const constantes = $derived(
    p
      ? ([
          ['Santé', p.sante],
          ['Oxygène', p.oxygene],
          ['Faim', p.faim],
          ['Soif', p.soif],
        ] as [string, number | null][]).filter((c): c is [string, number] => c[1] != null)
      : [],
  );
  const restes = $derived<Record<string, string | null>>({ Oxygène: resteJauge(etat.autonomie, 'oxygene'), Faim: resteJauge(etat.autonomie, 'faim'), Soif: resteJauge(etat.autonomie, 'soif') });
  const air = $derived(reserveAir(etat.autonomie));
  const IVRESSE = ['', 'Éméché', 'Ivre', 'Overdose'];
  const nombre = (x: number, decimales = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).replace('-', '−');
  // Le pouls des deux dernières minutes, en courbe : elle avance d'un cran par seconde, sans animation.
  suivrePouls();
  const courbe = $derived(tracePouls(pouls.releves, 240, 40));
  const extremes = $derived(pouls.releves.length > 5 ? [Math.round(Math.min(...pouls.releves)), Math.round(Math.max(...pouls.releves))] : null);
  const etatGeneral = $derived.by(() => {
    if (!p) return null;
    const bas = constantes.filter(([, v]) => v < 0.25).map(([n]) => n.toLowerCase());
    if (bas.length) return { ton: 'danger' as Ton, texte: `${bas.join(', ')} au plus bas` };
    if (oxygeneTombe(etat)) return { ton: 'danger' as Ton, texte: `oxygène en baisse, ${restes['Oxygène']}` };
    if (blessures[0]) return { ton: (blessures[0].gravite === 3 ? 'danger' : 'attention') as Ton, texte: blessures.length > 1 ? `${blessures.length} blessures à soigner` : 'une blessure à soigner' };
    if (alerte) return { ton: alerte.ton as Ton, texte: alerte.court };
    const moyen = constantes.filter(([, v]) => v < 0.5).map(([n]) => n.toLowerCase());
    if (moyen.length) return { ton: 'attention' as Ton, texte: `${moyen.join(', ')} à surveiller` };
    return { ton: 'ok' as Ton, texte: 'Tout va bien' };
  });
</script>

<div class="cadre">
  <div class="pied">
    <div class="colonne"><Tuile etiquette="Constantes" icone="coeur">
      {#if p}
        {#each constantes as [nom, v] (nom)}
          <div class={['releve', ton(v)]}>
            <span class="nom">{nom}{#if restes[nom]}<small class="reste" title="Estimé à la vitesse où la jauge descend">{restes[nom]}</small>{/if}</span>
            <span class="valeur">{Math.round(v * 100)}<small> %</small></span>
            <span class="barre" role="meter" aria-label={nom} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(v * 100)}><i style:width="{Math.round(v * 100)}%"></i></span>
          </div>
        {/each}
        <div class="releve pouls">
          <span class="nom">Pouls</span>
          <span class="valeur">{#if p.poulsBpm > 0}{Math.round(p.poulsBpm)}<small> bpm</small>{:else}—{/if}</span>
          <div class="graphe">
          <svg class="trace" viewBox="0 0 240 40" preserveAspectRatio="none" aria-hidden="true">
            <path class="repere" d="M0 20H240" />
            {#if courbe}
              <path class="aire" d="{courbe.ligne}V40H{240 - (pouls.releves.length - 1) * (240 / 119)}Z" />
              <path class="ligne" d={courbe.ligne} />
            {/if}
          </svg>
          {#if courbe}<i class="point" style:top="{(courbe.fin[1] / 40) * 100}%" aria-hidden="true"></i>{/if}
          </div>
          <span class="legende-trace">2 dernières minutes{#if extremes}<b>{extremes[0] === extremes[1] ? `stable à ${extremes[0]}` : `de ${extremes[0]} à ${extremes[1]}`}</b>{/if}</span>
        </div>
      {:else}
        <p class="doux">Santé, oxygène, faim, soif et pouls s'affichent ici dès que le jeu est relié.</p>
      {/if}
    </Tuile></div>

    <div class="scene">
      <div class="socle" aria-hidden="true"></div>
      <div bind:this={toile} class={{ toile: true, cache: silhouette !== 'ok' }} role="img" aria-label="Silhouette en armure" title="Glisse pour tourner, molette pour rapprocher, double clic pour revenir"></div>
      {#snippet fiche(b: (typeof blessures)[number])}
        <b>{NOMS_PARTIES[b.partie]}</b>
        <span>Blessure {NOMS_GRAVITES[b.gravite]}</span>
        <small>Lit de classe {classeLit(b)}</small>
        <button type="button" title="Le jeu n'annonce pas toujours la guérison : retire la blessure ici si tu es soigné." onclick={() => api.blessureSoignee(b.partie)}>Soignée</button>
      {/snippet}
      {#if etiquettes.length}
        <svg class="rappels" viewBox="0 0 {taille.l} {taille.h}" aria-hidden="true">
          {#each etiquettes as e (e.cle)}
            {const g = $derived(blessures.find((b) => b.partie === e.cle)?.gravite)}
            <line class="g{g}" x1={e.ax} y1={e.ay} x2={e.bout} y2={e.y + e.h / 2} />
            <circle class="g{g}" cx={e.ax} cy={e.ay} r="3.5" />
          {/each}
        </svg>
        {#each etiquettes as e (e.cle)}
          {const b = $derived(blessures.find((b) => b.partie === e.cle))}
          {#if b}<div class={['blessure', `g${b.gravite}`, { gauche: e.gauche }]} style:left="{e.x}px" style:top="{e.y}px" style:width="{e.l}px">{@render fiche(b)}</div>{/if}
        {/each}
      {/if}
      {#if enListe.length}
        <div class="liste">{#each enListe as b (b.partie)}<div class={['blessure', `g${b.gravite}`]}>{@render fiche(b)}</div>{/each}</div>
      {/if}
      {#if silhouette === 'absente' || silhouette === 'sans3d'}
        <svg class="mannequin" viewBox="0 0 120 300" aria-hidden="true">
          <circle cx="60" cy="30" r="19" />
          <path d="M34 62h52l12 20v74l-12 6V96l-4 0v62l-8 126H62l-2-104-2 104H46L38 158V96l-4 0v66l-12-6V82z" />
        </svg>
        <p class="note">{silhouette === 'sans3d' ? "L'affichage 3D n'est pas disponible sur ce PC." : "Pas encore de silhouette sur ce PC. Elle se génère depuis ton jeu, avec les hologrammes des vaisseaux."}</p>
      {/if}
      {#if avis}<p class="note">{avis}</p>{/if}
      <div class="etat">
        {#if etatGeneral}<Pastille ton={etatGeneral.ton}>{etatGeneral.texte}</Pastille>{/if}
        {#if casque && qui && silhouette === 'ok'}
          <button type="button" class="casque" title="Ne change que l'hologramme : ton casque reste en place dans le jeu." onclick={basculerCasque}>{qui.visageDecouvert ? 'Remettre le casque' : 'Montrer le visage'}</button>
        {/if}
      </div>
    </div>

    <div class="colonne droite"><Tuile etiquette="Autour de toi" icone="temperature">
      {#if p}
        <div class="grille">
        <div class={['releve', 'simple', 'large', p.respirable ? 'ok' : 'attention']}>
          <span class="nom">Air</span>
          <span class="valeur mot">{p.respirable ? 'Respirable' : 'Casque obligatoire'}</span>
        </div>
        {#if air}
          <div class={['releve', 'simple', 'large', air.bas && 'danger']}>
            <span class="nom">{air.nom}</span>
            <span class="valeur mot">{air.valeur}</span>
            <small class="reste">{air.detail}</small>
          </div>
        {/if}
        <div class={['releve', 'simple', (alerte?.genre === 'froid' || alerte?.genre === 'chaud') && alerte.origine === 'mesure' && alerte.ton]}>
          <span class="nom">Dehors</span>
          <span class="valeur">{nombre(p.exterieurC)}<small> °C</small></span>
        </div>
        <div class="releve simple">
          <span class="nom">Gravité</span>
          <span class="valeur">{nombre(p.graviteG, 2)}<small> G</small></span>
        </div>
        {#if p.temperatureC != null}
          <div class="releve simple">
            <span class="nom">Corps</span>
            <span class="valeur">{nombre(p.temperatureC, 1)}<small> °C</small></span>
          </div>
        {/if}
        <div class={['releve', 'simple', { danger: p.radiation >= 1 }]}>
          <span class="nom">Radiations</span>
          <span class="valeur">{p.radiation >= 1 ? nombre(p.radiation) : 'Aucune'}</span>
        </div>
        {#if p.intoxication > 0}
          <div class="releve simple danger">
            <span class="nom">État</span>
            <span class="valeur mot">{IVRESSE[p.intoxication] ?? 'Intoxiqué'}</span>
          </div>
        {/if}
        </div>
      {:else}
        <p class="doux">L'air, la température et la gravité du lieu où tu marches.</p>
      {/if}
    </Tuile>
    <TuileTenue bilan={maTenue()} {alerte} dehors={etat.contexte === 'pied' && p ? p.exterieurC : null} annoncee={etat.tenue !== null} /></div>
  </div>
</div>

<style>
  .cadre { container-type: inline-size; display: grid; min-height: 100%; overflow-x: clip; }
  .pied { display: grid; grid-template-columns: minmax(0, 372px) minmax(220px, 1fr) minmax(0, 372px); gap: var(--e-3); align-items: stretch; min-height: min(560px, calc(58 * var(--vh, 1vh))); }
  .colonne { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  .colonne :global(.tuile) { flex: 1; gap: 14px; }
  .colonne.droite :global(.tuile) { flex: none; }
  .doux { color: var(--c-texte-doux); margin: 0; }

  .reste { display: block; font-size: var(--t-mini); font-weight: 400; color: var(--c-texte-doux); }

  /* Autour de toi : l'air sur toute la largeur, puis les relevés deux par deux. */
  .grille { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 28px; }
  .grille .releve { grid-template-columns: 1fr auto; padding-bottom: 8px; }
  .grille .large { grid-column: 1 / -1; }
  .grille .simple .valeur { font-size: 1.375rem; }

  /* Un relevé : le nom, la valeur en grand, la barre dessous. */
  .releve { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 8px var(--e-3); padding-bottom: 14px; border-bottom: 1px solid rgba(140, 185, 255, 0.1); }
  .releve:last-child { border-bottom: 0; }
  .nom { color: var(--c-texte); }
  .valeur { font-stretch: var(--etroit); font-weight: 600; font-size: 2.25rem; line-height: 1; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .valeur small { font-size: 0.5em; font-weight: 500; color: var(--c-texte-doux); letter-spacing: 0; }
  .valeur.mot { font-size: 1.25rem; text-align: right; }
  .simple .valeur { font-size: 1.625rem; }
  .simple .valeur small { font-size: 0.62em; }
  .barre { grid-column: 1 / -1; position: relative; height: 5px; border-radius: 3px; background: rgba(140, 185, 255, 0.13); }
  .barre i { position: relative; display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, color-mix(in srgb, var(--c-ok) 30%, transparent), var(--c-ok)); transition: width 400ms linear; }
  .barre i::after { content: ''; position: absolute; right: -1px; top: -3px; width: 2px; height: 11px; border-radius: 1px; background: #fff; }
  .attention .barre i { background: linear-gradient(90deg, color-mix(in srgb, var(--c-attention) 30%, transparent), var(--c-attention)); }
  .danger .barre i { background: linear-gradient(90deg, color-mix(in srgb, var(--c-danger) 30%, transparent), var(--c-danger)); }
  .attention .valeur { color: var(--c-attention); }
  .danger .valeur { color: var(--c-danger); }
  .ok.simple .valeur { color: var(--c-ok); }

  /* La courbe du pouls : un trait net, une aire à peine teintée, un point sur la valeur du moment. */
  .graphe { grid-column: 1 / -1; position: relative; height: 44px; margin-right: 6px; }
  .trace { display: block; width: 100%; height: 100%; overflow: visible; }
  .trace path { vector-effect: non-scaling-stroke; }
  .trace .repere { stroke: var(--c-trait); stroke-width: 1; stroke-dasharray: 2 4; }
  .trace .aire { fill: rgba(var(--rvb-accent), 0.1); stroke: none; }
  .trace .ligne { fill: none; stroke: var(--c-info); stroke-width: 1.75; stroke-linejoin: round; stroke-linecap: round; }
  .point { position: absolute; right: 0; width: 9px; height: 9px; margin: -4.5px -4.5px 0 0; border-radius: 50%; background: var(--c-info); box-shadow: 0 0 0 3px rgba(var(--rvb-accent), 0.25); }
  .legende-trace { grid-column: 1 / -1; display: flex; justify-content: space-between; color: var(--c-texte-discret); font-size: 0.75rem; }
  .legende-trace b { font-weight: 500; color: var(--c-texte-doux); font-variant-numeric: tabular-nums; }

  /* La silhouette, debout sur son socle de projection. */
  .scene { position: relative; min-height: 380px; }
  .scene::before { content: ''; position: absolute; inset: 4% -6% 0; background: radial-gradient(closest-side, rgba(var(--rvb-accent), 0.1), transparent 72%); pointer-events: none; }
  .toile { position: absolute; inset: 0; }
  .toile.cache { opacity: 0; }
  .socle { position: absolute; left: 50%; bottom: 3%; width: min(78%, 300px); aspect-ratio: 3.4; transform: translateX(-50%); }
  .socle { border-radius: 50%; border: 1px solid rgba(var(--rvb-accent), 0.45); background: radial-gradient(closest-side, rgba(var(--rvb-accent), 0.16), transparent 78%); }
  .toile { cursor: grab; }
  .toile:active { cursor: grabbing; }

  /* Une blessure : reliée à la partie touchée, de l'ambre au rouge. */
  .rappels { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .g1 { --ton: var(--c-attention); }
  .g2 { --ton: #ff9150; }
  .g3 { --ton: var(--c-danger); }
  .rappels line { stroke: var(--ton); stroke-width: 1; opacity: 0.8; }
  .rappels circle { fill: var(--ton); }
  .blessure { position: absolute; display: grid; grid-template-columns: 1fr auto; align-content: center; gap: 1px 8px; min-height: 64px; padding: 5px 10px; border-left: 2px solid var(--ton); background: rgba(6, 10, 21, 0.8); }
  .blessure.gauche { border-left: 0; border-right: 2px solid var(--ton); }
  .blessure b { grid-column: 1 / -1; font-weight: 600; line-height: 1.15; color: var(--c-texte-fort); }
  .blessure span { grid-column: 1 / -1; font-size: var(--t-mini); color: var(--ton); white-space: nowrap; }
  .blessure small { font-size: 0.75rem; color: var(--c-texte-doux); white-space: nowrap; }
  .blessure button { min-width: 0; min-height: 0; width: auto; height: auto; padding: 0; border: 0; background: none; font: inherit; font-size: 0.75rem; color: var(--c-accent); cursor: pointer; }
  .blessure button:hover { text-decoration: underline; }
  .liste { position: absolute; left: 0; right: 0; bottom: 34px; display: flex; flex-wrap: wrap; justify-content: center; gap: var(--e-2); }
  .liste .blessure { position: static; min-width: 148px; }
  .mannequin { position: absolute; left: 50%; top: 15%; height: 72%; transform: translateX(-50%); fill: none; stroke: var(--c-texte-discret); stroke-width: 1.2; stroke-linejoin: round; opacity: 0.7; }
  .note { position: absolute; left: 6%; right: 6%; top: 0; margin: 0; text-align: center; text-wrap: balance; color: var(--c-texte-doux); font-size: var(--t-petit); }
  .etat { position: absolute; left: 0; right: 0; bottom: -4px; display: flex; justify-content: center; align-items: center; gap: var(--e-2); flex-wrap: wrap; }
  .etat :global(> *) { background-color: rgba(6, 10, 21, 0.85); }
  .casque { min-height: 0; height: auto; padding: 3px 10px; font-size: var(--t-petit); }

  /* À l'étroit : la silhouette passe au-dessus, les deux colonnes dessous. */
  @container (max-width: 640px) {
    .pied { grid-template-columns: 1fr 1fr; min-height: 0; }
    .scene { grid-column: 1 / -1; min-height: 300px; }
  }
  /* Panneau détaché étroit : une seule colonne, les constantes d'abord, la silhouette en dernier. */
  @container (max-width: 520px) {
    .pied { grid-template-columns: 1fr; }
    .scene { order: 1; }
  }
</style>
