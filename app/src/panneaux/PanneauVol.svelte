<script lang="ts">
  // Instruments de vol, une tuile par mesure : un grand chiffre, son unité, une barre et un mot d'état.
  // Vitesse et boost, altitude, vitesse verticale, cap (ruban), facteur de charge, hydrogène et carburant
  // quantique. Tout vient de `etat.vol` ; rien n'est affiché que la télémétrie ne donne pas.
  import { untrack } from 'svelte';
  import { Tuile, formatNombre } from '@copilote/ui';
  import { noterPose, NOTES_POSE, tonNiveau } from '@copilote/domaine';
  import { etat } from '../lib/etat.svelte';
  import { NON_TRANSMIS, vehiculeMuet } from '../lib/vehicule-sol';

  const v = $derived(etat.vol);
  const muet = $derived(vehiculeMuet(etat));
  const pc = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 100);
  const nombre = (x: number, d = 1) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const MODES = { nav: 'Mode NAV', scm: 'Mode SCM', furtif: 'Mode furtif' } as const;

  // Vitesse : la télémétrie ne donne pas la vitesse maximale du vaisseau. L'échelle de la barre s'adapte
  // donc à la vitesse lue (le premier palier qui la contient), et ce palier est écrit sous la barre.
  const PALIERS = [100, 250, 500, 1000, 1500, 2500, 5000, 10000, 100000, 1000000, 10000000, 100000000, 300000000];
  const palier = $derived(PALIERS.find((p) => (v?.vitesseMs ?? 0) <= p) ?? PALIERS[PALIERS.length - 1]);
  // Au-delà de 10 km/s (saut quantique), la vitesse passe en km/s pour rester lisible.
  const enKm = $derived((v?.vitesseMs ?? 0) >= 10000);
  const vitesse = (ms: number) => formatNombre(enKm ? ms / 1000 : ms);
  const boost = $derived(v ? (v.boostCritique ? ['À plat', 'danger'] : v.boostEngage ? ['Engagé', 'accent'] : v.boostReserves < 0.4 ? ['En recharge', 'attention'] : ['Prêt', 'ok']) : null);

  // Altitude : au-dessus du sol en grand ; au-delà de 10 km on passe en kilomètres.
  const longueur = (m: number) => (Math.abs(m) >= 10000 ? [nombre(m / 1000, Math.abs(m) >= 100000 ? 0 : 1), 'km'] : [formatNombre(m), 'm']);
  const pres = $derived(etat.approche?.reposConnu ? etat.approche : null);
  const sol = $derived(pres ? longueur(Math.round(pres.hauteurM)) : v?.altitudeRadarM != null ? longueur(v.altitudeRadarM) : null);
  const pose = $derived(v?.atterri ? etat.dernierPose : null);
  const repere = $derived(v?.atterri ? (pose ? `posé, ${NOTES_POSE[noterPose(pose)].nom.toLowerCase()}` : 'posé') : pres ? 'sous le train' : sol ? 'au-dessus du sol' : 'aucun sol dessous');
  const mer = $derived(v?.altitudeM != null ? longueur(v.altitudeM) : null);

  // Verticale : la barre part du milieu. L'échelle se tasse vers les grandes valeurs pour qu'une
  // petite montée se voie autant qu'une chute rapide.
  const vario = $derived(v ? Math.sign(v.vitesseVerticaleMs) * Math.min(1, Math.sqrt(Math.abs(v.vitesseVerticaleMs) / 150)) : 0);
  const pente = $derived(!v || Math.abs(v.vitesseVerticaleMs) < 0.5 ? 'Palier' : v.vitesseVerticaleMs > 0 ? 'Monte' : 'Descend');

  // Ruban de cap : une bande graduée qui glisse sous un repère fixe. Le cap est suivi « en continu »
  // (359° puis 0° = 360°) pour que la bande prenne toujours le chemin le plus court.
  const PAS = 3.4; // unités de dessin par degré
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
  const ROSE = ['Nord', 'Nord-est', 'Est', 'Sud-est', 'Sud', 'Sud-ouest', 'Ouest', 'Nord-ouest'];
  const graduations = Array.from({ length: 145 }, (_, i) => {
    const deg = -180 + i * 5;
    const vrai = ((deg % 360) + 360) % 360;
    return { deg, long: vrai % 15 === 0, texte: vrai % 30 === 0 ? POINTS[vrai] ?? String(vrai).padStart(3, '0') : null, cardinal: vrai % 90 === 0 };
  });
  const capRond = $derived(Math.round(v?.cap ?? 0) % 360);

  const charge = $derived(v?.g != null && v.gMax ? Math.min(1, Math.abs(v.g) / v.gMax) : null);
  const MOTS_RESERVE = { ok: 'Correct', attention: 'À surveiller', danger: 'Bas' } as const;
  const reserve = (x: number) => { const t = x < 0.2 ? 'danger' : x < 0.4 ? 'attention' : 'ok'; return { ton: t, mot: x >= 0.95 ? 'Plein' : MOTS_RESERVE[t] } as const; };
</script>

{#if v}
  <div class="instruments">
    <Tuile etiquette="Vitesse" icone="vitesse" note={etat.vaisseau?.modeMaitre ? MODES[etat.vaisseau.modeMaitre] : null}>
      <div class="ligne">
        <span class="c-n1">{vitesse(v.vitesseMs)}<span class="c-unite">{enKm ? 'km/s' : 'm/s'}</span></span>
        {#if boost}
          <div class="boost">
            <span class="c-legende">Boost</span>
            <span class="c-n3">{pc(v.boostReserves)}<span class="c-unite">%</span></span>
            <div class={['c-barre', boost[1] === 'danger' ? 'danger' : boost[1] === 'attention' ? 'attention' : boost[1] === 'ok' ? 'ok' : '']} role="meter" aria-label="Réserve de boost" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pc(v.boostReserves)} style:--p={pc(v.boostReserves)}><i></i></div>
            <span class="c-mot c-ton-{boost[1]}">{boost[0]}</span>
          </div>
        {/if}
      </div>
      <div class="c-barre graduee" role="meter" aria-label="Vitesse" aria-valuemin="0" aria-valuemax={palier} aria-valuenow={Math.round(v.vitesseMs)} style:--p={pc(v.vitesseMs / palier)}><i></i></div>
      <div class="echelle"><span>0</span><span>échelle {vitesse(palier)} {enKm ? 'km/s' : 'm/s'}</span></div>
    </Tuile>

    <div class="paire vario-large">
      <Tuile etiquette="Altitude" icone="altitude">
        <span class="c-n2">{#if sol}{sol[0]}<span class="c-unite">{sol[1]}</span>{:else}—{/if}</span>
        <span class="c-legende coupe" title={mer ? `Altitude de référence : ${mer[0]} ${mer[1]}` : undefined}>{repere}</span>
      </Tuile>
      <Tuile etiquette="Verticale" icone="verticale" note={pente}>
        <span class="c-n2">{v.vitesseVerticaleMs > 0.5 ? '+' : ''}{formatNombre(v.vitesseVerticaleMs)}<span class="c-unite">m/s</span></span>
        <div class="vario" role="meter" aria-label="Vitesse verticale" aria-valuemin="-150" aria-valuemax="150" aria-valuenow={Math.round(v.vitesseVerticaleMs)}>
          <i class={{ monte: vario > 0, descend: vario < 0 }} style:width="{Math.abs(vario) * 50}%"></i>
        </div>
      </Tuile>
    </div>

    <div class="paire large">
      <Tuile etiquette="Cap" icone="cap">
        <div class="cap" role="img" aria-label="Cap {capRond} degrés">
          <svg viewBox="0 0 196 34" aria-hidden="true">
            <g class={{ bande: true, saut }} style:transform="translateX({98 - capContinu * PAS}px)">
              {#each graduations as g (g.deg)}
                <path class={{ long: g.long }} d="M{g.deg * PAS} 34V{g.long ? 25 : 29}" />
                {#if g.texte}<text class={{ cardinal: g.cardinal }} x={g.deg * PAS} y="17">{g.texte}</text>{/if}
              {/each}
            </g>
            <path class="repere" d="M98 34l-4-7h8z" />
          </svg>
        </div>
        <div class="ligne">
          <span class="c-n2">{String(capRond).padStart(3, '0')}<span class="c-unite">°</span></span>
          <span class="c-legende">{ROSE[Math.round(capRond / 45) % 8]}</span>
        </div>
      </Tuile>
      <Tuile etiquette="Charge" icone="charge">
        {#if v.g != null}
          <div class="ligne">
            <span class="c-n2">{nombre(v.g)}<span class="c-unite">G</span></span>
            <span class="c-legende">{v.gMax != null ? `limite ${nombre(v.gMax, 0)} G` : ''}</span>
          </div>
          <div class={['c-barre', (charge ?? 0) > 0.8 ? 'danger' : (charge ?? 0) > 0.55 ? 'attention' : '']} role="meter" aria-label="Facteur de charge" aria-valuemin="0" aria-valuemax={v.gMax ?? 1} aria-valuenow={v.g} style:--p={pc(charge ?? 0)}><i></i></div>
        {:else}
          <span class="c-vide">Non transmise par ce vaisseau.</span>
        {/if}
      </Tuile>
    </div>

    <div class="paire">
      <Tuile etiquette="Hydrogène" icone="hydrogene">
        {#if v.hydrogene != null}
          <div class="ligne">
            <span class="c-n2">{pc(v.hydrogene)}<span class="c-unite">%</span></span>
            <span class="c-mot c-ton-{reserve(v.hydrogene).ton}">{reserve(v.hydrogene).mot}</span>
          </div>
          <div class={['c-barre', reserve(v.hydrogene).ton]} role="meter" aria-label="Hydrogène" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pc(v.hydrogene)} style:--p={pc(v.hydrogene)}><i></i></div>
        {:else}
          <div class="ligne">
            <span class="c-n2">—</span>
            <span class="c-legende">moteurs coupés</span>
          </div>
        {/if}
      </Tuile>
      <Tuile etiquette="Quantique" icone="quantum">
        {#if v.quantumCarburant != null}
          <div class="ligne">
            <span class="c-n2">{pc(v.quantumCarburant)}<span class="c-unite">%</span></span>
            <span class="c-mot c-ton-{reserve(v.quantumCarburant).ton}">{reserve(v.quantumCarburant).mot}</span>
          </div>
          <div class={['c-barre', reserve(v.quantumCarburant).ton]} role="meter" aria-label="Carburant quantique" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pc(v.quantumCarburant)} style:--p={pc(v.quantumCarburant)}><i></i></div>
        {:else}
          <span class="c-vide">Pas de moteur quantique.</span>
        {/if}
      </Tuile>
    </div>
  </div>
{:else}
  <Tuile etiquette="Instruments de vol" icone="vitesse">
    <span class="c-vide">{muet ? NON_TRANSMIS : "Vitesse, altitude, cap et réservoirs s'affichent ici dès que tu es aux commandes d'un vaisseau."}</span>
  </Tuile>
{/if}

<style>
  .instruments { display: grid; grid-template-rows: 160fr 104fr 122fr 102fr; gap: var(--e-3); height: 100%; min-height: 524px; }
  .instruments :global(.tuile) { min-height: 0; justify-content: space-between; gap: 6px; padding-bottom: 13px; }
  .instruments :global(.tuile > .c-barre), .instruments :global(.tuile > .vario) { margin-bottom: 4px; }
  /* La vitesse porte quatre étages (titre, chiffre et boost, barre, échelle) : on les serre pour garder la marge du bas. */
  .instruments > :global(.tuile:first-child) { gap: 4px; }
  .paire { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e-3); min-height: 0; }
  .paire.large { grid-template-columns: 1.15fr 0.85fr; }
  .paire.vario-large { grid-template-columns: 0.82fr 1.18fr; }
  .ligne { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--e-2); min-width: 0; }
  .ligne > .c-mot, .ligne > .c-legende { padding-bottom: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .coupe { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .boost { display: grid; grid-template-columns: auto auto; align-items: baseline; justify-items: end; gap: 4px 8px; min-width: 108px; padding-bottom: 4px; }
  .boost .c-mot, .boost .c-barre { grid-column: 1 / 3; }
  .boost .c-barre { justify-self: stretch; margin: 2px 0; }
  .echelle { display: flex; justify-content: space-between; margin: -2px 0 0; font-size: var(--t-mini); color: var(--c-texte-doux); }

  /* Verticale : une piste, le zéro au milieu. */
  .vario { position: relative; flex: none; height: 5px; border-radius: 3px; background: rgba(140, 185, 255, 0.13); }
  .vario::after { content: ''; position: absolute; left: 50%; top: -3px; width: 1px; height: 11px; background: var(--c-texte-doux); }
  .vario i { position: absolute; top: 0; bottom: 0; border-radius: 3px; transition: width 250ms linear; }
  .vario i.monte { left: 50%; background: linear-gradient(90deg, rgba(111, 227, 176, 0.3), var(--c-ok)); }
  .vario i.descend { right: 50%; background: linear-gradient(270deg, rgba(var(--rvb-accent), 0.3), var(--c-accent)); }

  /* Ruban de cap */
  .cap { margin: 0 -6px; border-radius: var(--r-petit); background: var(--c-creux); overflow: hidden;
    -webkit-mask-image: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent); mask-image: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent); }
  .cap svg { display: block; width: 100%; height: auto; aspect-ratio: 196 / 34; }
  .bande { transition: transform 260ms linear; }
  .bande.saut { transition: none; }
  .bande path { stroke: var(--c-texte-discret); stroke-width: 1; opacity: 0.7; }
  .bande path.long { stroke: var(--c-texte); opacity: 0.9; }
  .bande text { fill: var(--c-texte-doux); font-size: 10px; font-stretch: var(--etroit); font-weight: 600; text-anchor: middle; font-variant-numeric: tabular-nums; }
  .bande text.cardinal { fill: var(--c-accent-texte); font-size: 12px; font-weight: 700; }
  .repere { fill: var(--c-texte-fort); }
</style>
