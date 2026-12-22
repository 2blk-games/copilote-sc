<script lang="ts">
  // Bande des voyants du vaisseau : éteints en temps normal, laiton (mineur) ou vermillon (majeur).
  // Le libellé change aussi (pas seulement la couleur).
  import { etat } from '../lib/etat.svelte';

  const VOYANTS = [
    ['pwr', 'Énergie'], ['wpn', 'Armes'], ['thr', 'Propulseurs'], ['shld', 'Boucliers'],
    ['cool', 'Refroidissement'], ['qdrv', 'Quantum'], ['radr', 'Radar'], ['prox', 'Proximité'],
    ['hit', 'Impact'], ['misl', 'Missile'],
  ] as const;
  const a = $derived(etat.alarmes);
  const SUITE = { normal: '', off: ', éteint', mineur: ', alerte', majeur: ', alerte grave' } as const;
</script>

{#if a}
  <ul class="bande" aria-label="Alarmes du vaisseau">
    {#each VOYANTS as [cle, nom] (cle)}
      <li class={a[cle]} aria-label={nom + SUITE[a[cle]]}><i aria-hidden="true"></i>{nom}{#if a[cle] === 'majeur'} !{/if}</li>
    {/each}
  </ul>
{/if}

<style>
  .bande { list-style: none; margin: 0; padding: 8px; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; border-radius: var(--r-pilule); background: rgba(241, 232, 216, 0.04); animation: c-arrivee 480ms var(--courbe) backwards; }
  li { display: inline-flex; align-items: center; gap: 7px; padding: 6px 14px 6px 11px; border-radius: var(--r-pilule); font-size: var(--t-legende); font-weight: 500; color: var(--c-texte-doux); transition: background 250ms, color 250ms; }
  i { width: 8px; height: 8px; border-radius: 50%; background: var(--c-texte-discret); opacity: 0.5; transition: background 250ms; }
  .off { opacity: 0.5; }
  .mineur { background: var(--c-accent-fond); color: var(--c-accent-texte); }
  .mineur i { background: var(--c-accent); opacity: 1; }
  .majeur { background: var(--c-danger); color: #2a0c06; font-weight: 700; }
  .majeur i { background: #2a0c06; opacity: 1; border-radius: 2px; }
</style>
