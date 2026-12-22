<script lang="ts">
  // Barre de progression. `part` va de 0 à 1. La barre glisse vers sa nouvelle valeur.
  import type { Ton } from '../types';

  let { part, ton = 'info', nom }: { part: number; ton?: Ton; nom: string } = $props();
  const pourcent = $derived(Math.round(Math.min(1, Math.max(0, part)) * 100));
</script>

<div class="jauge" role="progressbar" aria-label={nom} aria-valuemin="0" aria-valuemax="100" aria-valuenow={pourcent}>
  <div class="c-jauge-rempli {ton}" style:width="{pourcent}%"></div>
</div>

<style>
  .jauge { height: 8px; border-radius: 4px; background: var(--c-creux); box-shadow: inset 0 0 0 1px var(--c-trait); overflow: hidden; }
  .c-jauge-rempli { height: 100%; border-radius: 4px; background: var(--c-info); transition: width var(--duree) var(--courbe), background 200ms; }
  .accent { background: var(--c-accent); }
  .ok { background: var(--c-ok); }
  .danger { background: var(--c-danger); }
  .neutre { background: var(--c-texte-discret); }
</style>
