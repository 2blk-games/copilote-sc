<script lang="ts">
  // Vitaux et environnement du personnage.
  import { Tuile, Jauge, Pastille } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const p = $derived(etat.pied);
  const lignes = $derived(
    p
      ? ([
          ['Santé', p.sante],
          ['Oxygène', p.oxygene],
          ['Faim', p.faim],
          ['Soif', p.soif],
        ] as const).filter(([, v]) => v != null) as unknown as [string, number][]
      : [],
  );
  const ton = (x: number) => (x < 0.25 ? 'danger' : x < 0.5 ? 'accent' : 'ok');
  const IVRESSE = ['', 'Éméché', 'Ivre', 'Overdose'];
</script>

<Tuile etiquette="Vitaux">
  {#if p}
    <div class="jauges">
      {#each lignes as [nom, v] (nom)}
        <span>{nom}</span><Jauge part={v} {nom} ton={ton(v)} /><span class="chiffre">{Math.round(v * 100)} %</span>
      {/each}
    </div>
    <div class="infos">
      <span>{p.poulsBpm} bpm</span>
      {#if p.temperatureC != null}<span>Corps {p.temperatureC} °C</span>{/if}
      <span>Dehors {p.exterieurC} °C</span>
      <span>Gravité {p.graviteG} G</span>
    </div>
    <div class="pastilles">
      <Pastille ton={p.respirable ? 'ok' : 'accent'}>{p.respirable ? 'Air respirable' : 'Casque obligatoire'}</Pastille>
      {#if p.radiation >= 1}<Pastille ton="danger">Radiations {p.radiation}</Pastille>{/if}
      {#if p.intoxication > 0}<Pastille ton="danger">{IVRESSE[p.intoxication] ?? 'Intoxiqué'}</Pastille>{/if}
    </div>
  {:else}
    <span class="doux">Vitaux disponibles avec la télémétrie.</span>
  {/if}
</Tuile>

<style>
  .jauges { display: grid; grid-template-columns: 6em 1fr 3.5em; align-items: center; gap: 8px var(--e-3); font-size: var(--t-corps); }
  .chiffre { text-align: right; font-variant-numeric: tabular-nums; }
  .infos { display: flex; flex-wrap: wrap; gap: 4px 16px; color: var(--c-texte-doux); margin-top: var(--e-2); }
  .pastilles { display: flex; flex-wrap: wrap; gap: var(--e-2); margin-top: var(--e-2); }
  .doux { color: var(--c-texte-discret); }
</style>
