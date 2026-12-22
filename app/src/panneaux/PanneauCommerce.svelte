<script lang="ts">
  // Le cadran de l'écran Trading : la cargaison de la session, lue dans le journal du jeu (achats moins ventes).
  import { Cadran, Pastille, formatNombre, type ArcCadran } from '@copilote/ui';
  import { etat, horloge } from '../lib/etat.svelte';

  const c = $derived(etat.commerce);
  const charge = $derived(!!c && c.scuABord > 0);
  const ilYa = $derived(c ? Math.max(0, Math.round((horloge.maintenant - c.dernierLe) / 60000)) : 0);
  // La capacité de la soute n'est pas connue : l'anneau dit seulement « chargé » ou « vide ».
  const arcs = $derived<ArcCadran[]>([{ de: -150, a: 150, part: charge ? 1 : 0, ton: 'accent', nom: 'Soute' }]);
</script>

<Cadran nom="Cargaison" {arcs} cle={charge ? 'charge' : 'vide'}>
  {#if c && charge}
    <span class="doux">Dans la soute</span>
    <span class="chiffre">{formatNombre(Math.round(c.scuABord))}</span>
    <span class="unite">SCU à bord</span>
    <div class="pastilles"><Pastille ton="info">{c.dernier === 'achat' ? 'Achat' : 'Vente'} il y a {ilYa} min</Pastille></div>
    <span class="note">Estimation d'après les achats et les ventes de la session. Les routes sont dans le module Trading.</span>
  {:else}
    <span class="titre">Soute vide</span>
    <span class="doux large">Aucun achat de marchandise vu pendant cette session. Achète une cargaison : le compte se fait tout seul.</span>
  {/if}
</Cadran>

<style>
  .chiffre { font-stretch: var(--etroit); font-weight: 700; font-size: 24cqi; line-height: 0.9; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .unite { font-size: max(1rem, 3.6cqi); color: var(--c-accent-texte); }
  .titre { font-family: var(--police-titre); font-stretch: var(--etroit); font-weight: 700; font-size: 11cqi; line-height: 1; color: var(--c-texte-fort); }
  .doux { color: var(--c-texte-doux); }
  .doux.large { max-width: 58%; }
  .pastilles { margin-top: var(--e-3); }
  .note { margin-top: var(--e-2); max-width: 56%; font-size: var(--t-legende); color: var(--c-texte-discret); }
</style>
