// Revenir à un repère : distance, cap à suivre et, avec deux relevés, de combien tourner.
import { distance, ecart, norme, positionDe, versCorps, type Ancre, type Corps, type Releve, type Vec3 } from './position';

const DEG = 180 / Math.PI;
/** En dessous, deux relevés sont le même endroit : pas de direction. */
const PAS_MIN = 20;
/** Au-delà, l'ancien relevé ne dit plus où l'on va. */
const AGE_MAX_MS = 5 * 60_000;
/** On est arrivé. */
export const ARRIVE_M = 50;

export interface Retour {
  /** En ligne droite. */
  distance: number;
  /** Sur le même astre : distance le long du sol, cap (0 nord, 90 est) et différence d'altitude. */
  sol: { distance: number; cap: number; denivele: number } | null;
  /** Où l'on allait entre les deux derniers relevés ; null à l'arrêt, ou sans relevé récent. */
  marche: { vitesse: number; /** Degrés à tourner, à droite si positif ; null hors du sol. */ virage: number | null; /** Secondes jusqu'au repère à cette allure ; null si l'on ne s'en rapproche pas. */ arriveeS: number | null } | null;
  arrive: boolean;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Cap de `a` vers `b` sur une sphère, le nord étant l'axe z (OM-1). */
export function cap(a: Vec3, b: Vec3): number {
  const nord = a[2] >= 0 ? 0 : 180;
  const est: Vec3 = [-a[1], a[0], 0], n = norme(est);
  if (n < 1e-6) return nord;
  const e: Vec3 = [est[0] / n, est[1] / n, 0], r = norme(a), h: Vec3 = [a[0] / r, a[1] / r, a[2] / r];
  const no: Vec3 = [h[1] * e[2] - h[2] * e[1], h[2] * e[0] - h[0] * e[2], h[0] * e[1] - h[1] * e[0]];
  const d = ecart(b, a);
  return (Math.atan2(dot(d, e), dot(d, no)) * DEG + 360) % 360;
}

/** Distance le long du sol. */
export function arc(a: Vec3, b: Vec3, rayon: number): number {
  const c: Vec3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return Math.atan2(norme(c), dot(a, b)) * rayon;
}

/** Entre −180 et 180. */
export const angleCourt = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

export function revenir(vers: Ancre, ici: Releve, ou: Ancre, corps: Corps[], avant: Releve | null = null): Retour | null {
  if (vers.systeme !== ou.systeme) return null;
  const cible = positionDe(vers, corps, ici.le);
  if (!cible) return null;
  const c = vers.corps && vers.corps === ou.corps ? corps.find((x) => x.id === vers.corps) : undefined;
  const d = distance(ici.p, cible);
  const sol = c ? { distance: arc(ou.pos, vers.pos, c.rayon), cap: cap(ou.pos, vers.pos), denivele: norme(vers.pos) - norme(ou.pos) } : null;
  let marche: Retour['marche'] = null;
  const dt = avant ? (ici.le - avant.le) / 1000 : 0;
  if (avant && dt >= 1 && dt * 1000 <= AGE_MAX_MS) {
    // Sur un astre, on compare dans son repère : sinon la rotation passerait pour un déplacement.
    const la = c ? versCorps(c, avant.p, avant.le) : avant.p, maintenant = c ? ou.pos : ici.p, but = c ? vers.pos : cible;
    const pas = distance(la, maintenant);
    if (pas >= PAS_MIN) {
      const approche = (distance(la, but) - d) / dt;
      marche = { vitesse: pas / dt, virage: sol ? angleCourt(sol.cap - cap(la, maintenant)) : null, arriveeS: approche > 0.5 ? d / approche : null };
    }
  }
  return { distance: d, sol, marche, arrive: d < ARRIVE_M };
}

const VENTS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
export const vent = (capDeg: number) => VENTS[Math.round(capDeg / 45) % 8];

/** Un point qu'on peut viser en saut : un lieu de la carte ou un marqueur orbital, dans le repère de l'astre. */
export interface Approche { nom: string; pos: Vec3 }
/** Le meilleur point où sauter avant de finir à vue : le plus proche du repère. */
export function approche(vers: Ancre, points: Approche[], corps: Corps[]): { nom: string; distance: number; cap: number } | null {
  const c = corps.find((x) => x.id === vers.corps);
  if (!c || !points.length) return null;
  const [mieux] = points.map((p) => ({ p, d: distance(p.pos, vers.pos) })).sort((a, b) => a.d - b.d);
  return { nom: mieux.p.nom, distance: mieux.d, cap: cap(mieux.p.pos, vers.pos) };
}

/** Les dangers posés près d'un trajet fait de segments droits, dans un même système. */
export function surLeTrajet<T extends { ancre: Ancre }>(dangers: T[], segments: { systeme: string; a: Vec3; b: Vec3 }[], corps: Corps[], le: number, marge = 2_000_000): T[] {
  return dangers.filter((x) => {
    const p = positionDe(x.ancre, corps, le);
    return !!p && segments.some((s) => {
      if (s.systeme !== x.ancre.systeme) return false;
      const ab = ecart(s.b, s.a), l2 = dot(ab, ab);
      const t = l2 ? Math.max(0, Math.min(1, dot(ecart(p, s.a), ab) / l2)) : 0;
      return distance(p, [s.a[0] + ab[0] * t, s.a[1] + ab[1] * t, s.a[2] + ab[2] * t]) < marge;
    });
  });
}
