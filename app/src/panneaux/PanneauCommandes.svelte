<script lang="ts">
  // Commandes du vaisseau : sept commandes qui disent l'état lu dans le jeu et, verrou ouvert, envoient
  // l'action du jeu correspondante. Rien ne part sans l'appui du joueur (licence du SDK).
  import { Tuile, Icone } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { bascules } from '../lib/bascules';
  import { commande, envoyer, proposee, suivreActions } from '../lib/commande.svelte';
  import { raisonRefus } from '../lib/touchesJeu.svelte';
  import Verrou from '../composants/Verrou.svelte';

  $effect(suivreActions);

  const liste = $derived(bascules(etat));
</script>

<Tuile etiquette="Commandes" icone="commandes">
  {#snippet outils()}<Verrou court />{/snippet}
  <div class="grille">
    {#each liste as c (c.id)}
      {const retour = $derived(commande.retours[c.action])}
      <button type="button" class={['c-bascule', { allume: c.allume === true && !c.alerte, alerte: c.alerte }]} disabled={!proposee(c.action)} aria-pressed={c.allume ?? undefined}
        title={!proposee(c.action) ? raisonRefus() : commande.deverrouille ? '' : "Ouvre d'abord le verrou pour envoyer la commande."}
        onclick={() => envoyer(c.action, undefined, c.id, c.allume == null ? undefined : () => liste.find((x) => x.id === c.id)?.mot ?? '')}>
        <Icone nom={c.icone} />
        <span class="texte"><b>{c.nom}</b><small class={retour ? (retour.ok ? 'c-ton-ok' : 'c-ton-attention') : ''}>{retour ? retour.texte : c.mot}</small></span>
        {#if c.allume != null && !c.sensUnique}<span class={['c-inter', { allume: c.allume }]}></span>{/if}
      </button>
    {/each}
  </div>
</Tuile>

<style>
  .grille { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 1fr; gap: var(--e-2); min-height: 0; }
  .grille > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  .texte { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
  .texte b { font-size: var(--t-legende); font-weight: 600; white-space: nowrap; }
  .texte small { font-size: var(--t-mini); color: var(--c-texte-doux); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
