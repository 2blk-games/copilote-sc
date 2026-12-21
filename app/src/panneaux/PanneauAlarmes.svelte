<script lang="ts">
  // Bande des voyants du vaisseau : éteints en temps normal, ambre (mineur) ou rouge (majeur).
  // Le libellé change aussi (pas seulement la couleur).
  import { etat } from '../lib/etat.svelte';

  const VOYANTS = [
    ['pwr', 'PWR', 'Énergie'], ['wpn', 'WPN', 'Armes'], ['thr', 'THR', 'Propulseurs'], ['shld', 'SHLD', 'Boucliers'],
    ['cool', 'COOL', 'Refroidissement'], ['qdrv', 'QDRV', 'Quantum'], ['radr', 'RADR', 'Radar'], ['prox', 'PROX', 'Proximité'],
    ['hit', 'HIT', 'Impact'], ['misl', 'MISL', 'Missile'],
  ] as const;
  const a = $derived(etat.alarmes);
</script>

{#if a}
  <ul class="bande" aria-label="Alarmes du vaisseau">
    {#each VOYANTS as [cle, code, nom] (cle)}
      <li class={a[cle]} title={nom}>{code}{#if a[cle] === 'majeur'} !{/if}</li>
    {/each}
  </ul>
{/if}

<style>
  .bande { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(10, 1fr); gap: 6px; }
  li { text-align: center; padding: 8px 0; border-radius: var(--r-petit); border: 1px solid var(--c-trait); font-family: var(--police-chiffres); font-size: var(--t-petit); letter-spacing: 0.06em; color: var(--c-texte-discret); }
  .off { opacity: 0.45; }
  .mineur { border-color: var(--c-accent); color: var(--c-accent-texte); background: var(--c-accent-fond); }
  .majeur { border-color: var(--c-danger); color: var(--c-danger-texte); background: var(--c-danger-fond); font-weight: 700; }
</style>
