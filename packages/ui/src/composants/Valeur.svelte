<script lang="ts">
  // Grand chiffre d'une plaque, lisible à un mètre : étroit, serré, à chasse fixe (la valeur ne « danse » pas).
  import type { Ton } from '../types';

  let { valeur, ton = 'neutre', taille = 'grand' }: { valeur: string; ton?: Ton; taille?: 'cadran' | 'grand' | 'moyen' } = $props();
</script>

<span class="valeur {ton} {taille}">{valeur}</span>

<style>
  .valeur {
    font-family: var(--police-chiffres);
    font-stretch: var(--etroit);
    font-weight: 650;
    line-height: 0.95;
    letter-spacing: -0.01em;
    font-variant-numeric: tabular-nums;
    color: var(--c-texte-fort);
  }
  .cadran { font-size: var(--t-cadran); font-weight: 700; }
  .grand { font-size: var(--t-chiffre); }
  .moyen { font-size: var(--t-chiffre-moyen); }
  .accent { color: var(--c-accent); }
  .info { color: var(--c-info); }
  .ok { color: var(--c-ok); }
  .danger { color: var(--c-danger); }
</style>
