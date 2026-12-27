// Ce que les paquets du patch savent des lieux, dans les mesures de @copilote/entraide (mètres, repère
// tournant des astres), et de quoi dire un endroit en toutes lettres. Fonctions pures.
import { titre, type Atlas, type Genre, type Objet } from '@copilote/carte';
import { cap, distance, norme, vent, type Ancre, type Approche, type Corps, type PointFixe, type Vec3 } from '@copilote/entraide';
import { distanceRepere } from './reperes';

export interface PaquetRotations {
  astres: { id: string; periode_h: number; phase_deg: number }[];
  zone_rayons: number;
  marqueurs_orbitaux: { rayons: number; directions: Record<string, number[]> };
}
export interface Monde {
  atlas: Atlas;
  corps: Corps[];
  fixes: PointFixe[];
  /** Les lieux au sol de chaque astre, dans son repère. */
  lieux: Map<string, Approche[]>;
  marqueurs: Map<string, Approche[]>;
}

const metres = (km: Vec3): Vec3 => [km[0] * 1000, km[1] * 1000, km[2] * 1000];
/** Une région n'est pas un point. */
const VAGUES = new Set<Genre>(['region', 'groupe']);
/** Au-dessus de cette part du rayon, on n'est plus au sol. */
const HAUTEUR_ORBITE = 0.1;

export function construireMonde(atlas: Atlas, rot: PaquetRotations): Monde {
  const corps: Corps[] = [], lieux: Monde['lieux'] = new Map(), marqueurs: Monde['marqueurs'] = new Map();
  for (const r of rot.astres) {
    const o = atlas.objets.get(r.id);
    if (!o?.rayon_km) continue;
    const rayon = o.rayon_km * 1000;
    corps.push({ id: o.id, nom: titre(o), systeme: o.systeme, centre: metres(o.pos), rayon, periodeH: r.periode_h, phaseDeg: r.phase_deg, zone: rayon * rot.zone_rayons });
    lieux.set(o.id, atlas.parSysteme[o.systeme].filter((l) => l.surAstre === o && l.auSol && !VAGUES.has(l.genre)).map((l) => ({ nom: titre(l), pos: metres(l.pos_km) })));
    const h = rayon * rot.marqueurs_orbitaux.rayons;
    marqueurs.set(o.id, Object.entries(rot.marqueurs_orbitaux.directions).map(([nom, d]) => ({ nom, pos: [d[0] * h, d[1] * h, d[2] * h] })));
  }
  const fixes = [...atlas.objets.values()].filter((o) => !o.astre && !o.surAstre).map((o) => ({ systeme: o.systeme, pos: metres(o.pos) }));
  return { atlas, corps, fixes, lieux, marqueurs };
}

const proche = <T extends { pos: Vec3 }>(pos: Vec3, l: T[]) =>
  l.reduce<{ x: T; d: number } | null>((m, x) => { const d = distance(x.pos, pos); return !m || d < m.d ? { x, d } : m; }, null);

/** Un endroit en toutes lettres, à partir de ses seules coordonnées : « Daymar, à 12 km au nord-est de Shubin Mining Facility SCD-1 (Stanton) ». */
export function decrire(m: Monde, a: Ancre): string {
  const systeme = m.atlas.etoile(a.systeme).nom;
  const c = m.corps.find((x) => x.id === a.corps);
  if (c) {
    const altitude = norme(a.pos) - c.rayon;
    if (altitude > c.rayon * HAUTEUR_ORBITE) return `En orbite de ${c.nom}, à ${distanceRepere(altitude)} d'altitude (${systeme})`;
    const l = proche(a.pos, m.lieux.get(c.id) ?? []);
    if (!l) return `${c.nom} (${systeme})`;
    return l.d < 1500 ? `${c.nom}, à ${l.x.nom} (${systeme})` : `${c.nom}, à ${distanceRepere(l.d)} au ${vent(cap(l.x.pos, a.pos))} de ${l.x.nom} (${systeme})`.replace(/ au (est|ouest)/, " à l'$1");
  }
  const l = proche(a.pos, m.atlas.parSysteme[a.systeme].filter((o) => !o.surAstre && (o.astre || ['station', 'portail', 'lagrange'].includes(o.genre))).map((o) => ({ o, pos: metres(o.pos) })));
  if (!l) return `Espace de ${systeme}`;
  return `Espace, à ${distanceRepere(l.d)} de ${titre(l.x.o)} (${systeme})`;
}

/** L'endroit d'un lieu de la carte. Un astre entier n'a pas d'endroit : son centre, marqué comme tel par une position nulle. */
export function ancreDuLieu(o: Objet): Ancre | null {
  if (o.genre === 'etoile') return null;
  if (o.astre) return { systeme: o.systeme, corps: o.id, pos: [0, 0, 0] };
  return o.surAstre ? { systeme: o.systeme, corps: o.surAstre.id, pos: metres(o.pos_km) } : { systeme: o.systeme, corps: null, pos: metres(o.pos) };
}
/** Le repère désigne tout un astre, pas un endroit. */
export const astreEntier = (a: Ancre) => a.corps !== null && norme(a.pos) === 0;
