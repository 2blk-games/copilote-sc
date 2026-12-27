<script lang="ts">
  // Petite étiquette d'état : juridiction, armistice, « Terminée »… Un cadre fin, un point de couleur.
  import type { Snippet } from 'svelte';
  import type { Ton } from '../types';

  let { ton = 'neutre', children }: { ton?: Ton; children: Snippet } = $props();
</script>

<span class="pastille {ton}">{@render children()}</span>

<style>
  .pastille {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 24px;
    padding: 0 9px;
    border-radius: var(--r-petit);
    box-shadow: inset 0 0 0 1px var(--c-trait);
    color: var(--c-texte);
    font-size: var(--t-mini);
    font-weight: 500;
    white-space: nowrap;
  }
  .pastille::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--c-texte-discret); flex: none; }
  .accent, .info { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.4); color: var(--c-accent-texte); }
  .accent::before, .info::before { background: var(--c-accent); }
  .ok { background: var(--c-ok-fond); box-shadow: inset 0 0 0 1px rgba(111, 227, 176, 0.4); color: var(--c-ok-texte); }
  .ok::before { background: var(--c-ok); }
  .attention { background: var(--c-attention-fond); box-shadow: inset 0 0 0 1px rgba(255, 195, 90, 0.45); color: var(--c-attention-texte); }
  .attention::before { background: var(--c-attention); border-radius: 1px; }
  .danger { background: var(--c-danger-fond); box-shadow: inset 0 0 0 1px rgba(255, 107, 132, 0.5); color: var(--c-danger-texte); }
  .danger::before { background: var(--c-danger); border-radius: 1px; }
</style>
