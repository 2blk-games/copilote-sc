<script lang="ts">
  // Carte de base du second écran : une étiquette en capitales, puis le contenu.
  import type { Snippet } from 'svelte';

  let { etiquette, children }: { etiquette?: string; children: Snippet } = $props();
</script>

<section class="tuile">
  {#if etiquette}<span class="etiquette">{etiquette}</span>{/if}
  {@render children()}
</section>

<style>
  .tuile {
    background: var(--c-surface);
    border: 1px solid var(--c-trait);
    border-radius: var(--r-grand);
    padding: var(--e-5) 26px;
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
    min-width: 0;
  }
  .etiquette {
    font-size: var(--t-legende);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--c-texte-discret);
  }
</style>
