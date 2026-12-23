<script lang="ts">
  // Leurres et brouilleurs : ce qu'il reste, et un bouton pour en larguer. Le bouton envoie l'action
  // du jeu seulement sur l'appui du joueur, verrou des actions ouvert (licence du SDK).
  import { Tuile } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { commande, envoyer, proposee, suivreActions, RACCOURCIS } from '../lib/commande.svelte';

  $effect(suivreActions);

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
    {const retour = $derived(commande.retours[g.action])}
    <Tuile etiquette={g.nom} icone={g.icone}>
      {#if n != null}
        <div class="ligne">
          <span class={['c-n2', { 'c-ton-danger': n === 0 }]}>{n}</span>
          <button type="button" class={['petit', { danger: missile && n > 0 && g.genre === 'leurre' }]} disabled={!proposee(g.action) || n === 0}
            title={!proposee(g.action) ? "Le jeu ne propose pas cette action pour l'instant." : commande.deverrouille ? '' : 'Ouvre le verrou des commandes pour larguer.'}
            onclick={() => envoyer(g.action)}>Larguer</button>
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
  button { text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }
</style>
