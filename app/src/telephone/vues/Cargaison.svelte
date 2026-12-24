<script lang="ts">
  // Marchandise à bord : combien, où elle doit aller d'après la mission, et de quoi décoller.
  import { formatDuree, formatEcart, formatNombre } from '@copilote/ui';
  import { basculesTelephone } from '../bascules';
  import { suivreActions } from '../../lib/commande.svelte';
  import { etat, horloge } from '../../lib/etat.svelte';
  import { liaison } from '../liaison.svelte';
  import Touche from '../Touche.svelte';

  $effect(suivreActions);

  const c = $derived(etat.commerce);
  const ilYA = $derived(c ? Math.max(0, (horloge.maintenant - c.dernierLe) / 1000) : 0);
  const gain = $derived(etat.solde?.debutSession != null ? etat.solde.aUEC - etat.solde.debutSession : null);
  const depart = $derived(basculesTelephone(etat).filter((b) => ['portes', 'verrou', 'train', 'pret'].includes(b.id)));
</script>

<div class="t-vue cargaison">
  <section class="t-bloc soute">
    <h2 class="t-titre">À bord</h2>
    {#if c}
      <p class="t-geant">{formatNombre(Math.max(0, Math.round(c.scuABord)))}<span class="t-unite">SCU</span></p>
      <p class="doux">{c.dernier === 'achat' ? 'Dernier achat' : 'Dernière vente'} il y a {ilYA < 60 ? 'moins d\'une minute' : ilYA < 3600 ? `${Math.floor(ilYA / 60)} min` : formatDuree(ilYA)}. Compté d'après tes achats et ventes de la session.</p>
    {:else}<p class="doux">Rien acheté ni vendu depuis que tu es en jeu.</p>{/if}
  </section>
  <section class="t-bloc solde">
    <h2 class="t-titre">Solde</h2>
    {#if etat.solde}
      <p class="t-grand">{formatNombre(etat.solde.aUEC)}<span class="t-unite">aUEC</span></p>
      {#if gain != null}<p class={gain > 0 ? 'c-ton-ok' : gain < 0 ? 'c-ton-attention' : 'doux'}>{formatEcart(gain)} cette session</p>{/if}
    {:else}<p class="doux">Pas encore transmis.</p>{/if}
    {#if etat.mission}
      <h2 class="t-titre suite">Mission suivie</h2>
      <p class="titre">{etat.mission.objectif ?? etat.mission.titre}</p>
    {/if}
  </section>
  <section class="touches" aria-label="Départ">
    {#if !liaison.actions || !etat.actionsDisponibles}<p class="avis">{liaison.actions ? 'Le jeu n\'accepte pas d\'actions pour l\'instant.' : 'Les actions depuis le téléphone sont coupées sur le PC.'}</p>{/if}
    {#each depart as b (b.id)}<Touche nom={b.nom} icone={b.icone} action={b.action} allume={b.allume} alerte={b.alerte} mot={b.allume == null ? null : b.mot} />{/each}
  </section>
</div>

<style>
  .cargaison { grid-template: minmax(0, 1fr) auto / minmax(0, 1fr) minmax(0, 1fr); }
  p { margin: 0; }
  .soute, .solde { display: flex; flex-direction: column; gap: 0.5rem; overflow: hidden; }
  /* Le chiffre tient le milieu du bloc, la phrase se pose en bas : pas de trou sous le texte. */
  .soute .t-geant { margin-block: auto; }
  .solde .t-grand { font-size: 1.85rem; white-space: normal; }
  .doux { font-size: 1.05rem; line-height: 1.3; color: var(--c-texte-doux); }
  .suite { margin-top: auto; }
  .titre { font-size: 1.2rem; font-weight: 600; line-height: 1.2; color: var(--c-texte-fort); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
  .touches { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: minmax(3.6rem, 1fr); gap: 8px; min-height: 0; }
  .avis { grid-column: 1 / -1; align-self: center; font-size: var(--t-mini); color: var(--c-attention-texte); }
  /* Debout : la moitié basse aux quatre touches du départ, larges sous le pouce. */
  @media (orientation: portrait) { .cargaison { grid-template-rows: minmax(0, 1fr) minmax(0, 1fr); } }
  @media (orientation: landscape) {
    .cargaison { grid-template: minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, 0.9fr); }
    .touches { grid-column: auto; grid-template-columns: 1fr; grid-auto-rows: minmax(0, 1fr); gap: 6px; }
    .touches :global(.touche) { min-height: 0; }
  }
</style>
