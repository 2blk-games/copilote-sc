<script lang="ts">
  // Grand chiffre d'une tuile, lisible à un mètre. Chiffres à chasse fixe : la valeur ne « danse » pas.
  import type { Ton } from '../types';

  let { valeur, ton = 'neutre', taille = 'grand' }: { valeur: string; ton?: Ton; taille?: 'grand' | 'moyen' } = $props();
</script>

<span class="valeur {ton} {taille}">{valeur}</span>

<style>
  .valeur {
    font-family: var(--police-chiffres);
    font-weight: 600;
    line-height: 1.05;
    font-variant-numeric: tabular-nums;
    color: var(--c-texte-fort);
  }
  .grand { font-size: var(--t-chiffre); }
  .moyen { font-size: var(--t-chiffre-moyen); }
  .accent { color: var(--c-accent); }
  .info { color: var(--c-info); }
  .ok { color: var(--c-ok-texte); }
  .danger { color: var(--c-danger-texte); }
</style>
