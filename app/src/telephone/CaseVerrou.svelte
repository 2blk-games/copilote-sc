<script lang="ts">
  // Le verrou des actions, dans la rangée des onglets : le garder touché 1 s l'ouvre, un toucher le
  // referme, et il se referme seul après 60 s sans appui (ADR 0006).
  import { onDestroy } from 'svelte';
  import { Icone } from '@copilote/ui';
  import { commande, deverrouiller, verrouiller } from '../lib/commande.svelte';

  let appuye = $state(false);
  let minuteur: ReturnType<typeof setTimeout> | undefined;

  function debut(e: PointerEvent) {
    // Le doigt peut glisser un peu sans perdre l'appui.
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (commande.deverrouille) return verrouiller();
    appuye = true;
    minuteur = setTimeout(() => { appuye = false; deverrouiller(); navigator.vibrate?.(40); }, 1000);
  }
  function fin() { clearTimeout(minuteur); appuye = false; }
  onDestroy(fin);
</script>

<button type="button" class={{ verrou: true, appuye, ouvert: commande.deverrouille, rappel: commande.rappel }} onpointerdown={debut} onpointerup={fin} onpointercancel={fin}
  aria-label={commande.deverrouille ? 'Verrouiller les actions' : 'Garder appuyé 1 seconde pour déverrouiller les actions'}>
  <Icone nom={commande.deverrouille ? 'ouvert' : 'verrou'} taille={24} /><span>{commande.deverrouille ? 'Ouvert' : 'Verrouillé'}</span>
</button>

<style>
  .verrou { position: relative; overflow: hidden; touch-action: none; }
  .verrou::before { content: ''; position: absolute; inset: 0; background: rgba(var(--rvb-accent), 0.45); transform: scaleY(0); transform-origin: 50% 100%; transition: transform 0.15s; }
  .appuye::before { transform: none; transition: transform 1s linear; }
  .verrou > :global(*) { position: relative; }
  .verrou.ouvert { background: var(--c-ok-fond); box-shadow: inset 0 0 0 1.5px var(--c-ok); color: var(--c-ok-texte); }
  .verrou.rappel { box-shadow: inset 0 0 0 2px var(--c-attention); color: var(--c-attention-texte); }
</style>
