<script lang="ts">
  // Instruments de vol : vitesse, altitude, cap, G, carburants, boost, train.
  import { Tuile, Valeur, Jauge, Pastille } from '@copilote/ui';
  import { formatNombre } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const v = $derived(etat.vol);
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  const train = { rentre: 'Train rentré', sortie: 'Train en sortie', sorti: 'Train sorti', rentree: 'Train en rentrée' } as const;
</script>

<Tuile etiquette="Instruments de vol">
  {#if v}
    <div class="ligne">
      <div><Valeur valeur={formatNombre(v.vitesseMs)} /><span class="unite">m/s</span></div>
      <div class="cap" aria-label="Cap {v.cap} degrés">
        <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true">
          <circle cx="24" cy="24" r="22" />
          <path d="M24 6l5 18-5-4-5 4z" style:transform="rotate({v.cap}deg)" />
        </svg>
        <span><b>{String(v.cap).padStart(3, '0')}°</b><small>cap</small></span>
      </div>
    </div>
    <dl>
      <div><dt>Altitude</dt><dd>{v.altitudeM != null ? formatNombre(v.altitudeM) + ' m' : '—'}</dd></div>
      <div><dt>Sol</dt><dd>{formatNombre(v.altitudeRadarM)} m</dd></div>
      <div><dt>Montée</dt><dd>{v.vitesseVerticaleMs > 0 ? '+' : ''}{v.vitesseVerticaleMs} m/s</dd></div>
      <div><dt>G</dt><dd>{v.g ?? '—'} <span class="doux">max {v.gMax ?? '—'}</span></dd></div>
    </dl>
    <div class="jauges">
      <span>Hydrogène</span><Jauge part={v.hydrogene} nom="Hydrogène" ton={v.hydrogene < 0.2 ? 'danger' : 'info'} /><b>{pct(v.hydrogene)}</b>
      {#if v.quantumCarburant != null}
        <span>Quantum</span><Jauge part={v.quantumCarburant} nom="Carburant quantum" ton={v.quantumCarburant < 0.2 ? 'danger' : 'info'} /><b>{pct(v.quantumCarburant)}</b>
      {/if}
      <span>Boost</span><Jauge part={v.boostReserves} nom="Réserve de boost" ton={v.boostCritique ? 'danger' : 'accent'} /><b>{pct(v.boostReserves)}</b>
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
  .ligne { display: flex; justify-content: space-between; align-items: center; gap: var(--e-3); }
  .unite { margin-left: 8px; color: var(--c-texte-doux); font-size: var(--t-corps); }
  .cap { display: flex; align-items: center; gap: var(--e-2); }
  .cap circle { fill: var(--c-creux); stroke: var(--c-trait-fort); stroke-width: 1; }
  .cap path { fill: var(--c-accent); transform-origin: 24px 24px; transition: transform var(--duree) var(--courbe); }
  .cap span { display: flex; flex-direction: column; line-height: 1; }
  .cap b { font-stretch: var(--etroit); font-size: var(--t-fort); font-weight: 650; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .cap small { color: var(--c-texte-doux); font-size: var(--t-legende); margin-top: 3px; }
  dl { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e-2) var(--e-4); margin: var(--e-3) 0; }
  dl div { display: flex; flex-direction: column; }
  dt { color: var(--c-texte-doux); font-size: var(--t-legende); }
  dd { margin: 0; font-stretch: var(--etroit); font-size: var(--t-titre); font-weight: 600; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .jauges { display: grid; grid-template-columns: auto 1fr 3.2em; align-items: center; gap: 8px var(--e-3); font-size: var(--t-petit); color: var(--c-texte-doux); }
  .jauges b { text-align: right; font-weight: 550; font-variant-numeric: tabular-nums; color: var(--c-texte); }
  .pastilles { display: flex; flex-wrap: wrap; gap: var(--e-2); margin-top: var(--e-3); }
  .doux { color: var(--c-texte-discret); font-weight: 400; font-size: var(--t-petit); }
</style>
