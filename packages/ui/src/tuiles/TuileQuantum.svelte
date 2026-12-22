<script lang="ts">
  import Tuile from '../composants/Tuile.svelte';
  import Valeur from '../composants/Valeur.svelte';
  import { formatDistance, formatDuree } from '../format';
  import type { Quantum } from '../types';

  let { quantum }: { quantum: Quantum | null } = $props();
  const libelles: Record<Quantum['etat'], string> = {
    off: 'Moteur quantum coupé',
    pret: 'Prêt',
    alignement: 'Alignement',
    voyage: 'En voyage',
    refroidissement: 'Refroidissement'
  };
</script>

<Tuile etiquette="Quantum" icone="quantum">
  {#if quantum && quantum.etat === 'voyage' && quantum.etaS != null}
    <Valeur valeur={formatDuree(quantum.etaS)} ton="info" />
  {:else if quantum}
    <span class="etat">{libelles[quantum.etat]}</span>
  {:else}
    <span class="vide">Pas de vaisseau</span>
  {/if}
  {#if quantum && quantum.etat !== 'voyage' && quantum.etat !== 'off' && (quantum.armement != null || quantum.calibrage != null)}
    <div class="preparation">
      {#each [['Lancement', quantum.armement], ['Calibrage', quantum.calibrage]] as [nom, part] (nom)}
        {#if part != null}
          <span>{nom}</span>
          <span class="barre" role="meter" aria-label={String(nom)} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(Number(part) * 100)}><i style:width="{Math.round(Number(part) * 100)}%"></i></span>
          <b>{Math.round(Number(part) * 100)} %</b>
        {/if}
      {/each}
    </div>
  {/if}
  {#if quantum?.destination}
    <span class="sous">vers {quantum.destination}{quantum.distanceM != null ? `, ${formatDistance(quantum.distanceM)}` : ''}</span>
  {/if}
</Tuile>

<style>
  .etat { font-family: var(--police-titre); font-stretch: var(--etroit); font-size: var(--t-chiffre-moyen); font-weight: 650; line-height: 1; color: var(--c-texte-fort); }
  .sous { font-size: var(--t-petit); color: var(--c-texte-doux); }
  .vide { font-size: var(--t-petit); color: var(--c-texte-discret); }
  .preparation { display: grid; grid-template-columns: auto 1fr 3.2em; align-items: center; gap: 6px var(--e-3); margin-top: var(--e-2); font-size: var(--t-legende); color: var(--c-texte-doux); }
  .preparation b { text-align: right; font-weight: 550; font-variant-numeric: tabular-nums; color: var(--c-texte); }
  .barre { height: 5px; border-radius: 3px; background: rgba(140, 185, 255, 0.13); overflow: hidden; }
  .barre i { display: block; height: 100%; border-radius: 3px; background: var(--c-info); transition: width 300ms var(--courbe); }
</style>
