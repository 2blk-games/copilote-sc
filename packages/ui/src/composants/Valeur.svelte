<script lang="ts">
  // Grand chiffre d'une tuile, lisible à un mètre : étroit, serré, à chasse fixe (la valeur ne « danse » pas).
  import type { Ton } from '../types';

  let { valeur, ton = 'neutre', taille = 'grand' }: { valeur: string; ton?: Ton; taille?: 'cadran' | 'grand' | 'moyen' } = $props();
</script>

<span class="valeur {ton} {taille}">{valeur}</span>

<style>
  .valeur {
    font-family: var(--police-chiffres);
    font-stretch: var(--etroit);
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.012em;
    font-variant-numeric: tabular-nums;
    color: var(--c-texte-fort);
  }
  .cadran { font-size: var(--t-cadran); }
  .grand { font-size: var(--t-chiffre); }
  .moyen { font-size: var(--t-chiffre-moyen); letter-spacing: 0; }
  .accent, .info { color: var(--c-accent); }
  .ok { color: var(--c-ok); }
  .attention { color: var(--c-attention); }
  .danger { color: var(--c-danger); }
</style>
