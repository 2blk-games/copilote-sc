<script lang="ts">
  // Bandeau d'alerte. `role="status"` : lu par un lecteur d'écran sans voler le focus.
  import type { Snippet } from 'svelte';
  import Icone from './Icone.svelte';

  let { ton = 'attention', children }: { ton?: 'attention' | 'accent' | 'danger'; children: Snippet } = $props();
</script>

<div class="alerte {ton}" role="status"><Icone nom="alerte" taille={18} /><div>{@render children()}</div></div>

<style>
  .alerte {
    display: flex;
    align-items: flex-start;
    gap: var(--e-3);
    padding: 11px 16px;
    border-radius: var(--r-grand);
    border: 1px solid rgba(255, 195, 90, 0.45);
    border-left-width: 3px;
    font-size: var(--t-petit);
    background: var(--c-attention-fond);
    color: var(--c-attention-texte);
  }
  .alerte :global(svg) { margin-top: 1px; color: var(--c-attention); }
  .accent { border-color: rgba(var(--rvb-accent), 0.45); background: var(--c-accent-fond); color: var(--c-accent-texte); }
  .accent :global(svg) { color: var(--c-accent); }
  .danger { border-color: var(--c-danger); background: var(--c-danger-fond); color: var(--c-danger-texte); }
  .danger :global(svg) { color: var(--c-danger); }
</style>
