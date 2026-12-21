<script lang="ts">
  // Petite étiquette d'état : juridiction, armistice, « Terminée »…
  import type { Snippet } from 'svelte';
  import type { Ton } from '../types';

  let { ton = 'neutre', children }: { ton?: Ton; children: Snippet } = $props();
</script>

<span class="pastille {ton}">{@render children()}</span>

<style>
  .pastille {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border-radius: var(--r-pilule);
    border: 1px solid var(--c-trait-fort);
    color: var(--c-texte);
    font-size: var(--t-legende);
    font-weight: 600;
    white-space: nowrap;
  }
  .accent { border-color: var(--c-accent); color: var(--c-accent); }
  .info { border-color: var(--c-info); color: var(--c-info-texte); }
  .ok { border-color: var(--c-ok); color: var(--c-ok-texte); }
  .danger { border-color: var(--c-danger); color: var(--c-danger-texte); }
</style>
