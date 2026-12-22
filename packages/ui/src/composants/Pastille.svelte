<script lang="ts">
  // Petite étiquette d'état : juridiction, armistice, « Terminée »… Un point de couleur et un fond teinté,
  // pas de bordure.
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
    padding: 4px 12px 4px 10px;
    border-radius: var(--r-pilule);
    background: rgba(241, 232, 216, 0.07);
    color: var(--c-texte);
    font-size: var(--t-legende);
    font-weight: 550;
    white-space: nowrap;
  }
  .pastille::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--c-texte-discret); flex: none; }
  .accent { background: var(--c-accent-fond); color: var(--c-accent-texte); }
  .accent::before { background: var(--c-accent); }
  .info { background: var(--c-info-fond); color: var(--c-info-texte); }
  .info::before { background: var(--c-info); }
  .ok { background: var(--c-ok-fond); color: var(--c-ok-texte); }
  .ok::before { background: var(--c-ok); }
  .danger { background: var(--c-danger-fond); color: var(--c-danger-texte); }
  .danger::before { background: var(--c-danger); border-radius: 2px; }
</style>
