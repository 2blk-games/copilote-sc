<script lang="ts">
  // Jeu fermé et téléphone oublié sur le bureau : une horloge sombre, qui se déplace chaque minute
  // pour ne pas marquer un écran OLED. Un toucher ramène le panneau.
  import { formatChrono } from '@copilote/ui';
  import { etatMinuteur, trierMinuteurs } from '@copilote/session';
  import { horloge } from '../lib/etat.svelte';
  import { carnet } from './liaison.svelte';

  const minute = $derived(Math.floor(horloge.maintenant / 60_000));
  const x = $derived(((minute * 37) % 41) - 20);
  const y = $derived(((minute * 23) % 41) - 20);
  const heure = $derived(new Date(horloge.maintenant).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
  const prochain = $derived(trierMinuteurs(carnet.minuteurs, horloge.maintenant)[0] ?? null);
  const e = $derived(prochain ? etatMinuteur(prochain, horloge.maintenant) : null);
</script>

<div class="repos">
  <div style:transform="translate({x}vw, {y}vh)">
    <time>{heure}</time>
    {#if prochain && e}<p>{prochain.nom || 'Minuteur'} · {e.fini ? 'terminé' : formatChrono(e.restantS)}</p>{/if}
    <p class="aide">Touche l'écran pour revenir au panneau</p>
  </div>
</div>

<style>
  .repos { position: fixed; inset: 0; display: grid; place-items: center; background: #000; color: #5b6b85; text-align: center; }
  time { font-size: 5rem; font-weight: 500; font-stretch: 84%; line-height: 1; font-variant-numeric: tabular-nums; }
  p { margin: 0.5rem 0 0; font-size: 1.2rem; }
  .aide { font-size: 1rem; color: #46546b; }
</style>
