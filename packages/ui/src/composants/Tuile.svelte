<script lang="ts">
  // Plaque de base : un titre en casse normale, puis le contenu. Pas de bordure : la plaque
  // se détache du fond par son dégradé et son ombre.
  // `ton="voix"` : la plaque où le copilote parle (vert-de-gris, coin en bulle).
  import type { Snippet } from 'svelte';

  let { etiquette, ton = 'neutre', children }: { etiquette?: string; ton?: 'neutre' | 'voix' | 'alerte'; children: Snippet } = $props();
</script>

<section class="tuile {ton}">
  {#if etiquette}
    <h2 class="etiquette">
      {#if ton === 'voix'}<span class="onde" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>{/if}
      {etiquette}
    </h2>
  {/if}
  {@render children()}
</section>

<style>
  .tuile {
    background: var(--plaque);
    box-shadow: var(--ombre-plaque);
    border-radius: var(--r-grand);
    padding: 22px 26px 24px;
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
    min-width: 0;
    animation: c-arrivee 480ms var(--courbe) backwards;
  }
  .etiquette {
    display: flex;
    align-items: center;
    gap: var(--e-2);
    margin: 0 0 2px;
    font-size: var(--t-petit);
    font-stretch: 100%;
    font-weight: 500;
    color: var(--c-texte-doux);
  }
  .voix {
    background: linear-gradient(180deg, #223a35, #1a2c28);
    border-radius: var(--r-grand) var(--r-grand) var(--r-grand) 6px;
  }
  .voix .etiquette { color: var(--c-info-texte); }
  .alerte { background: linear-gradient(180deg, #45201a, #331712); }
  .alerte .etiquette { color: var(--c-danger-texte); }
  /* La voix du copilote : cinq barres qui respirent. */
  .onde { display: inline-flex; align-items: center; gap: 3px; height: 16px; }
  .onde i { width: 3px; height: 100%; border-radius: 2px; background: var(--c-info); transform-origin: 50% 50%; animation: c-onde 1.4s ease-in-out infinite; }
  .onde i:nth-child(2) { animation-delay: -0.9s; }
  .onde i:nth-child(3) { animation-delay: -0.3s; }
  .onde i:nth-child(4) { animation-delay: -1.1s; }
  .onde i:nth-child(5) { animation-delay: -0.6s; }
</style>
