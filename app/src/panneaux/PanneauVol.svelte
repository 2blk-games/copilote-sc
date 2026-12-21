<script lang="ts">
  // Instruments de vol : vitesse, altitude, cap, G, carburants, boost, train.
  import { Tuile, Valeur, Jauge, Pastille } from '@copilote/ui';
  import { formatNombre } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const v = $derived(etat.vol);
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  const train = { rentre: 'Train rentré', sortie: 'Train en sortie', sorti: 'Train sorti', rentree: 'Train en rentrée' } as const;
</script>

<Tuile etiquette="Vol">
  {#if v}
    <div class="ligne">
      <div><Valeur valeur={formatNombre(v.vitesseMs)} /><span class="unite">m/s</span></div>
      <div class="droite"><Valeur valeur={String(v.cap).padStart(3, '0') + '°'} taille="moyen" /><span class="unite">cap</span></div>
    </div>
    <dl>
      <dt>Altitude</dt><dd>{v.altitudeM != null ? formatNombre(v.altitudeM) + ' m' : '—'} <span class="doux">(sol {formatNombre(v.altitudeRadarM)} m)</span></dd>
      <dt>Vitesse verticale</dt><dd>{v.vitesseVerticaleMs > 0 ? '+' : ''}{v.vitesseVerticaleMs} m/s</dd>
      <dt>G</dt><dd>{v.g ?? '—'} <span class="doux">(max {v.gMax ?? '—'})</span></dd>
    </dl>
    <div class="jauges">
      <span>Hydrogène {pct(v.hydrogene)}</span><Jauge part={v.hydrogene} nom="Hydrogène" ton={v.hydrogene < 0.2 ? 'danger' : 'info'} />
      {#if v.quantumCarburant != null}
        <span>Quantum {pct(v.quantumCarburant)}</span><Jauge part={v.quantumCarburant} nom="Carburant quantum" ton={v.quantumCarburant < 0.2 ? 'danger' : 'info'} />
      {/if}
      <span>Boost {pct(v.boostReserves)}</span><Jauge part={v.boostReserves} nom="Réserve de boost" ton={v.boostCritique ? 'danger' : 'accent'} />
    </div>
    <div class="pastilles">
      {#if v.atterri}<Pastille ton="ok">Posé</Pastille>{/if}
      {#if v.train}<Pastille ton={v.train === 'sorti' ? 'accent' : 'neutre'}>{train[v.train]}</Pastille>{/if}
      {#if v.decouple}<Pastille ton="accent">Découplé</Pastille>{/if}
      {#if v.croisiere}<Pastille ton="info">Croisière</Pastille>{/if}
      {#if v.boostEngage}<Pastille ton="accent">Boost</Pastille>{/if}
    </div>
  {:else}
    <span class="doux">Pas aux commandes d'un vaisseau.</span>
  {/if}
</Tuile>

<style>
  .ligne { display: flex; justify-content: space-between; align-items: baseline; gap: var(--e-3); }
  .droite { text-align: right; }
  .unite { margin-left: 6px; color: var(--c-texte-doux); font-size: var(--t-corps); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 2px var(--e-3); margin: var(--e-2) 0; font-size: var(--t-corps); }
  dt { color: var(--c-texte-doux); }
  dd { margin: 0; font-variant-numeric: tabular-nums; }
  .jauges { display: grid; grid-template-columns: 9.5em 1fr; align-items: center; gap: 6px var(--e-3); font-size: var(--t-petit); color: var(--c-texte-doux); }
  .pastilles { display: flex; flex-wrap: wrap; gap: var(--e-2); margin-top: var(--e-2); }
  .doux { color: var(--c-texte-discret); }
</style>
