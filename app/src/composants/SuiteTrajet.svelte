<script lang="ts">
  // L'étape en cours du trajet : le nom à choisir dans la carte du jeu, un bouton qui l'ouvre avec ce
  // nom déjà copié, puis ce que le vaisseau en fait. Le trajet avance seul (lib/guidage).
  import { formatDistance } from '@copilote/ui';
  import BoutonMaintien from './BoutonMaintien.svelte';
  import { proposee, suivreActions } from '../lib/commande.svelte';
  import { etat } from '../lib/etat.svelte';
  import { CARTE_DU_JEU, guidage, lectureGuidage, viserEtape } from '../lib/guidage.svelte';

  $effect(suivreActions);
  const g = $derived(lectureGuidage());
  const total = $derived(guidage.plan?.etapes.length ?? 0);
  const nom = $derived(g?.etape.nom ?? '');
  const ouvrable = $derived(proposee(CARTE_DU_JEU));
  let retour = $state('');
  // Le message ne vaut que pour l'étape et le moment où il a été donné.
  $effect(() => { void nom; void g?.phase; retour = ''; });
  async function viser() { retour = await viserEtape(nom, ouvrable); }
</script>

{#if g}
  <div class="suite">
    <p class="titre">{#if total > 1}<span>Étape {g.index + 1} sur {total}</span>{/if}<b>{nom}</b>{#if g.etape.titre !== nom}<small>{g.etape.titre}</small>{/if}</p>
    {#if g.phase === 'viser'}
      <p>Choisis ce lieu dans la carte du jeu et trace la route.{#if g.autre} Ton vaisseau vise {g.autre} pour l'instant.{/if}</p>
      {#if ouvrable}<BoutonMaintien onaction={viser}>Ouvrir la carte du jeu (garder appuyé)</BoutonMaintien>
      {:else}<button type="button" onclick={viser}>Copier le nom</button>{/if}
      {#if retour}<p class="retour" role="status">{retour}</p>{/if}
    {:else if g.phase === 'regle'}<p class="ok">C'est réglé : ton vaisseau vise cette étape.</p>
    {:else if g.phase === 'voyage'}<p class="ok">En saut{etat.quantum?.distanceM ? `, encore ${formatDistance(etat.quantum.distanceM)}` : ''}.</p>
    {:else if g.phase === 'portail'}<p>Tu es au portail. Traverse-le vers {g.etape.puis} : l'étape suivante s'affichera là-bas.</p>
    {:else}<p class="ok">Tu es arrivé.</p>{/if}
  </div>
{/if}

<style>
  .suite { display: flex; flex-direction: column; align-items: stretch; gap: 10px; min-width: 0; line-height: 1.35; }
  p { margin: 0; }
  .titre { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
  .titre span { flex: 1 0 100%; font-size: var(--t-petit); color: var(--c-texte-doux); }
  .titre b { font-size: 1.25rem; font-stretch: 88%; font-weight: 600; line-height: 1.15; color: var(--c-texte-fort); overflow-wrap: anywhere; user-select: text; }
  .titre small { font-size: var(--t-petit); color: var(--c-texte-doux); }
  .ok { color: var(--c-ok-texte); }
  .retour { font-size: var(--t-petit); color: var(--c-texte-doux); }
</style>
