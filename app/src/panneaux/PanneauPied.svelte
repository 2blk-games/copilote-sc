<script lang="ts">
  // L'écran À pied : la silhouette en armure au centre, les constantes à gauche, ce qu'il y a autour à droite.
  // Tout vient de la télémétrie (`etat.pied`). La silhouette est un modèle généré sur le PC depuis le jeu
  // (dossier local des hologrammes) : l'app ne livre aucun modèle. Le jeu ne dit pas quelle armure est portée.
  import { Pastille, Tuile, type Ton } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { api } from '../lib/api';
  import { Hologramme } from '../lib/hologramme';
  import { pouls, suivrePouls, tracePouls } from '../lib/pouls.svelte';

  // Noms essayés dans le dossier des hologrammes, du plus soigné au plus simple.
  const FICHIERS = ['pilote.glb', 'pilote_marine_heavy_pose.glb', 'pilote_marine_heavy.glb'];
  // Seule l'armure fait l'hologramme : pas de cheveux, d'yeux ni de mobiGlas.
  const MASQUER = /hair|brows|lashes|teeth|eyes|eyedetails|scalp|mobiglas/i;

  let toile = $state<HTMLCanvasElement | null>(null);
  let silhouette = $state<'attente' | 'ok' | 'absente' | 'sans3d'>('attente');
  let rendu: Hologramme | null = null;

  async function chargerSilhouette(r: Hologramme) {
    for (const f of FICHIERS) {
      try {
        const octets = await api.hologramme(f);
        if (rendu !== r) return;
        await r.charger(octets, { masquer: MASQUER, cadrage: 'debout' });
        silhouette = 'ok';
        return;
      } catch {
        // fichier absent ou illisible : on essaie le suivant
      }
    }
    silhouette = 'absente';
  }

  $effect(() => {
    if (!toile) return;
    let r: Hologramme;
    try {
      r = new Hologramme(toile);
    } catch {
      silhouette = 'sans3d';
      return;
    }
    r.corps(0.4);
    rendu = r;
    chargerSilhouette(r);
    return () => { r.detruire(); if (rendu === r) rendu = null; };
  });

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
  const IVRESSE = ['', 'Éméché', 'Ivre', 'Overdose'];
  const nombre = (x: number, decimales = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
  // Le pouls des deux dernières minutes, en courbe : elle avance d'un cran par seconde, sans animation.
  suivrePouls();
  const courbe = $derived(tracePouls(pouls.releves, 240, 40));
  const extremes = $derived(pouls.releves.length > 5 ? [Math.round(Math.min(...pouls.releves)), Math.round(Math.max(...pouls.releves))] : null);
  const etatGeneral = $derived.by(() => {
    if (!p) return null;
    const bas = constantes.filter(([, v]) => v < 0.25).map(([n]) => n.toLowerCase());
    if (bas.length) return { ton: 'danger' as Ton, texte: `${bas.join(', ')} au plus bas` };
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
            <span class="nom">{nom}</span>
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
      <canvas bind:this={toile} class={{ cache: silhouette !== 'ok' }} aria-label="Silhouette en armure"></canvas>
      {#if silhouette === 'absente' || silhouette === 'sans3d'}
        <svg class="mannequin" viewBox="0 0 120 300" aria-hidden="true">
          <circle cx="60" cy="30" r="19" />
          <path d="M34 62h52l12 20v74l-12 6V96l-4 0v62l-8 126H62l-2-104-2 104H46L38 158V96l-4 0v66l-12-6V82z" />
        </svg>
        <p class="note">{silhouette === 'sans3d' ? "L'affichage 3D n'est pas disponible sur ce PC." : "Pas encore de silhouette sur ce PC. Elle se génère depuis ton jeu, avec les hologrammes des vaisseaux."}</p>
      {/if}
      {#if etatGeneral}
        <div class="etat"><Pastille ton={etatGeneral.ton}>{etatGeneral.texte}</Pastille></div>
      {/if}
    </div>

    <div class="colonne droite"><Tuile etiquette="Autour de toi" icone="temperature">
      {#if p}
        <div class={['releve', 'simple', p.respirable ? 'ok' : 'attention']}>
          <span class="nom">Air</span>
          <span class="valeur mot">{p.respirable ? 'Respirable' : 'Casque obligatoire'}</span>
        </div>
        <div class="releve simple">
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
      {:else}
        <p class="doux">L'air, la température et la gravité du lieu où tu marches.</p>
      {/if}
    </Tuile></div>
  </div>
</div>

<style>
  .cadre { container-type: inline-size; height: 100%; overflow-x: clip; }
  .pied { display: grid; grid-template-columns: minmax(0, 372px) minmax(220px, 1fr) minmax(0, 372px); gap: var(--e-3); align-items: stretch; height: 100%; min-height: min(560px, calc(58 * var(--vh, 1vh))); }
  .colonne { display: flex; flex-direction: column; min-width: 0; }
  .colonne :global(.tuile) { flex: 1; gap: 14px; }
  .colonne.droite :global(.tuile) { flex: none; }
  .doux { color: var(--c-texte-doux); margin: 0; }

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
  .trace .aire { fill: rgba(127, 208, 255, 0.1); stroke: none; }
  .trace .ligne { fill: none; stroke: var(--c-info); stroke-width: 1.75; stroke-linejoin: round; stroke-linecap: round; }
  .point { position: absolute; right: 0; width: 9px; height: 9px; margin: -4.5px -4.5px 0 0; border-radius: 50%; background: var(--c-info); box-shadow: 0 0 0 3px rgba(127, 208, 255, 0.25); }
  .legende-trace { grid-column: 1 / -1; display: flex; justify-content: space-between; color: var(--c-texte-discret); font-size: 0.75rem; }
  .legende-trace b { font-weight: 500; color: var(--c-texte-doux); font-variant-numeric: tabular-nums; }

  /* La silhouette, debout sur son socle de projection. */
  .scene { position: relative; min-height: 380px; }
  .scene::before { content: ''; position: absolute; inset: 4% -6% 0; background: radial-gradient(closest-side, rgba(127, 208, 255, 0.1), transparent 72%); pointer-events: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  canvas.cache { opacity: 0; }
  .socle { position: absolute; left: 50%; bottom: 3%; width: min(78%, 300px); aspect-ratio: 3.4; transform: translateX(-50%); }
  .socle { border-radius: 50%; border: 1px solid rgba(127, 208, 255, 0.45); background: radial-gradient(closest-side, rgba(127, 208, 255, 0.16), transparent 78%); }
  .mannequin { position: absolute; left: 50%; top: 15%; height: 72%; transform: translateX(-50%); fill: none; stroke: var(--c-texte-discret); stroke-width: 1.2; stroke-linejoin: round; opacity: 0.7; }
  .note { position: absolute; left: 6%; right: 6%; top: 0; margin: 0; text-align: center; text-wrap: balance; color: var(--c-texte-doux); font-size: var(--t-petit); }
  .etat { position: absolute; left: 0; right: 0; bottom: -4px; display: flex; justify-content: center; }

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
