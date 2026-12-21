<script lang="ts">
  // Les quatre tuiles fixes : lieu, mission suivie, quantum, solde.
  import { TuileLieu, TuileMission, TuileQuantum, TuileSolde, Alerte } from '@copilote/ui';
  import { etat, horloge } from '../lib/etat.svelte';
  import { api } from '../lib/api';
  import { getCurrentWindow } from '@tauri-apps/api/window';

  let { plein = false }: { plein?: boolean } = $props();
  let pleinEcran = $state(false);

  async function basculerPleinEcran() {
    pleinEcran = !pleinEcran;
    await getCurrentWindow().setFullscreen(pleinEcran);
  }
</script>

<header>
  <h1>Tableau de bord</h1>
  {#if plein}
    <button type="button" onclick={basculerPleinEcran}>{pleinEcran ? 'Quitter le plein écran' : 'Plein écran'}</button>
  {:else}
    <button type="button" onclick={() => api.ouvrirTableau()}>Ouvrir sur le 2e écran</button>
  {/if}
</header>

{#if etat.connexions.telemetrie !== 'connectee'}
  <div class="bandeau">
    <Alerte>
      {#if etat.connexions.telemetrie === 'refusee'}
        Le jeu a refusé le mot de passe de télémétrie. Recopie-le dans Paramètres.
      {:else if etat.connexions.telemetrie === 'inactive'}
        Télémétrie coupée dans les paramètres : lieu et mission viennent du Game.log seul, sans solde.
      {:else}
        En attente de la télémétrie du jeu (jeu lancé, option « Game Telemetry » activée). En attendant, le Game.log suffit pour le lieu et la mission.
      {/if}
    </Alerte>
  </div>
{/if}

<div class="c-grille">
  <TuileLieu lieu={etat.lieu} />
  <TuileMission mission={etat.mission} maintenant={horloge.maintenant} />
  <TuileQuantum quantum={etat.quantum} />
  <TuileSolde solde={etat.solde} />
</div>

{#if etat.vaisseau}
  <p class="vaisseau">Vaisseau : <strong>{etat.vaisseau.nom}</strong></p>
{/if}

<style>
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--e-4); margin-bottom: var(--e-4); }
  h1 { font-size: var(--t-titre); margin: 0; }
  button { min-height: var(--cible, 44px); padding: 0 var(--e-4); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-surface); color: var(--c-texte); cursor: pointer; }
  button:hover { border-color: var(--c-accent); }
  .bandeau { margin-bottom: var(--e-4); }
  .vaisseau { color: var(--c-texte-doux); margin-top: var(--e-4); }
</style>
