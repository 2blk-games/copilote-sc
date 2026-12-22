<script lang="ts">
  // Le cadran de l'écran Vol : l'hologramme du vaisseau piloté, entouré de ses boucliers face par face.
  // Les modèles sont générés sur le PC depuis le jeu (atelier/hologrammes) : l'app ne lit que ce dossier local.
  import { onDestroy } from 'svelte';
  import { Cadran, Pastille, type ArcCadran, type Ton } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { api, type IndexHologrammes } from '../lib/api';
  import { Hologramme, trouverVaisseau } from '../lib/hologramme';

  let toile = $state<HTMLCanvasElement | null>(null);
  let index = $state<IndexHologrammes | null>(null);
  let message = $state('');
  let rendu: Hologramme | null = null;
  let charge: string | null = null;

  const lireIndex = () => api.hologrammesIndex().then((i) => (index = i)).catch(() => (index = null));
  lireIndex();

  const v = $derived(etat.vaisseau);
  const nom = $derived(v?.nom ?? null);
  // La classe du jeu (RSI_Hermes) est la clé de l'index ; à défaut, on cherche par le nom.
  const entree = $derived.by(() => {
    if (!index) return null;
    const cle = v?.classe?.toLowerCase();
    const directe = cle ? index.vaisseaux[cle] : undefined;
    return directe ? { classe: cle!, ...directe } : trouverVaisseau(index.vaisseaux, nom);
  });
  const donnees = $derived(entree && index ? index.vaisseaux[entree.classe] : null);

  // Tant que le modèle manque, l'app le génère peut-être en fond (ADR 0009) : on relit l'index toutes les 3 s.
  $effect(() => {
    if (!nom || entree?.fichier) return;
    const minuteur = setInterval(lireIndex, 3000);
    return () => clearInterval(minuteur);
  });

  $effect(() => {
    if (!toile) return;
    try {
      rendu = new Hologramme(toile);
    } catch (e) {
      message = `Affichage 3D indisponible : ${e}`;
      return;
    }
    return () => { rendu?.detruire(); rendu = null; charge = null; };
  });

  $effect(() => {
    const fichier = entree?.fichier;
    if (!rendu || !fichier || fichier === charge) return;
    charge = fichier;
    message = 'Chargement…';
    api.hologramme(fichier)
      .then((o) => rendu?.charger(o, { aretes: 38 }))
      .then(() => { message = ''; rendu?.elan(3); })
      .catch((e) => (message = `Modèle illisible : ${e}`));
  });

  $effect(() => rendu?.etat(v?.coque ?? null));
  onDestroy(() => rendu?.detruire());

  // Boucliers : avant en haut, droite à droite, arrière en bas, gauche à gauche (ordre du jeu : avant, arrière, gauche, droite).
  const ton = (x: number): Ton => (x < 0.3 ? 'danger' : x < 0.7 ? 'accent' : 'ok');
  const PLACES = {
    4: [{ nom: 'Avant', de: -40, a: 40 }, { nom: 'Arrière', de: 140, a: 220 }, { nom: 'Gauche', de: 230, a: 310 }, { nom: 'Droite', de: 50, a: 130 }],
    2: [{ nom: 'Avant', de: -85, a: 85 }, { nom: 'Arrière', de: 95, a: 265 }],
    1: [{ nom: 'Bulle', de: 0, a: 359.9 }],
  } as Record<number, { nom: string; de: number; a: number }[]>;
  const faces = $derived.by(() => {
    const f = v?.boucliers?.faces ?? [];
    const places = PLACES[f.length] ?? [];
    return places.map((p, i) => ({ ...p, part: f[i] }));
  });
  const arcs = $derived<ArcCadran[]>(faces.map((f) => ({ de: f.de, a: f.a, part: f.part, ton: ton(f.part), epaisseur: 6, nom: `Bouclier ${f.nom}` })));
  const mode = { nav: 'Navigation', scm: 'Combat', furtif: 'Furtif' } as const;
  const sansModele = $derived(!entree?.fichier);
</script>

<div class="bloc">
  <Cadran nom="Vaisseau et boucliers" {arcs} cle={nom ?? ''}>
    <canvas bind:this={toile} class={{ cache: sansModele }}></canvas>
    {#each faces as f (f.nom)}
      <span class={['face', f.nom.toLowerCase().replace('è', 'e'), { faible: f.part < 0.3 }]}>{f.nom}<b>{Math.round(f.part * 100)} %</b></span>
    {/each}
    {#if !nom}
      <span class="titre">Pas de vaisseau</span>
      <span class="doux">Monte à bord : son hologramme et ses boucliers s'affichent ici.</span>
    {:else if sansModele}
      {#if v?.coque != null}
        <span class="chiffre {ton(v.coque)}">{Math.round(v.coque * 100)}<small> %</small></span>
        <span class="doux">de coque</span>
      {/if}
      {#if donnees?.en_cours}
        <span class="generation"><i aria-hidden="true"></i>Génération de l'hologramme…</span>
        <span class="doux petit">Une dizaine de secondes, la première fois que tu montes dans un {nom}.</span>
      {:else if donnees?.echec}
        <span class="doux petit">L'hologramme du {nom} n'a pas pu être généré : {donnees.echec}</span>
      {:else}
        <span class="doux petit">{index ? `Pas encore d'hologramme pour le ${nom}. Il se génère depuis ton jeu à la montée à bord.` : "Aucun hologramme sur ce PC pour l'instant."}</span>
      {/if}
    {:else if message}
      <span class="doux">{message}</span>
    {/if}
  </Cadran>
  {#if v}
    <div class="legende">
      <strong>{entree?.nom ?? v.nom}</strong>
      {#if v.coque != null}<Pastille ton={ton(v.coque)}>Coque {Math.round(v.coque * 100)} %</Pastille>{/if}
      {#if v.modeMaitre}<Pastille ton="info">{mode[v.modeMaitre]}</Pastille>{/if}
    </div>
  {/if}
</div>

<style>
  .bloc { display: flex; flex-direction: column; align-items: center; gap: var(--e-3); }
  canvas { position: absolute; inset: 9%; width: 82%; height: 82%; border-radius: 50%; }
  canvas.cache { visibility: hidden; }
  .face { position: absolute; z-index: 1; display: flex; flex-direction: column; align-items: center; line-height: 1.15; font-size: max(0.8125rem, 2.4cqi); color: var(--c-texte-doux); white-space: nowrap; }
  .face b { font-size: 1.25em; color: var(--c-texte-fort); font-stretch: var(--etroit); font-weight: 650; font-variant-numeric: tabular-nums; }
  .face.faible b { color: var(--c-danger-texte); }
  .face.avant, .face.bulle { top: 0; left: 50%; transform: translateX(-50%); }
  .face.arriere { bottom: 0; left: 50%; transform: translateX(-50%); }
  .face.gauche { left: 1%; top: 50%; transform: translateY(-50%); align-items: flex-start; }
  .face.droite { right: 1%; top: 50%; transform: translateY(-50%); align-items: flex-end; }
  .titre { position: relative; font-family: var(--police-titre); font-stretch: var(--etroit); font-weight: 700; font-size: 9cqi; line-height: 1; color: var(--c-texte-fort); }
  .chiffre { position: relative; font-stretch: var(--etroit); font-weight: 700; font-size: 24cqi; line-height: 0.9; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: var(--c-ok); }
  .chiffre small { font-size: 0.4em; font-weight: 600; }
  .chiffre.accent { color: var(--c-accent); }
  .chiffre.danger { color: var(--c-danger); }
  .doux { position: relative; color: var(--c-texte-doux); max-width: 62%; }
  .doux.petit { font-size: var(--t-legende); color: var(--c-texte-discret); margin-top: var(--e-2); }
  .legende { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: var(--e-2) var(--e-3); animation: c-arrivee 600ms var(--courbe) 150ms backwards; }
  .legende strong { font-family: var(--police-titre); font-stretch: var(--etroit); font-size: var(--t-fort); font-weight: 650; color: var(--c-texte-fort); }
  .generation { display: inline-flex; align-items: center; gap: 10px; margin-top: var(--e-2); color: var(--c-info-texte); font-weight: 600; }
  .generation i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(102, 199, 182, 0.3); border-top-color: var(--c-info); animation: tourne 900ms linear infinite; }
  @keyframes tourne { to { transform: rotate(360deg); } }
</style>
