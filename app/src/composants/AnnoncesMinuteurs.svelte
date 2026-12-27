<script lang="ts">
  // Les bulles du bas : un minuteur arrivé à sa fin, une dernière minute gardée. Elles restent jusqu'à ce qu'on les ferme.
  import { Icone } from '@copilote/ui';
  import { ouvrirPerte, pertes } from '../lib/pertes.svelte';
  import { annonces, fermerAnnonce } from '../lib/session.svelte';
</script>

{#if annonces.liste.length || pertes.neuve}
  <aside class="annonces" role="status" aria-live="polite">
    {#if pertes.neuve}
      {const ts = pertes.neuve}
      <div class="annonce">
        <Icone nom="alerte" />
        <span>Ta dernière minute est gardée.</span>
        <button type="button" class="petit" onclick={() => ouvrirPerte(ts)}>Revoir</button>
        <button type="button" class="petit" onclick={() => (pertes.neuve = null)}>Fermer</button>
      </div>
    {/if}
    {#each annonces.liste as a (a.id)}
      <div class="annonce">
        <Icone nom="horloge" />
        <span>{a.phrase}</span>
        <button type="button" class="petit" onclick={() => fermerAnnonce(a.id)}>Vu</button>
      </div>
    {/each}
  </aside>
{/if}

<style>
  /* En bas au milieu : ni les boutons du haut, ni la bulle de mise à jour (en bas à droite). */
  .annonces { position: fixed; left: 50%; bottom: 54px; transform: translateX(-50%); z-index: 40; display: flex; flex-direction: column; gap: var(--e-2); width: 360px; }
  .annonce {
    display: flex; align-items: center; gap: var(--e-3); padding: 10px 12px 10px 14px;
    border: 1px solid rgba(111, 227, 176, 0.5); border-radius: var(--r-grand);
    background: var(--c-opaque); box-shadow: 0 12px 40px rgb(0 0 0 / 45%); color: var(--c-texte-fort);
  }
  .annonce :global(svg) { color: var(--c-ok); }
  span { flex: 1; min-width: 0; }
</style>
