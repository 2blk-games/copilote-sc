// Rangement des caisses dans les grilles de soute d'un vaisseau.
// Les grilles et les tailles de caisse viennent du paquet de données du patch (`soutes.json`) : rien n'est
// codé ici. Une case fait 1 SCU. Le jeu ne dit pas où chaque caisse est posée : le rangement est celui d'un
// chargement ordonné (les plus grandes d'abord, du fond vers l'avant), donc une estimation.

/** Une grille de soute, en cases : largeur, longueur, hauteur. */
export interface HoldGrid { name: string; w: number; l: number; h: number }

/** Une taille de caisse, en cases (posée dans sa longueur). */
export interface BoxShape { scu: number; w: number; l: number; h: number }

/** Une caisse posée : grille, coin (x en largeur, y en longueur, z en hauteur), encombrement, lot. */
export interface PlacedBox { grid: number; x: number; y: number; z: number; w: number; l: number; h: number; scu: number; key: string }

export interface Hold {
  grids: HoldGrid[];
  boxes: PlacedBox[];
  /** Par grille, 1 pour une case prise (indice x + w·(y + l·z)). */
  occ: Uint8Array[];
}

/** Les caisses d'un lot : [taille en SCU, nombre]. */
export type BoxCount = [scu: number, n: number];

export function emptyHold(grids: readonly HoldGrid[]): Hold {
  return { grids: grids.map((g) => ({ ...g })), boxes: [], occ: grids.map((g) => new Uint8Array(g.w * g.l * g.h)) };
}

export function cloneHold(h: Hold): Hold {
  return { grids: h.grids, boxes: h.boxes.slice(), occ: h.occ.map((o) => o.slice()) };
}

/** Formes de caisse lues du paquet (mètres → cases de `cell` mètres) ; les tailles qui ne tombent pas sur des cases entières sont écartées. */
export function shapesFrom(caisses: readonly { scu: number; metres: readonly number[] }[], cell = 1.25): BoxShape[] {
  const out = new Map<number, BoxShape>();
  for (const c of caisses) {
    const d = c.metres.map((m) => m / cell);
    if (d.length !== 3 || d.some((v) => v < 1 || Math.abs(v - Math.round(v)) > 0.01)) continue;
    const [a, b, h] = d.map(Math.round);
    if (a * b * h !== c.scu || out.has(c.scu)) continue;
    out.set(c.scu, { scu: c.scu, w: Math.min(a, b), l: Math.max(a, b), h });
  }
  return [...out.values()].sort((x, y) => y.scu - x.scu);
}

function free(h: Hold, gi: number, x: number, y: number, z: number, w: number, l: number, ht: number): boolean {
  const g = h.grids[gi], o = h.occ[gi];
  if (x + w > g.w || y + l > g.l || z + ht > g.h) return false;
  for (let k = z; k < z + ht; k++) for (let j = y; j < y + l; j++) for (let i = x; i < x + w; i++) if (o[i + g.w * (j + g.l * k)]) return false;
  // Une caisse se pose au sol ou sur des caisses : aucune case vide dessous.
  if (z > 0) for (let j = y; j < y + l; j++) for (let i = x; i < x + w; i++) if (!o[i + g.w * (j + g.l * (z - 1))]) return false;
  return true;
}

/** Pose une caisse à la première place libre (grille après grille, du sol vers le haut, du fond vers l'avant), dans un sens ou dans l'autre ; null si elle n'entre nulle part. */
export function place(h: Hold, s: BoxShape, key: string): PlacedBox | null {
  const sens = s.w === s.l ? [[s.w, s.l]] : [[s.w, s.l], [s.l, s.w]];
  for (let gi = 0; gi < h.grids.length; gi++) {
    const g = h.grids[gi];
    if (s.h > g.h) continue;
    for (let z = 0; z + s.h <= g.h; z++)
      for (let y = 0; y < g.l; y++)
        for (let x = 0; x < g.w; x++)
          for (const [w, l] of sens) {
            if (!free(h, gi, x, y, z, w, l, s.h)) continue;
            const o = h.occ[gi];
            for (let k = z; k < z + s.h; k++) for (let j = y; j < y + l; j++) for (let i = x; i < x + w; i++) o[i + g.w * (j + g.l * k)] = 1;
            const b: PlacedBox = { grid: gi, x, y, z, w, l, h: s.h, scu: s.scu, key };
            h.boxes.push(b);
            return b;
          }
  }
  return null;
}

export interface FillResult {
  /** Caisses posées, les plus grandes d'abord. */
  counts: BoxCount[];
  /** SCU rangés. */
  loaded: number;
  /** SCU qui n'ont pas trouvé de place. */
  left: number;
}

/** Les caisses en clair : « 7 × 16 », « 1 × 8 ». */
export function boxText(counts: readonly BoxCount[]): string[] {
  return counts.filter(([, n]) => n > 0).map(([z, n]) => `${n} × ${z}`);
}

/**
 * Range `qty` SCU en prenant à chaque pas la plus grande caisse permise qui entre encore.
 * `sizes` : tailles que le vendeur propose (et que l'acheteur reprend) ; toutes si absent.
 */
export function fill(h: Hold, qty: number, shapes: readonly BoxShape[], key: string, sizes?: readonly number[]): FillResult {
  const ok = shapes.filter((s) => !sizes || sizes.includes(s.scu)).sort((a, b) => b.scu - a.scu);
  let left = Math.floor(qty + 1e-6);
  const counts: BoxCount[] = [];
  for (const s of ok) {
    let n = 0;
    while (left >= s.scu && place(h, s, key)) { n++; left -= s.scu; }
    if (n) counts.push([s.scu, n]);
  }
  return { counts, loaded: Math.floor(qty + 1e-6) - left, left };
}

/** Pose des caisses connues (celles que le journal du jeu donne) ; rend celles qui n'entrent pas. */
export function placeBoxes(h: Hold, boxes: readonly BoxCount[], shapes: readonly BoxShape[], key: string): BoxCount[] {
  const out: BoxCount[] = [];
  for (const [scu, n] of [...boxes].sort((a, b) => b[0] - a[0])) {
    const s = shapes.find((x) => x.scu === scu);
    let miss = 0;
    for (let i = 0; i < n; i++) if (!s || !place(h, s, key)) miss++;
    if (miss) out.push([scu, miss]);
  }
  return out;
}

/** Un lot à ranger : ses caisses si on les connaît, sinon sa quantité et les tailles possibles. */
export interface HoldLot { key: string; qty: number; boxes?: readonly BoxCount[]; sizes?: readonly number[] }

export interface HoldState {
  hold: Hold;
  /** Par lot : les caisses posées, si elles sont connues ou supposées, et ce qui n'a pas trouvé de place. */
  lots: { key: string; counts: BoxCount[]; known: boolean; left: number }[];
  cells: number;
  used: number;
}

/** Range toute une cargaison, lot après lot dans l'ordre des achats. */
export function loadHold(grids: readonly HoldGrid[], lots: readonly HoldLot[], shapes: readonly BoxShape[]): HoldState {
  const hold = emptyHold(grids), out: HoldState['lots'] = [];
  for (const lot of lots) {
    const sum = (lot.boxes ?? []).reduce((a, [z, n]) => a + z * n, 0);
    if (lot.boxes && Math.abs(sum - lot.qty) < 0.5) {
      const miss = placeBoxes(hold, lot.boxes, shapes, lot.key);
      out.push({ key: lot.key, counts: lot.boxes.map(([z, n]) => [z, n] as BoxCount).sort((a, b) => b[0] - a[0]), known: true, left: miss.reduce((a, [z, n]) => a + z * n, 0) });
    } else {
      const r = fill(hold, lot.qty, shapes, lot.key, lot.sizes);
      out.push({ key: lot.key, counts: r.counts, known: false, left: r.left });
    }
  }
  const cells = grids.reduce((a, g) => a + g.w * g.l * g.h, 0);
  return { hold, lots: out, cells, used: hold.occ.reduce((a, o) => a + o.reduce((x, y) => x + y, 0), 0) };
}

/** La plus grande caisse qui entre encore, en SCU (0 : plus rien n'entre). */
export function largestFit(h: Hold, shapes: readonly BoxShape[], sizes?: readonly number[]): number {
  for (const s of [...shapes].sort((a, b) => b.scu - a.scu)) {
    if (sizes && !sizes.includes(s.scu)) continue;
    if (place(cloneHold(h), s, '?')) return s.scu;
  }
  return 0;
}

/** Ce qu'on peut encore ajouter de `qty` SCU, sans toucher à la soute donnée. */
export function advise(h: Hold, qty: number, shapes: readonly BoxShape[], sizes?: readonly number[]): FillResult {
  return fill(cloneHold(h), qty, shapes, '+', sizes);
}
