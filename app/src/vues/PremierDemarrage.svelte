<script lang="ts">
  // La première question de l'app : ce que le joueur utilise. Le reste de l'app en découle (ADR 0018).
  // Les cases sont cochées d'avance d'après ce qui est installé ; rien n'est retenu avant « Continuer ».
  import { onMount } from 'svelte';
  import { Icone } from '@copilote/ui';
  import ImportReglages from '../composants/ImportReglages.svelte';
  import { api } from '../lib/api';
  import { indices, OUTILS, proposer, type Outil } from '../lib/outils';
  import { enregistrer, reglages } from '../lib/reglages.svelte';
  import { enregistrerVoix, voix } from '../lib/voix-reglages.svelte';

  /** Un fichier de réglages est ouvert : ses changements prennent la place des questions. */
  let importe = $state(false);
  let { ontermine }: { ontermine: () => void } = $props();

  let choix = $state<Record<Outil, boolean>>({ sticks: reglages.outils.sticks ?? false, webcam: reglages.outils.webcam ?? false, voix: reglages.outils.voix ?? (voix.active || voix.commandes.actives) });
  let vus = $state<Record<Outil, string>>({ sticks: '', webcam: '', voix: 'Coupée tant que tu ne la choisis pas' });
  /** Les cases touchées par le joueur : la détection n'y revient pas. */
  const touches = new Set<Outil>();

  onMount(async () => {
    const [commandes, manettes, gremlin, visage, appareils] = await Promise.all([
      api.etatCommandes().catch(() => null), api.lancementManettes(true).catch(() => []), api.lancementGremlin().catch(() => null),
      api.lireVisage().catch(() => null), navigator.mediaDevices?.enumerateDevices().catch(() => null) ?? null,
    ]);
    const t = {
      thrustmaster: commandes?.materiel.sticksThrustmaster ?? 0, manettes: manettes.length, vjoy: manettes.some((m) => m.vjoy),
      gremlin: !!gremlin?.exe, webcam: appareils?.some((d) => d.kind === 'videoinput') ?? null, foip: !!visage?.cameraChoisie,
    };
    vus = { ...vus, ...indices(t) };
    const propose = proposer(t);
    for (const id of ['sticks', 'webcam'] as const) if (!touches.has(id) && reglages.outils[id] === null) choix[id] = propose[id];
  });

  function continuer() {
    reglages.outils = { ...choix };
    enregistrer();
    // Choisie ici, la voix commence au plus discret. Des réglages déjà faits ne bougent pas.
    if (choix.voix && !voix.active && !voix.commandes.actives) {
      voix.active = true;
      voix.niveau = 'discret';
      enregistrerVoix();
    }
    ontermine();
  }
</script>

<div class="page">
  <div class="bloc">
    <header>
      {#if importe}
        <h1>Reprendre ces réglages ?</h1>
        <p>Voici ce qui change. Décoche ce que tu ne veux pas.</p>
      {:else}
        <h1>Qu'est-ce que tu utilises pour jouer ?</h1>
        <p>Le Copilote n'affiche que ce qui te sert. Tu pourras changer d'avis dans Paramètres › Fonctions.</p>
      {/if}
    </header>
    {#if !importe}
    <div class="cartes">
      {#each OUTILS as o (o.id)}
        <label class={{ choisie: choix[o.id] }}>
          <input type="checkbox" bind:checked={choix[o.id]} onchange={() => touches.add(o.id)} />
          <span class="coche" aria-hidden="true">{#if choix[o.id]}<Icone nom="fait" taille={26} />{/if}</span>
          <strong>{o.nom}</strong>
          <span class="texte">{choix[o.id] ? o.montre : o.sans}</span>
          <span class="vu">{vus[o.id]}</span>
        </label>
      {/each}
    </div>
    {/if}
    <footer class={{ importe }}>
      {#if !importe}
        <button type="button" class="principal" onclick={continuer}>Continuer</button>
        {#if !choix.sticks && !choix.webcam && !choix.voix}<span>Rien de tout cela ? Continue sans rien cocher.</span>{/if}
      {/if}
      <div class="fichier"><ImportReglages bind:ouvert={importe} libelle="J'ai un fichier de réglages" /></div>
    </footer>
  </div>
</div>

<style>
  .page { height: calc(100 * var(--vh, 1vh)); overflow: auto; display: grid; padding: var(--e-6); box-sizing: border-box; }
  .bloc { margin: auto; width: min(1240px, 100%); display: flex; flex-direction: column; gap: var(--e-6); }
  h1 { margin: 0 0 10px; }
  header p { margin: 0; color: var(--c-texte-doux); }
  .cartes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap: var(--e-5); }
  label { position: relative; display: grid; grid-template-rows: auto auto 1fr auto; gap: 14px; min-height: 270px; box-sizing: border-box; padding: 28px; border-radius: var(--r-grand); background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait-fort); cursor: pointer; }
  label:hover { background: var(--c-voile-fort); }
  label.choisie { box-shadow: inset 0 0 0 2px var(--c-accent); }
  label:focus-within { outline: 2px solid var(--c-texte-fort); outline-offset: 3px; }
  input { position: absolute; opacity: 0; pointer-events: none; }
  .coche { display: grid; place-items: center; width: 48px; height: 48px; box-sizing: border-box; border-radius: var(--r-moyen); border: 2px solid var(--c-texte-doux); }
  .choisie .coche { background: var(--c-accent); border-color: var(--c-accent); color: var(--c-sur-accent); }
  strong { font-size: var(--t-titre); font-weight: 600; line-height: 1.3; color: var(--c-texte-fort); }
  .texte { line-height: 1.5; }
  .vu { min-height: 1.4em; font-size: var(--t-petit); color: var(--c-texte-doux); }
  footer { display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; color: var(--c-texte-doux); }
  .fichier { margin-left: auto; }
  .importe .fichier { flex: 1; margin: 0; padding: var(--e-5); border-radius: var(--r-grand); background: var(--plaque); color: var(--c-texte); }
  .principal { min-height: 52px; padding: 0 36px; font-size: var(--t-corps); }
</style>
