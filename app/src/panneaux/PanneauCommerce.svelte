<script lang="ts">
  // Cargaison de la session, lue dans le Game.log (achats moins ventes).
  import { Tuile, Valeur, Pastille } from '@copilote/ui';
  import { formatNombre } from '@copilote/ui';
  import { etat, horloge } from '../lib/etat.svelte';

  const c = $derived(etat.commerce);
  const ilYa = $derived(c ? Math.max(0, Math.round((horloge.maintenant - c.dernierLe) / 60000)) : 0);
</script>

<Tuile etiquette="Cargaison">
  {#if c && c.scuABord > 0}
    <div><Valeur valeur={formatNombre(Math.round(c.scuABord))} /><span class="unite">SCU à bord</span></div>
    <Pastille ton="info">{c.dernier === 'achat' ? 'Achat' : 'Vente'} il y a {ilYa} min</Pastille>
    <span class="doux">Estimation d'après les achats et ventes de la session. Les routes sont dans l'écran Trading.</span>
  {:else}
    <span class="doux">Soute vide pour cette session (aucun achat de marchandise vu dans le Game.log).</span>
  {/if}
</Tuile>

<style>
  .unite { margin-left: 8px; color: var(--c-texte-doux); }
  .doux { color: var(--c-texte-doux); }
</style>
