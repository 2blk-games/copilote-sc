<script lang="ts">
  // La cargaison de la session, lue dans le journal du jeu (achats moins ventes).
  // La capacité de la soute n'est pas connue : pas de jauge, seulement le compte.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { etat, horloge } from '../lib/etat.svelte';

  const c = $derived(etat.commerce);
  const charge = $derived(!!c && c.scuABord > 0);
  const ilYa = $derived(c ? Math.max(0, Math.round((horloge.maintenant - c.dernierLe) / 60000)) : 0);
</script>

<Tuile etiquette="Cargaison" icone="commerce" note={c ? `${c.dernier === 'achat' ? 'achat' : 'vente'} il y a ${ilYa} min` : null}>
  {#if c && charge}
    <span class="c-n1">{formatNombre(Math.round(c.scuABord))}<span class="c-unite">SCU à bord</span></span>
    <span class="c-mot c-ton-accent">Soute chargée</span>
    <p class="c-legende">Estimation d'après les achats et les ventes de la session. Les routes et les prix sont dans le module Trading.</p>
  {:else}
    <span class="c-n2">Soute vide</span>
    <p class="c-legende">Aucun achat de marchandise vu pendant cette session. Achète une cargaison : le compte se fait tout seul. Les routes et les prix sont dans le module Trading.</p>
  {/if}
</Tuile>

<style>
  p { margin: var(--e-2) 0 0; max-width: 62ch; line-height: 1.45; }
</style>
