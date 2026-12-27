<script lang="ts">
  // Le cadenas des actions : fermé par défaut, il s'ouvre en le gardant appuyé 1 s (évite les
  // appuis accidentels) et se referme d'un toucher. `court` : le picto et un mot, pour un titre de tuile.
  import { onDestroy } from 'svelte';
  import { Icone } from '@copilote/ui';
  import { commande, deverrouiller, verrouiller } from '../lib/commande.svelte';
  import { etat } from '../lib/etat.svelte';

  let { court = false }: { court?: boolean } = $props();

  let progression = $state(0);
  let minuteur: ReturnType<typeof setInterval> | undefined;

  function debut() {
    if (commande.deverrouille) { verrouiller(); return; }
    const t0 = Date.now();
    clearInterval(minuteur);
    minuteur = setInterval(() => {
      progression = Math.min(1, (Date.now() - t0) / 1000);
      if (progression >= 1) { fin(); deverrouiller(); }
    }, 50);
  }
  function fin() {
    clearInterval(minuteur);
    progression = 0;
  }
  onDestroy(() => clearInterval(minuteur));
</script>

<button type="button" class={{ verrou: true, court, ouvert: commande.deverrouille, rappel: commande.rappel }} style:--p={progression}
  onpointerdown={debut} onpointerup={fin} onpointerleave={fin}
  title={!etat.actionsDisponibles ? "Le jeu n'accepte pas encore d'actions : active « Game Telemetry Actions » dans ses options (Comms, FOIP, VR & Head Tracking)." : commande.deverrouille ? 'Les boutons envoient leurs actions au jeu. Toucher pour verrouiller.' : 'Garde appuyé 1 seconde pour autoriser les boutons à envoyer leurs actions au jeu.'}
  aria-label={commande.deverrouille ? 'Verrouiller les actions' : 'Garder appuyé 1 seconde pour déverrouiller les actions'}>
  <Icone nom={commande.deverrouille ? 'ouvert' : 'verrou'} taille={court ? 14 : 18} />
  <span>{#if court}{commande.deverrouille ? 'Ouvert' : 'Verrouillé'}{:else}{commande.deverrouille ? 'Déverrouillé, toucher pour verrouiller' : 'Verrouillé : garde appuyé 1 s'}{/if}</span>
</button>

<style>
  .verrou { position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 9px; padding: 0 16px 0 13px; font-weight: 600; user-select: none; touch-action: none; white-space: nowrap; }
  .verrou::before { content: ''; position: absolute; inset: 0; width: calc(var(--p) * 100%); background: rgba(var(--rvb-accent), 0.3); }
  .verrou > :global(*) { position: relative; }
  .verrou.court { min-height: 24px; padding: 0 8px 0 6px; gap: 5px; border-radius: var(--r-petit); font-size: var(--t-mini); font-weight: 500; color: var(--c-texte-doux); }
  .verrou.ouvert { background: var(--c-ok-fond); box-shadow: inset 0 0 0 1px rgba(111, 227, 176, 0.55); color: var(--c-ok-texte); }
  .verrou.rappel { box-shadow: inset 0 0 0 2px var(--c-attention); color: var(--c-attention-texte); animation: rappel 420ms var(--courbe) 2; }
  @keyframes rappel { 50% { transform: translateX(3px); } }
</style>
