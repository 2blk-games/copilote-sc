<script lang="ts">
  // Un picto au trait. `nom` : une clé de ICONES ; `trace` : un tracé libre dans la même case de 16 × 16.
  import { ICONES, type NomIcone } from '../icones';

  let { nom, trace, taille = 16 }: { nom?: NomIcone; trace?: string; taille?: number } = $props();
</script>

<svg class="c-icone" width={taille} height={taille} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={trace ?? (nom ? ICONES[nom] : '')} /></svg>

<style>
  svg { flex: none; display: block; }
</style>
