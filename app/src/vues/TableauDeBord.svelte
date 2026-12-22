<script lang="ts">
  // Tableau de bord de la fenêtre principale : les écrans en onglets, l'état des connexions,
  // le bouton pour l'envoyer sur le 2e écran et celui de la démo.
  import { Alerte } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { api, basculerDemo } from '../lib/api';
  import Ecrans from '../composants/Ecrans.svelte';
</script>

<Ecrans>
  {#snippet avis()}
    {#if etat.mode !== 'demo' && etat.connexions.telemetrie !== 'connectee'}
      <Alerte>
        {#if etat.connexions.telemetrie === 'refusee'}
          Le jeu a refusé le mot de passe de télémétrie. Recopie-le dans Paramètres.
        {:else if etat.connexions.telemetrie === 'inactive'}
          Télémétrie coupée dans les paramètres : lieu et mission viennent du Game.log seul, sans solde.
        {:else}
          En attente de la télémétrie du jeu (jeu lancé, option « Game Telemetry » activée). En attendant, le Game.log suffit pour le lieu et la mission.
        {/if}
        Tu peux aussi essayer la démo pour voir tous les écrans.
      </Alerte>
    {/if}
  {/snippet}
  {#snippet outils()}
    <button type="button" class={{ actif: etat.mode === 'demo' }} title="Une partie simulée de deux minutes, pour voir tous les écrans sans lancer le jeu" onclick={() => basculerDemo(etat.mode !== 'demo')}>{etat.mode === 'demo' ? 'Quitter la démo' : 'Démo'}</button>
    <button type="button" onclick={() => api.ouvrirFenetre('ecran')} title="Ouvre les écrans dans une fenêtre à part, à poser sur ton 2e écran">2e écran</button>
  {/snippet}
</Ecrans>
