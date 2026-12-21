<script lang="ts">
  // Hologramme du vaisseau piloté. Les modèles sont générés sur le PC depuis le jeu
  // (atelier/hologrammes) : l'app ne lit que ce dossier local.
  import { onDestroy } from 'svelte';
  import { Tuile } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { api, type IndexHologrammes } from '../lib/api';
  import { Hologramme, trouverVaisseau } from '../lib/hologramme';

  let toile = $state<HTMLCanvasElement | null>(null);
  let index = $state<IndexHologrammes | null>(null);
  let message = $state('');
  let rendu: Hologramme | null = null;
  let charge: string | null = null;

  api.hologrammesIndex().then((i) => (index = i)).catch(() => (index = null));

  const nom = $derived(etat.vaisseau?.nom ?? null);
  const entree = $derived(index ? trouverVaisseau(index.vaisseaux, nom) : null);

  $effect(() => {
    if (!toile) return;
    rendu = new Hologramme(toile);
    return () => { rendu?.detruire(); rendu = null; charge = null; };
  });

  $effect(() => {
    const fichier = entree?.fichier;
    if (!rendu || !fichier || fichier === charge) return;
    charge = fichier;
    message = 'Chargement…';
    api.hologramme(fichier)
      .then((o) => rendu?.charger(o))
      .then(() => (message = ''))
      .catch((e) => (message = `Modèle illisible : ${e}`));
  });

  $effect(() => rendu?.etat(etat.vaisseau?.coque ?? null));
  onDestroy(() => rendu?.detruire());
</script>

<Tuile etiquette={entree ? `Hologramme · ${entree.nom}` : 'Hologramme'}>
  <div class="scene">
    <canvas bind:this={toile} class={{ cache: !entree?.fichier }}></canvas>
    {#if !nom}
      <p class="doux">Monte dans un vaisseau : son hologramme s'affiche ici.</p>
    {:else if !index}
      <p class="doux">Aucun hologramme sur ce PC pour l'instant.</p>
    {:else if !entree?.fichier}
      <p class="doux">Pas encore d'hologramme pour le {nom}. Il se génère depuis ton jeu, une fois par patch.</p>
    {:else if message}
      <p class="doux">{message}</p>
    {/if}
  </div>
</Tuile>

<style>
  .scene { position: relative; min-height: 260px; height: 100%; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  canvas.cache { visibility: hidden; }
  p { position: relative; margin: 0; }
  .doux { color: var(--c-texte-doux); }
</style>
