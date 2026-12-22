<script lang="ts">
  // Instruments de vol : le ruban de cap, la vitesse et le variomètre, les altitudes, le facteur de charge,
  // les trois réservoirs en petits cadrans, puis les voyants d'état. Tout vient de `etat.vol`.
  import { untrack } from 'svelte';
  import { Tuile, formatNombre, type Ton } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const v = $derived(etat.vol);
  const pct = (x: number) => Math.round(x * 100);
  const nombre = (x: number, d = 1) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const TRAIN = { rentre: 'Train rentré', sortie: 'Train en sortie', sorti: 'Train sorti', rentree: 'Train en rentrée' } as const;

  // Ruban de cap : une bande graduée qui glisse sous un repère fixe. Le cap est suivi « en continu »
  // (359° puis 0° = 360°) pour que la bande prenne toujours le chemin le plus court.
  const PAS = 3.2; // unités de dessin par degré
  let capContinu = $state(0);
  let saut = $state(false);
  $effect(() => {
    const cap = v?.cap ?? 0;
    untrack(() => {
      let c = cap + Math.round((capContinu - cap) / 360) * 360;
      if (c > 450 || c < -90) {
        // on revient au milieu de la bande, sans glissement visible
        c = ((c % 360) + 360) % 360;
        saut = true;
        requestAnimationFrame(() => (saut = false));
      }
      capContinu = c;
    });
  });
  const POINTS: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'O' };
  const graduations = Array.from({ length: 145 }, (_, i) => {
    const deg = -180 + i * 5;
    const vrai = ((deg % 360) + 360) % 360;
    return { deg, long: vrai % 15 === 0, texte: vrai % 30 === 0 ? POINTS[vrai] ?? String(vrai).padStart(3, '0') : null, cardinal: vrai % 90 === 0 };
  });

  // Variomètre : la barre monte ou descend depuis le milieu. L'échelle se tasse vers les grandes valeurs
  // pour qu'une petite montée se voie autant qu'une chute rapide.
  const vario = $derived(v ? Math.sign(v.vitesseVerticaleMs) * Math.min(1, Math.sqrt(Math.abs(v.vitesseVerticaleMs) / 150)) : 0);
  const charge = $derived(v?.g != null && v.gMax ? Math.min(1, Math.abs(v.g) / v.gMax) : null);

  const reservoirs = $derived(
    v
      ? ([
          ['Hydrogène', v.hydrogene, v.hydrogene < 0.2 ? 'danger' : 'info', null],
          ['Quantum', v.quantumCarburant, (v.quantumCarburant ?? 1) < 0.2 ? 'danger' : 'info', null],
          ['Boost', v.boostReserves, v.boostCritique ? 'danger' : 'accent', v.boostEngage ? 'engagé' : null],
        ] as [string, number | null, Ton, string | null][]).filter((r): r is [string, number, Ton, string | null] => r[1] != null)
      : [],
  );
</script>

<Tuile etiquette="Instruments de vol">
  {#if v}
    <div class="cap" role="img" aria-label="Cap {v.cap} degrés">
      <svg viewBox="0 0 320 46" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g class={{ bande: true, saut }} style:transform="translateX({160 - capContinu * PAS}px)">
          {#each graduations as g (g.deg)}
            <path class={{ long: g.long }} d="M{g.deg * PAS} 46V{g.long ? 33 : 39}" />
            {#if g.texte}<text class={{ cardinal: g.cardinal }} x={g.deg * PAS} y="22">{g.texte}</text>{/if}
          {/each}
        </g>
        <path class="repere" d="M160 46l-5-9h10z" />
      </svg>
      <span class="lecture"><b>{String(Math.round(v.cap) % 360).padStart(3, '0')}°</b></span>
    </div>

    <div class="principal">
      <div class="vitesse">
        <span class="grand">{formatNombre(v.vitesseMs)}</span>
        <span class="unite">m/s</span>
      </div>
      <div class="vario" aria-label="Vitesse verticale {v.vitesseVerticaleMs} mètres par seconde">
        <span class="colonne-vario" aria-hidden="true">
          <i class={{ monte: vario > 0, descend: vario < 0 }} style:height="{Math.abs(vario) * 50}%"></i>
        </span>
        <span class="chiffres">
          <small>Montée</small>
          <b>{v.vitesseVerticaleMs > 0 ? '+' : ''}{formatNombre(v.vitesseVerticaleMs)}<small> m/s</small></b>
        </span>
      </div>
    </div>

    <dl>
      <div><dt>Altitude</dt><dd>{v.altitudeM != null ? formatNombre(v.altitudeM) : '—'}<small> m</small></dd></div>
      <div><dt>Au-dessus du sol</dt><dd>{formatNombre(v.altitudeRadarM)}<small> m</small></dd></div>
      {#if v.g != null}
        <div class="charge">
          <dt>Charge{#if v.gMax != null}<span> limite {nombre(v.gMax)} G</span>{/if}</dt>
          <dd>{nombre(v.g)}<small> G</small></dd>
          <span class="barre" role="meter" aria-label="Facteur de charge" aria-valuemin="0" aria-valuemax={v.gMax ?? 1} aria-valuenow={v.g}>
            <i class={{ fort: (charge ?? 0) > 0.8 }} style:width="{(charge ?? 0) * 100}%"></i>
          </span>
        </div>
      {/if}
    </dl>

    <div class="reservoirs">
      {#each reservoirs as [nom, part, ton, note] (nom)}
        <div class={['reservoir', ton]}>
          <svg viewBox="0 0 60 60" role="meter" aria-label={nom} aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct(part)}>
            <path class="piste" d="M12.4 47.6A25 25 0 1 1 47.6 47.6" />
            <path class="niveau" d="M12.4 47.6A25 25 0 1 1 47.6 47.6" pathLength="100" stroke-dasharray="{Math.max(0.01, part * 100)} 200" />
            <text x="30" y="32">{pct(part)}</text>
            <text class="pc" x="30" y="43">%</text>
          </svg>
          <span>{nom}{#if note}<em>{note}</em>{/if}</span>
        </div>
      {/each}
    </div>

    <div class="voyants">
      <span class={{ allume: v.atterri }}>Posé</span>
      {#if v.train}<span class={{ allume: v.train !== 'rentre', laiton: v.train === 'sortie' || v.train === 'rentree' }}>{TRAIN[v.train]}</span>{/if}
      <span class={{ allume: v.croisiere, info: true }}>Croisière</span>
      <span class={{ allume: v.decouple, laiton: true }}>Découplé</span>
    </div>
  {:else}
    <span class="doux">Pas aux commandes d'un vaisseau.</span>
  {/if}
</Tuile>

<style>
  small { font-size: 0.6em; font-weight: 500; color: var(--c-texte-doux); letter-spacing: 0; }

  /* Ruban de cap */
  .cap { position: relative; margin: 2px calc(var(--e-2) * -1) var(--e-3); border-radius: var(--r-moyen); background: var(--c-creux); overflow: hidden;
    -webkit-mask-image: linear-gradient(90deg, transparent, #000 16%, #000 84%, transparent); mask-image: linear-gradient(90deg, transparent, #000 16%, #000 84%, transparent); }
  .cap svg { display: block; width: 100%; height: 48px; }
  .bande { transition: transform 260ms linear; }
  .bande.saut { transition: none; }
  .bande path { stroke: var(--c-texte-discret); stroke-width: 1; opacity: 0.7; }
  .bande path.long { stroke: var(--c-texte); opacity: 0.9; }
  .bande text { fill: var(--c-texte-doux); font-size: 11px; font-stretch: var(--etroit); font-weight: 600; text-anchor: middle; font-variant-numeric: tabular-nums; }
  .bande text.cardinal { fill: var(--c-accent-texte); font-size: 13px; font-weight: 700; }
  .repere { fill: var(--c-accent); }
  .lecture { position: absolute; left: 50%; top: 2px; transform: translateX(-50%); padding: 0 10px; border-radius: 0 0 10px 10px; background: var(--c-fond); box-shadow: 0 0 0 1px var(--c-trait-fort); line-height: 1.25; }
  .lecture b { font-stretch: var(--etroit); font-weight: 700; font-size: 1.125rem; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  /* le repère passe au-dessus des graduations : on ne les montre pas sous la lecture */
  .bande text { paint-order: stroke; }

  /* Vitesse et variomètre */
  .principal { display: flex; align-items: stretch; justify-content: space-between; gap: var(--e-4); }
  .vitesse { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
  .grand { font-stretch: var(--etroit); font-weight: 700; font-size: clamp(3rem, 22cqi, 4.6rem); line-height: 0.9; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .unite { color: var(--c-texte-doux); }
  .vario { display: flex; align-items: center; gap: var(--e-2); }
  .colonne-vario { position: relative; width: 10px; height: 56px; border-radius: 5px; background: rgba(241, 232, 216, 0.09); overflow: hidden; }
  .colonne-vario::after { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: var(--c-texte-doux); }
  .colonne-vario i { position: absolute; left: 0; right: 0; border-radius: 5px; transition: height 300ms var(--courbe); }
  .colonne-vario i.monte { bottom: 50%; background: var(--c-ok); }
  .colonne-vario i.descend { top: 50%; background: var(--c-accent); }
  .chiffres { display: flex; flex-direction: column; gap: 2px; }
  .chiffres > small { font-size: var(--t-legende); }
  .chiffres b { font-stretch: var(--etroit); font-weight: 650; font-size: var(--t-titre); font-variant-numeric: tabular-nums; color: var(--c-texte-fort); white-space: nowrap; }

  dl { display: grid; grid-template-columns: repeat(3, auto); justify-content: space-between; gap: var(--e-2) var(--e-4); margin: var(--e-3) 0 0; padding-top: var(--e-3); border-top: 1px solid var(--c-trait); }
  dl div { display: flex; flex-direction: column; min-width: 0; }
  dt { color: var(--c-texte-doux); font-size: var(--t-legende); white-space: nowrap; }
  dt span { margin-left: 6px; color: var(--c-texte-discret); font-size: 0.75rem; }
  dd { margin: 0; font-stretch: var(--etroit); font-size: var(--t-titre); font-weight: 650; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .barre { height: 4px; margin-top: 3px; border-radius: 2px; background: rgba(241, 232, 216, 0.09); overflow: hidden; }
  .barre i { display: block; height: 100%; border-radius: 2px; background: var(--c-texte); transition: width 300ms var(--courbe), background 300ms; }
  .barre i.fort { background: var(--c-danger); }

  /* Réservoirs : trois petits cadrans */
  .reservoirs { display: grid; grid-template-columns: repeat(auto-fit, minmax(72px, 1fr)); gap: var(--e-3); margin-top: var(--e-3); padding-top: var(--e-3); border-top: 1px solid var(--c-trait); }
  .reservoir { display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; color: var(--c-texte-doux); font-size: var(--t-legende); --teinte: var(--c-info); }
  .reservoir.accent { --teinte: var(--c-accent); }
  .reservoir.danger { --teinte: var(--c-danger); }
  .reservoir svg { width: 100%; max-width: 76px; }
  .reservoir path { fill: none; stroke-width: 5; stroke-linecap: round; }
  .reservoir .piste { stroke: rgba(241, 232, 216, 0.09); }
  .reservoir .niveau { stroke: var(--teinte); transition: stroke-dasharray 600ms var(--courbe), stroke 300ms; }
  .reservoir text { fill: var(--c-texte-fort); font-size: 17px; font-stretch: var(--etroit); font-weight: 700; text-anchor: middle; font-variant-numeric: tabular-nums; }
  .reservoir text.pc { fill: var(--c-texte-doux); font-size: 8px; font-weight: 500; }
  .reservoir em { display: block; font-style: normal; color: var(--c-accent-texte); }

  /* Voyants : éteints, ils restent lisibles ; allumés, ils prennent leur couleur. */
  .voyants { display: flex; flex-wrap: wrap; gap: 6px; margin-top: var(--e-3); }
  .voyants span { display: inline-flex; align-items: center; gap: 7px; padding: 4px 10px; border-radius: var(--r-pilule); background: var(--c-creux); color: var(--c-texte-discret); font-size: var(--t-legende); transition: background 300ms, color 300ms; }
  .voyants span::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: currentColor; opacity: 0.5; }
  .voyants .allume { background: rgba(169, 212, 122, 0.14); color: var(--c-ok); }
  .voyants .allume.laiton { background: var(--c-accent-fond); color: var(--c-accent-texte); }
  .voyants .allume.info { background: var(--c-info-fond); color: var(--c-info-texte); }
  .voyants .allume::before { opacity: 1; box-shadow: 0 0 8px currentColor; }
  .doux { color: var(--c-texte-discret); font-size: var(--t-petit); }
</style>
