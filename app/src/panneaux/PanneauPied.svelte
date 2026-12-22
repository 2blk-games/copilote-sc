<script lang="ts">
  // L'écran À pied : la silhouette en armure au centre, les constantes à gauche, ce qu'il y a autour à droite.
  // Tout vient de la télémétrie (`etat.pied`). La silhouette est un modèle généré sur le PC depuis le jeu
  // (dossier local des hologrammes) : l'app ne livre aucun modèle. Le jeu ne dit pas quelle armure est portée.
  import { Pastille, type Ton } from '@copilote/ui';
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

  const ton = (x: number): Ton => (x < 0.25 ? 'danger' : x < 0.5 ? 'accent' : 'ok');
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
  const extremes = $derived(pouls.releves.length > 5 ? [Math.min(...pouls.releves), Math.max(...pouls.releves)] : null);
  const etatGeneral = $derived.by(() => {
    if (!p) return null;
    const bas = constantes.filter(([, v]) => v < 0.25).map(([n]) => n.toLowerCase());
    if (bas.length) return { ton: 'danger' as Ton, texte: `${bas.join(', ')} au plus bas` };
    const moyen = constantes.filter(([, v]) => v < 0.5).map(([n]) => n.toLowerCase());
    if (moyen.length) return { ton: 'accent' as Ton, texte: `${moyen.join(', ')} à surveiller` };
    return { ton: 'ok' as Ton, texte: 'Tout va bien' };
  });
</script>

<div class="cadre">
  <div class="pied">
    <section class="colonne" aria-label="Constantes">
      <h2>Constantes</h2>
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
          <span class="valeur">{p.poulsBpm}<small> bpm</small></span>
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
          <span class="legende-trace">2 dernières minutes{#if extremes}<b>de {extremes[0]} à {extremes[1]}</b>{/if}</span>
        </div>
      {:else}
        <p class="doux">Santé, oxygène, faim, soif et pouls s'affichent ici dès que le jeu est relié.</p>
      {/if}
    </section>

    <div class="scene">
      <div class="socle" aria-hidden="true"><i></i><i></i><i></i></div>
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

    <section class="colonne droite" aria-label="Autour de toi">
      <h2>Autour de toi</h2>
      {#if p}
        <div class={['releve', 'simple', p.respirable ? 'ok' : 'accent']}>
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
    </section>
  </div>
</div>

<style>
  .cadre { container-type: inline-size; height: 100%; }
  .pied { display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 0.95fr) minmax(0, 1fr); gap: var(--e-5); align-items: stretch; height: 100%; min-height: min(560px, calc(58 * var(--vh, 1vh))); }
  h2 { margin: 0 0 var(--e-2); font: inherit; font-size: var(--t-petit); color: var(--c-texte-doux); }
  .colonne { display: flex; flex-direction: column; justify-content: flex-start; padding-block: 7% 0; gap: var(--e-4); min-width: 0; animation: c-arrivee 600ms var(--courbe) backwards; }
  .colonne.droite { animation-delay: 80ms; }
  .doux { color: var(--c-texte-doux); margin: 0; }

  /* Un relevé : le nom, la valeur en grand, la barre dessous. */
  .releve { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 6px var(--e-3); padding-bottom: var(--e-3); border-bottom: 1px solid var(--c-trait); }
  .releve:last-child { border-bottom: 0; }
  .nom { color: var(--c-texte); }
  .valeur { font-stretch: var(--etroit); font-weight: 700; font-size: clamp(1.7rem, 5.2cqi, 2.7rem); line-height: 1; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .valeur small { font-size: 0.5em; font-weight: 500; color: var(--c-texte-doux); letter-spacing: 0; }
  .valeur.mot { font-size: clamp(1.15rem, 3.2cqi, 1.6rem); text-align: right; }
  .simple .valeur { font-size: clamp(1.3rem, 3.8cqi, 2rem); }
  .simple .valeur small { font-size: 0.62em; }
  .barre { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: rgba(241, 232, 216, 0.09); overflow: hidden; }
  .barre i { display: block; height: 100%; border-radius: 3px; background: var(--c-ok); transition: width 700ms var(--courbe), background 300ms; }
  .accent .barre i { background: var(--c-accent); }
  .danger .barre i { background: var(--c-danger); }
  .accent .valeur { color: var(--c-accent-texte); }
  .danger .valeur { color: var(--c-danger); }
  .ok.simple .valeur { color: var(--c-ok); }

  /* La courbe du pouls : un trait net, une aire à peine teintée, un point sur la valeur du moment. */
  .graphe { grid-column: 1 / -1; position: relative; height: 44px; margin-right: 6px; }
  .trace { display: block; width: 100%; height: 100%; overflow: visible; }
  .trace path { vector-effect: non-scaling-stroke; }
  .trace .repere { stroke: var(--c-trait); stroke-width: 1; stroke-dasharray: 2 4; }
  .trace .aire { fill: rgba(102, 199, 182, 0.1); stroke: none; }
  .trace .ligne { fill: none; stroke: var(--c-info); stroke-width: 1.75; stroke-linejoin: round; stroke-linecap: round; }
  .point { position: absolute; right: 0; width: 9px; height: 9px; margin: -4.5px -4.5px 0 0; border-radius: 50%; background: var(--c-info); box-shadow: 0 0 0 3px rgba(102, 199, 182, 0.25); }
  .legende-trace { grid-column: 1 / -1; display: flex; justify-content: space-between; color: var(--c-texte-discret); font-size: 0.75rem; }
  .legende-trace b { font-weight: 500; color: var(--c-texte-doux); font-variant-numeric: tabular-nums; }

  /* La silhouette, debout sur son socle de projection. */
  .scene { position: relative; min-height: 380px; animation: c-arrivee 600ms var(--courbe) backwards; }
  .scene::before { content: ''; position: absolute; inset: 4% -6% 0; background: radial-gradient(closest-side, rgba(233, 172, 76, 0.1), transparent 72%); pointer-events: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  canvas.cache { opacity: 0; }
  .socle { position: absolute; left: 50%; bottom: 3%; width: min(78%, 300px); aspect-ratio: 3.4; transform: translateX(-50%); }
  .socle i { position: absolute; inset: 0; border-radius: 50%; border: 1px solid var(--c-trait-fort); }
  .socle i:nth-child(2) { inset: 16% 13%; border-color: rgba(233, 172, 76, 0.5); }
  .socle i:nth-child(3) { inset: 34% 30%; border-color: var(--c-trait); background: radial-gradient(closest-side, rgba(233, 172, 76, 0.22), transparent); }
  .mannequin { position: absolute; left: 50%; top: 6%; height: 80%; transform: translateX(-50%); fill: none; stroke: var(--c-texte-discret); stroke-width: 1.2; stroke-linejoin: round; opacity: 0.7; }
  .note { position: absolute; left: 8%; right: 8%; top: 40%; margin: 0; text-align: center; color: var(--c-texte-doux); font-size: var(--t-petit); background: rgba(23, 19, 16, 0.82); padding: var(--e-3); border-radius: var(--r-moyen); }
  .etat { position: absolute; left: 0; right: 0; bottom: -4px; display: flex; justify-content: center; }

  /* À l'étroit : la silhouette passe au-dessus, les deux colonnes dessous. */
  @container (max-width: 640px) {
    .pied { grid-template-columns: 1fr 1fr; min-height: 0; }
    .scene { grid-column: 1 / -1; min-height: 300px; }
  }
  @container (max-width: 380px) {
    .pied { grid-template-columns: 1fr; }
  }
</style>
