<script lang="ts">
  // Bandeau d'alerte du second écran. `role="status"` : lu par un lecteur d'écran sans voler le focus.
  import type { Snippet } from 'svelte';

  let { ton = 'accent', children }: { ton?: 'accent' | 'danger'; children: Snippet } = $props();
</script>

<div class="alerte {ton}" role="status">{@render children()}</div>

<style>
  .alerte {
    padding: var(--e-3) 14px;
    border-radius: var(--r-moyen);
    font-size: var(--t-corps);
    font-weight: 600;
    border: 1px solid var(--c-accent);
    background: var(--c-accent-fond);
    color: var(--c-accent-texte);
  }
  .danger { border-color: var(--c-danger); background: var(--c-danger-fond); color: var(--c-danger-texte); }
</style>
