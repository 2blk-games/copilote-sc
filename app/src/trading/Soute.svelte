<script lang="ts">
  // La soute vue de dessus, grille par grille, une case par SCU au sol. Les grilles viennent des fichiers du
  // jeu ; les caisses viennent du journal quand l'achat les donne. Leur place exacte n'est écrite nulle part :
  // l'app les range comme un chargement ordonné, et le dit. Dessin propre à l'app.
  import { formatNombre } from '@copilote/ui';
  import { boxText, cloneHold, fill, largestFit, loadHold, type HoldLot, type PlacedBox } from '@copilote/trading';
  import { chargerSoutes, soute } from '../lib/soute.svelte';

  type Lot = HoldLot & { name: string };
  /** `lots` : ce qu'on range (par défaut, ce qui est en soute). `ajout` : ce qu'on pense ajouter, dessiné en pointillé. */
  let { lots, ajout = null }: { lots?: Lot[]; ajout?: { name: string; qty: number; sizes?: readonly number[] } | null } = $props();
  chargerSoutes();

  const C = 12;
  const TONS = ['accent', 'ok', 'attention', 'info', 'danger'];
  const charge = $derived(lots ?? soute.lots);
  const etat = $derived(soute.grilles && soute.formes.length ? loadHold(soute.grilles, charge, soute.formes) : null);
  /** La soute avec l'ajout posé par-dessus, et ce que l'ajout donne en caisses. */
  const avec = $derived.by(() => {
    if (!etat || !ajout || ajout.qty < 1) return null;
    const h = cloneHold(etat.hold), r = fill(h, ajout.qty, soute.formes, '+', ajout.sizes);
    return { hold: h, r };
  });
  const boites = $derived<PlacedBox[]>(avec ? avec.hold.boxes : (etat?.hold.boxes ?? []));
  const cles = $derived([...new Set(charge.map((l) => l.key))]);
  const ton = (k: string) => (k === '+' ? 'ajout' : TONS[cles.indexOf(k) % TONS.length]);
  const libre = $derived(etat ? etat.cells - etat.used : 0);
  const plusGrande = $derived(etat && libre > 0 ? largestFit(etat.hold, soute.formes) : 0);
  const horsGrille = $derived(etat ? etat.lots.reduce((a, l) => a + l.left, 0) : 0);
  const suppose = $derived(etat ? etat.lots.some((l) => !l.known) : false);
  const legende = $derived(cles.map((k) => {
    const mien = charge.filter((l) => l.key === k), e = etat?.lots.filter((l) => l.key === k) ?? [];
    const compte = new Map<number, number>();
    for (const l of e) for (const [z, n] of l.counts) compte.set(z, (compte.get(z) ?? 0) + n);
    return { k, nom: mien[0]?.name ?? '', scu: mien.reduce((a, l) => a + l.qty, 0), caisses: boxText([...compte.entries()].sort((a, b) => b[0] - a[0])), connu: e.length > 0 && e.every((l) => l.known) };
  }));
</script>

{#if etat && soute.grilles}
  <div class="soute">
    <div class="plans">
      {#each soute.grilles as g, gi (gi)}
        <figure>
          <svg viewBox="-1 -1 {g.l * C + 2} {g.w * C + 2}" style:width="{g.l * 16}px" role="img" aria-label="{g.name} : {g.w} cases de large, {g.l} de long, {g.h} de haut">
            <rect class="fond" x="0" y="0" width={g.l * C} height={g.w * C} rx="2" />
            {#each Array.from({ length: g.l - 1 }, (_, i) => i + 1) as i (i)}<line class="trait" x1={i * C} y1="0" x2={i * C} y2={g.w * C} />{/each}
            {#each Array.from({ length: g.w - 1 }, (_, i) => i + 1) as i (i)}<line class="trait" x1="0" y1={i * C} x2={g.l * C} y2={i * C} />{/each}
            {#each boites.filter((b) => b.grid === gi).sort((a, b) => a.z - b.z) as b, i (i)}
              <g class={["caisse", `t-${ton(b.key)}`, { basse: b.z + b.h < g.h }]}>
                <rect x={b.y * C + 0.8} y={b.x * C + 0.8} width={b.l * C - 1.6} height={b.w * C - 1.6} rx="1.5" />
                {#if b.l * b.w >= 2 || b.scu >= 1}<text x={(b.y + b.l / 2) * C} y={(b.x + b.w / 2) * C} font-size={b.l * b.w >= 4 ? 7 : 5.5}>{b.scu}</text>{/if}
              </g>
            {/each}
          </svg>
          <figcaption class="c-legende">{g.name} · {g.w} × {g.l} cases, {g.h} de haut</figcaption>
        </figure>
      {/each}
    </div>
    <div class="lecture">
      <ul>
        {#each legende as l (l.k)}
          <li><i class="pastille t-{ton(l.k)}"></i><b>{l.nom}</b> {formatNombre(Math.round(l.scu))} SCU{l.caisses.length ? ` · ${l.caisses.join(', ')}` : ''}{l.connu ? '' : ' (caisses supposées)'}</li>
        {/each}
        {#if avec && ajout}
          <li><i class="pastille t-ajout"></i><b>{ajout.name}</b> à ajouter : {avec.r.loaded ? `${boxText(avec.r.counts).join(', ')} (${formatNombre(avec.r.loaded)} SCU)` : 'aucune caisse proposée ne rentre'}{avec.r.left > 0 && avec.r.loaded ? `, ${formatNombre(avec.r.left)} SCU ne rentrent pas` : ''}</li>
        {/if}
      </ul>
      <p>
        {#if libre > 0}<b>{formatNombre(libre)} SCU de place.</b> La plus grande caisse qui entre encore : {plusGrande ? `${plusGrande} SCU` : 'aucune'}.{:else}<b>Soute pleine.</b>{/if}
        {#if horsGrille > 0}<span class="c-ton-attention"> {formatNombre(horsGrille)} SCU ne trouvent pas de place dans ce rangement.</span>{/if}
      </p>
      <p class="c-legende">Grilles lues dans les fichiers du jeu {soute.version}. {suppose ? 'Le jeu ne donne les caisses qu\'à l\'achat : pour les lots plus anciens, l\'app suppose les plus grandes. ' : 'Caisses lues dans le journal du jeu. '}Leur place est celle d'un rangement ordonné, pas forcément le tien.</p>
    </div>
  </div>
{:else if soute.pret}
  <p class="c-legende">Pas de plan de soute pour ce vaisseau dans les fichiers du jeu {soute.version}, ou sa contenance ne correspond pas : choisis ton vaisseau dans « Ta situation ».</p>
{/if}

<style>
  .soute { display: flex; flex-wrap: wrap; gap: var(--e-4) var(--e-6); align-items: flex-start; }
  .plans { flex: none; display: flex; flex-wrap: wrap; gap: var(--e-3) var(--e-4); min-width: 0; max-width: 100%; }
  figure { margin: 0; display: flex; flex-direction: column; gap: 4px; }
  svg { display: block; max-width: 100%; height: auto; }
  .fond { fill: var(--c-creux); stroke: var(--c-trait-fort); stroke-width: 0.6; }
  .trait { stroke: var(--c-trait); stroke-width: 0.35; }
  .caisse rect { stroke-width: 0.7; fill-opacity: 0.3; }
  .caisse.basse rect { fill-opacity: 0.14; }
  .caisse text { text-anchor: middle; dominant-baseline: central; font-weight: 600; fill: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .t-accent rect { fill: var(--c-accent); stroke: var(--c-accent); }
  .t-ok rect { fill: var(--c-ok); stroke: var(--c-ok); }
  .t-attention rect { fill: var(--c-attention); stroke: var(--c-attention); }
  .t-info rect { fill: var(--c-info); stroke: var(--c-info); }
  .t-danger rect { fill: var(--c-danger); stroke: var(--c-danger); }
  .t-ajout rect { fill: var(--c-texte-fort); fill-opacity: 0.07; stroke: var(--c-texte-fort); stroke-dasharray: 2 1.5; }
  .lecture { flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; gap: var(--e-2); font-size: var(--t-petit); }
  ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 5px; }
  li { line-height: 1.4; color: var(--c-texte); }
  b { color: var(--c-texte-fort); font-weight: 600; }
  p { margin: 0; line-height: 1.45; }
  .pastille { display: inline-block; width: 10px; height: 10px; margin-right: 8px; border-radius: 2px; vertical-align: -1px; }
  .pastille.t-accent { background: var(--c-accent); }
  .pastille.t-ok { background: var(--c-ok); }
  .pastille.t-attention { background: var(--c-attention); }
  .pastille.t-info { background: var(--c-info); }
  .pastille.t-danger { background: var(--c-danger); }
  .pastille.t-ajout { box-shadow: inset 0 0 0 1px var(--c-texte-fort); }
</style>
