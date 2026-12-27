// Où est le joueur, au mètre près : la commande /showlocation du jeu copie sa position dans le repère
// du système. Planètes et lunes tournent dans ce repère : une position au sol se range donc dans le
// repère de l'astre, rotation défaite, où elle ne bouge plus. Fonctions pures, distances en mètres.

export type Vec3 = [number, number, number];
export const SYSTEMES = ['stanton', 'pyro', 'nyx'] as const;
export type Systeme = (typeof SYSTEMES)[number];

/** Une planète ou une lune : place dans le système et rotation, tirées des paquets du patch. */
export interface Corps {
  id: string;
  nom: string;
  systeme: Systeme;
  centre: Vec3;
  rayon: number;
  /** Durée d'un tour, en heures. */
  periodeH: number;
  /** Angle au 1er janvier 2020, 0 h UTC. */
  phaseDeg: number;
  /** Jusqu'où l'espace tourne avec l'astre. */
  zone: number;
}

/** Un endroit fixe : dans le repère tournant d'un astre, ou dans celui du système. */
export interface Ancre { systeme: Systeme; corps: string | null; pos: Vec3 }

/** Une position donnée par le jeu, avec l'instant où elle a été copiée (ms Unix). */
export interface Releve { p: Vec3; le: number }

const DEG = Math.PI / 180;
const ORIGINE = Date.UTC(2020, 0, 1);
export const ecart = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const somme = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const norme = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const distance = (a: Vec3, b: Vec3) => norme(ecart(a, b));

const NOMBRE = '(-?\\d{1,16}(?:\\.\\d+)?)';
const FORME = new RegExp(`\\bCoordinates\\s*:\\s*x\\s*:\\s*${NOMBRE}\\s+y\\s*:\\s*${NOMBRE}\\s+z\\s*:\\s*${NOMBRE}`, 'i');

/** Le texte que /showlocation copie (« Coordinates: x:… y:… z:… », en mètres) ; null pour tout autre texte. */
export function lireShowlocation(texte: string): Vec3 | null {
  const m = FORME.exec(texte);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

const tourner = (v: Vec3, a: number): Vec3 => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];

/** De combien l'astre a tourné à cet instant, en radians. */
export function rotation(c: Corps, le: number): number {
  if (!c.periodeH) return c.phaseDeg * DEG;
  // Le reste d'abord : sept ans de tours en radians perdraient de la précision.
  return (((le - ORIGINE) / (c.periodeH * 3_600_000)) % 1) * 2 * Math.PI + c.phaseDeg * DEG;
}

export const versCorps = (c: Corps, p: Vec3, le: number): Vec3 => tourner(ecart(p, c.centre), -rotation(c, le));
export const versSysteme = (c: Corps, local: Vec3, le: number): Vec3 => somme(tourner(local, rotation(c, le)), c.centre);

/** Une station fixe dans le système : à côté d'elle, on ne tourne pas avec la planète. */
export interface PointFixe { systeme: Systeme; pos: Vec3 }
const PRES_D_UNE_STATION = 50_000;
/** En plein espace, un lieu connu à moins de cette distance dit dans quel système on est. */
const PRES_D_UN_LIEU = 5_000_000;

/**
 * Range une position. Chaque système est centré sur sa propre étoile : la position ne dit pas lequel.
 * `systeme` le précise ; sans lui, il se déduit d'un astre ou d'un lieu tout proche, sinon null.
 */
export function ancrer(r: Releve, corps: Corps[], fixes: PointFixe[], systeme: Systeme | null = null): Ancre | null {
  const possible = (s: Systeme) => !systeme || s === systeme;
  const astres = corps.filter((c) => possible(c.systeme) && distance(r.p, c.centre) <= c.zone)
    .sort((a, b) => distance(r.p, a.centre) - distance(r.p, b.centre));
  const points = fixes.filter((f) => possible(f.systeme) && distance(r.p, f.pos) < PRES_D_UN_LIEU);
  const trouves = new Set([...astres.map((c) => c.systeme), ...points.map((f) => f.systeme)]);
  const s = systeme ?? (trouves.size === 1 ? [...trouves][0] : null);
  if (!s) return null;
  const c = astres.find((x) => x.systeme === s);
  const station = points.some((f) => f.systeme === s && distance(r.p, f.pos) < PRES_D_UNE_STATION);
  return c && !station ? { systeme: s, corps: c.id, pos: versCorps(c, r.p, r.le) } : { systeme: s, corps: null, pos: r.p };
}

/** Où est l'endroit dans le système à cet instant ; null si son astre n'est pas dans le paquet. */
export function positionDe(a: Ancre, corps: Corps[], le: number): Vec3 | null {
  if (!a.corps) return a.pos;
  const c = corps.find((x) => x.id === a.corps);
  return c ? versSysteme(c, a.pos, le) : null;
}
