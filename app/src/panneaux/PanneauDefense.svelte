<script lang="ts">
  // Leurres et brouilleurs : ce qu'il reste, et la commande du joueur pour en larguer. En 5.0 le jeu ne
  // laisse pas les applications les larguer ; si un patch l'ouvre, le bouton « Larguer » revient, et
  // n'envoie l'action que sur l'appui du joueur, verrou des actions ouvert (licence du SDK).
  import { Tuile } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { commande, envoyer, proposee, suivreActions, RACCOURCIS } from '../lib/commande.svelte';
  import { raisonRefus, suivreTouches, toucheJeu } from '../lib/touchesJeu.svelte';

  $effect(suivreActions);
  $effect(suivreTouches);

  const GENRES = [
    { genre: 'leurre', nom: 'Leurres', icone: 'leurre', action: RACCOURCIS.defense.leurre },
    { genre: 'brouillage', nom: 'Brouilleurs', icone: 'brouilleur', action: RACCOURCIS.defense.brouillage },
  ] as const;
  const stock = (genre: string) => etat.armes?.leurres.find((l) => l.genre === genre)?.quantite ?? null;
  const missile = $derived(etat.alarmes?.misl === 'majeur');
</script>

<div class="paire">
  {#each GENRES as g (g.genre)}
    {const n = $derived(stock(g.genre))}
    {const touche = $derived(toucheJeu(g.action))}
    {const retour = $derived(commande.retours[g.action])}
    <Tuile etiquette={g.nom} icone={g.icone}>
      {#if n != null}
        <div class="ligne">
          <span class={['c-n2', { 'c-ton-danger': n === 0 }]}>{n}</span>
          {#if proposee(g.action)}
            <button type="button" class={['petit', { danger: missile && n > 0 && g.genre === 'leurre' }]} disabled={n === 0}
              title={commande.deverrouille ? '' : 'Ouvre le verrou des commandes pour larguer.'} onclick={() => envoyer(g.action)}>Larguer</button>
          {:else if touche}
            <span class={['touche', { danger: missile && n > 0 && g.genre === 'leurre' }]} title="Larguer : {touche.long}. {raisonRefus()}">{touche.court}</span>
          {/if}
        </div>
        <span class={['c-mot', retour ? (retour.ok ? 'c-ton-ok' : 'c-ton-attention') : n === 0 ? 'c-ton-danger' : '']}>{retour ? retour.texte : n === 0 ? 'Vide' : 'En réserve'}</span>
      {:else}
        <span class="c-vide">{etat.armes ? 'Aucun à bord.' : 'Non transmis.'}</span>
      {/if}
    </Tuile>
  {/each}
</div>

<style>
  .paire { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e-3); }
  .ligne { display: flex; align-items: center; justify-content: space-between; gap: var(--e-2); }
  .touche { min-width: 0; padding: 2px 8px; border-radius: var(--r-petit); box-shadow: inset 0 0 0 1px var(--c-trait-fort); font-size: var(--t-mini); font-weight: 600; color: var(--c-texte-fort); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .touche.danger { box-shadow: inset 0 0 0 1px var(--c-danger); color: var(--c-danger); }
  button { text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }
</style>
