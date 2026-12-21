<script lang="ts">
  import Tuile from '../composants/Tuile.svelte';
  import Jauge from '../composants/Jauge.svelte';
  import { formatDuree, part } from '../format';
  import type { Mission } from '../types';

  // `maintenant` (ms) est fourni par l'app : la tuile ne lance aucune horloge elle-même.
  let { mission, maintenant }: { mission: Mission | null; maintenant: number } = $props();
  const reste = $derived(mission?.finLe != null ? (mission.finLe - maintenant) / 1000 : null);
</script>

<Tuile etiquette="Mission suivie">
  {#if mission}
    <span class="titre">{mission.titre}</span>
    {#if mission.objectif}
      <span class="sous">{mission.total > 0 ? `Objectif ${mission.faits} sur ${mission.total} : ` : ''}{mission.objectif}</span>
    {/if}
    {#if mission.total > 0}<Jauge part={part(mission.faits, mission.total)} nom="Avancement de la mission" />{/if}
    {#if reste != null}
      <span class="echeance">{reste > 0 ? `Échéance dans ${formatDuree(reste)}` : 'Échéance dépassée'}</span>
    {/if}
  {:else}
    <span class="vide">Aucune mission suivie</span>
  {/if}
</Tuile>

<style>
  .titre { font-size: 1.375rem; font-weight: 600; line-height: 1.2; color: var(--c-texte-fort); }
  .sous { font-size: var(--t-corps); color: var(--c-texte-doux); }
  .echeance { font-size: var(--t-corps); color: var(--c-accent); }
  .vide { font-size: var(--t-corps); color: var(--c-texte-discret); }
</style>
