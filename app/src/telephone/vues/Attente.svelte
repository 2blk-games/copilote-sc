<script lang="ts">
  // Ni vaisseau ni vitaux : le jeu est fermé, au menu, ou n'envoie que son journal.
  import { formatEcart, formatNombre } from '@copilote/ui';
  import { etat, horloge } from '../../lib/etat.svelte';

  const heure = $derived(new Date(horloge.maintenant).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
  const titre = $derived(etat.connexions.telemetrie === 'connectee' ? 'En attente de ton personnage'
    : etat.connexions.gamelog === 'lecture' ? 'Télémétrie absente' : 'Le jeu ne tourne pas');
  const texte = $derived(etat.connexions.telemetrie === 'connectee' ? 'Le vol et tes constantes s\'affichent dès que tu es dans l\'univers.'
    : 'Lance Star Citizen avec «\u00a0Game\u00a0Telemetry\u00a0» activé : le panneau se remplit tout seul.');
</script>

<div class="t-bloc attente">
  <time>{heure}</time>
  <h2>{titre}</h2>
  <p>{texte}</p>
  {#if etat.solde}<p>Solde <b>{formatNombre(etat.solde.aUEC)} aUEC</b>{#if etat.solde.debutSession != null}, {formatEcart(etat.solde.aUEC - etat.solde.debutSession)} cette session{/if}</p>{/if}
</div>

<style>
  .attente { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.6rem; text-align: center; text-wrap: balance; }
  time { font-size: 5.4rem; line-height: 1; font-weight: 600; font-stretch: 84%; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  h2 { margin: 0; font-size: 1.5rem; }
  p { margin: 0; max-width: 32rem; font-size: 1.1rem; color: var(--c-texte-doux); }
  b { color: var(--c-texte-fort); }
</style>
