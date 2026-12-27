<script lang="ts">
  // La mission suivie. Quand elle a un objectif en cours, c'est le copilote qui parle :
  // la tuile prend le trait du copilote (« Prochaine étape ») et l'objectif est la phrase principale.
  import Tuile from '../composants/Tuile.svelte';
  import Jauge from '../composants/Jauge.svelte';
  import { formatDuree, part } from '../format';
  import type { Mission } from '../types';

  // `maintenant` (ms) est fourni par l'app : la tuile ne lance aucune horloge elle-même.
  // `onfiche` : ouvre la fiche de la mission (étapes d'avance, objets, lieux) ; sans elle, pas de bouton.
  let { mission, maintenant, onfiche }: { mission: Mission | null; maintenant: number; onfiche?: () => void } = $props();
  const reste = $derived(mission?.finLe != null ? (mission.finLe - maintenant) / 1000 : null);
</script>

{#snippet voir()}{#if onfiche}<button type="button" class="petit fiche" onclick={onfiche}>Voir toutes les étapes</button>{/if}{/snippet}

{#if mission?.objectif}
  <Tuile etiquette="Prochaine étape" icone="copilote" ton="voix">
    <span class="phrase">{mission.objectif}</span>
    <span class="sous">{mission.titre}{mission.total > 0 ? `, étape ${Math.min(mission.faits + 1, mission.total)} sur ${mission.total}` : ''}</span>
    {#if mission.total > 0}<Jauge part={part(mission.faits, mission.total)} nom="Avancement de la mission" />{/if}
    {#if reste != null}
      <span class="echeance">{reste > 0 ? `Échéance dans ${formatDuree(reste)}` : 'Échéance dépassée'}</span>
    {/if}
    {@render voir()}
  </Tuile>
{:else}
  <Tuile etiquette="Mission suivie" icone="contrat">
    {#if mission}
      <span class="titre">{mission.titre}</span>
      {#if mission.total > 0}<Jauge part={part(mission.faits, mission.total)} nom="Avancement de la mission" />{/if}
      {#if reste != null}
        <span class="echeance">{reste > 0 ? `Échéance dans ${formatDuree(reste)}` : 'Échéance dépassée'}</span>
      {/if}
      {@render voir()}
    {:else}
      <span class="vide">Aucune mission suivie. Suis-en une dans le mobiGlas, elle s'affiche ici.</span>
    {/if}
  </Tuile>
{/if}

<style>
  .fiche { align-self: flex-start; }
  .phrase { font-family: var(--police-titre); font-stretch: var(--etroit); font-size: 1.375rem; font-weight: 600; line-height: 1.15; color: var(--c-texte-fort); }
  .titre { font-family: var(--police-titre); font-stretch: var(--etroit); font-size: 1.375rem; font-weight: 600; line-height: 1.15; color: var(--c-texte-fort); }
  .sous { font-size: var(--t-petit); color: var(--c-info-texte); margin-bottom: var(--e-1); }
  .echeance { font-size: var(--t-petit); color: var(--c-attention-texte); }
  .vide { font-size: var(--t-petit); color: var(--c-texte-discret); }
</style>
