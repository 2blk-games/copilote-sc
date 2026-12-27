// Un film : les relevés de la télémétrie (quatre par seconde) autour d'une perte, tels que le moteur
// les écrit (app/src-tauri/src/boite_noire.rs). Une valeur que le jeu ne donne pas est absente.

export type Marque = 'gardee' | 'abandon' | 'vaisseau' | 'mort';

export interface Point {
  /** Millisecondes depuis la perte, négatif avant. */
  t: number;
  contexte?: string;
  coque?: number;
  /** Avant, arrière, gauche, droite ; deux faces : avant, arrière ; une seule : tout le tour. */
  faces?: number[];
  boucliersAllumes?: boolean;
  mode?: string;
  /** m/s. */
  vitesse?: number;
  /** Mètres au-dessus du sol, quand le radar le voit. */
  sol?: number;
  g?: number;
  boost?: boolean;
  missile?: boolean;
  impact?: boolean;
  /** Leurres et brouilleurs restants. */
  leurres?: number;
  sante?: number;
  oxygene?: number;
  pouls?: number;
  /** Température dehors, en °C. */
  exterieur?: number;
}

export interface Resume {
  genre: Marque;
  vaisseau: string | null;
  nom: string | null;
  lieu: string[];
  marques: { t: number; genre: Marque }[];
  note: string;
  epingle: boolean;
}
export interface Film extends Resume { points: Point[] }

export const NOMS_MARQUES: Record<Marque, string> = {
  mort: 'Mort', vaisseau: 'Vaisseau perdu', abandon: 'Commandes quittées en plein combat', gardee: 'Minute gardée',
};

/** Les noms des faces des boucliers, selon leur nombre. */
export function nomsFaces(n: number): string[] {
  if (n === 1) return ['Bouclier'];
  if (n === 2) return ['Bouclier avant', 'Bouclier arrière'];
  return ['Bouclier avant', 'Bouclier arrière', 'Bouclier gauche', 'Bouclier droit'].slice(0, n);
}

/** Au-delà, le relevé d'avant ne dit plus rien de cet instant (jeu figé, chargement). */
export const TROU_MS = 1500;

/** Le relevé en vigueur à cet instant ; null avant le premier ou dans un trou. */
export function releveA(points: Point[], t: number): Point | null {
  let bas = 0, haut = points.length;
  while (bas < haut) {
    const m = (bas + haut) >> 1;
    if (points[m].t <= t) bas = m + 1;
    else haut = m;
  }
  const p = points[bas - 1];
  return p && t - p.t <= TROU_MS ? p : null;
}

/** Les suites de relevés où `lire` rend une valeur, coupées aux trous : une ligne par suite. */
export function suites(points: Point[], lire: (p: Point) => number | undefined): { t: number; v: number }[][] {
  const lignes: { t: number; v: number }[][] = [];
  let avant: number | null = null;
  for (const p of points) {
    const v = lire(p);
    if (v === undefined) { avant = null; continue; }
    if (avant === null || p.t - avant > TROU_MS) lignes.push([]);
    lignes[lignes.length - 1].push({ t: p.t, v });
    avant = p.t;
  }
  return lignes;
}

/** Les moments où une alerte est allumée. Un clignotement plus court que `fondre` ne coupe pas. */
export function plages(points: Point[], vrai: (p: Point) => boolean | undefined, fondre = 1500): { de: number; a: number }[] {
  const l: { de: number; a: number }[] = [];
  for (const p of points) {
    if (!vrai(p)) continue;
    const d = l[l.length - 1];
    if (d && p.t - d.a <= fondre) d.a = p.t;
    else l.push({ de: p.t, a: p.t });
  }
  return l;
}
