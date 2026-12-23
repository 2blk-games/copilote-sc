<script lang="ts">
  // Barre de progression. `part` va de 0 à 1. La barre glisse vers sa nouvelle valeur,
  // son bout est marqué d'un trait blanc. `graduee` : douze repères au-dessus.
  import type { Ton } from '../types';

  let { part, ton = 'info', nom, graduee = false }: { part: number; ton?: Ton; nom: string; graduee?: boolean } = $props();
  const pourcent = $derived(Math.round(Math.min(1, Math.max(0, part)) * 100));
</script>

<div class={['c-barre', ton, { graduee }]} role="progressbar" aria-label={nom} aria-valuemin="0" aria-valuemax="100" aria-valuenow={pourcent} style:--p={pourcent}><i></i></div>
