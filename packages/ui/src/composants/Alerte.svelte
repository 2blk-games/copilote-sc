<script lang="ts">
  // Bandeau d'alerte. `role="status"` : lu par un lecteur d'écran sans voler le focus.
  import type { Snippet } from 'svelte';

  let { ton = 'accent', children }: { ton?: 'accent' | 'danger'; children: Snippet } = $props();
</script>

<div class="alerte {ton}" role="status"><span class="repere" aria-hidden="true"></span><div>{@render children()}</div></div>

<style>
  .alerte {
    display: flex;
    align-items: flex-start;
    gap: var(--e-3);
    padding: 14px 20px;
    border-radius: var(--r-grand);
    font-size: var(--t-corps);
    font-weight: 500;
    background: var(--c-accent-fond);
    color: var(--c-accent-texte);
  }
  .repere { flex: none; width: 10px; height: 10px; margin-top: 7px; border-radius: 50%; background: var(--c-accent); box-shadow: 0 0 0 5px rgba(233, 172, 76, 0.18); }
  .danger { background: var(--c-danger-fond); color: var(--c-danger-texte); }
  .danger .repere { background: var(--c-danger); border-radius: 2px; box-shadow: 0 0 0 5px rgba(244, 96, 74, 0.18); }
</style>
