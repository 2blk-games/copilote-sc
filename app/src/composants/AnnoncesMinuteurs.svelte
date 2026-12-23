<script lang="ts">
  // La bulle qui dit qu'un minuteur est arrivé à sa fin. Elle reste jusqu'à ce qu'on la ferme.
  import { Icone } from '@copilote/ui';
  import { annonces, fermerAnnonce } from '../lib/session.svelte';
</script>

{#if annonces.liste.length}
  <aside class="annonces" role="status" aria-live="polite">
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
  .annonces { position: fixed; right: 20px; top: 64px; z-index: 40; display: flex; flex-direction: column; gap: var(--e-2); width: 360px; }
  .annonce {
    display: flex; align-items: center; gap: var(--e-3); padding: 10px 12px 10px 14px;
    border: 1px solid rgba(111, 227, 176, 0.5); border-radius: var(--r-grand);
    background: var(--c-opaque); box-shadow: 0 12px 40px rgb(0 0 0 / 45%); color: var(--c-texte-fort);
    animation: c-arrivee 280ms var(--courbe);
  }
  .annonce :global(svg) { color: var(--c-ok); }
  span { flex: 1; min-width: 0; }
</style>
