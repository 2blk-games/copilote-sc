// Distances et trajets, en ligne droite d'un point à l'autre et par les portails entre systèmes.
import { add, dot, mul, norme, sub, SYSTEMES, type Atlas, type IdSysteme, type Objet } from './modele';

export type Etape =
  | { type: 'vol'; systeme: IdSysteme; a: Objet; b: Objet; km: number }
  | { type: 'saut'; systeme: IdSysteme; vers: IdSysteme };

export interface Trajet { km: number; etapes: Etape[]; sauts: number }

const ecart = (a: Objet, b: Objet) => norme(sub(a.pos, b.pos));

/** La station du portail, où l'on arrive vraiment, sinon le portail. */
export const stationDuPortail = (atlas: Atlas, p: Objet) =>
  atlas.parSysteme[p.systeme].find((o) => o.repere === p.id && o.genre === 'station') ?? p;

export const portailVers = (atlas: Atlas, de: IdSysteme, vers: IdSysteme) => atlas.portails.find((o) => o.systeme === de && o.vers === vers);

export function trajet(atlas: Atlas, de: Objet, vers: Objet): Trajet | null {
  const tiers = SYSTEMES.filter((s) => s !== de.systeme && s !== vers.systeme);
  const chemins: IdSysteme[][] = de.systeme === vers.systeme ? [[de.systeme]] : [[de.systeme, vers.systeme], ...tiers.map((t) => [de.systeme, t, vers.systeme])];
  let mieux: Trajet | null = null;
  for (const chemin of chemins) {
    const etapes: Etape[] = [];
    let ici = de, km = 0, possible = true;
    for (let i = 0; i < chemin.length - 1; i++) {
      const sortie = portailVers(atlas, chemin[i], chemin[i + 1]), entree = portailVers(atlas, chemin[i + 1], chemin[i]);
      if (!sortie || !entree) { possible = false; break; }
      const b = stationDuPortail(atlas, sortie), d = ecart(ici, b);
      etapes.push({ type: 'vol', systeme: chemin[i], a: ici, b, km: d }, { type: 'saut', systeme: chemin[i], vers: chemin[i + 1] });
      km += d;
      ici = stationDuPortail(atlas, entree);
    }
    if (!possible) continue;
    const d = ecart(ici, vers);
    etapes.push({ type: 'vol', systeme: vers.systeme, a: ici, b: vers, km: d });
    km += d;
    if (!mieux || km < mieux.km) mieux = { km, etapes, sauts: chemin.length - 1 };
  }
  return mieux;
}

/**
 * Ce qu'il reste d'un trajet depuis la position annoncée. En plein espace le jeu ne nomme que le système :
 * on garde alors le trajet prévu à partir de ce système, au lieu de le faire partir de l'étoile.
 */
export function trajetRestant(atlas: Atlas, de: Objet, vers: Objet, ici: Objet | null): Trajet | null {
  if (!ici) return trajet(atlas, de, vers);
  if (ici.genre === 'etoile') {
    const t = trajet(atlas, de, vers);
    const i = t?.etapes.findIndex((e) => e.type === 'vol' && e.systeme === ici.systeme) ?? -1;
    if (t && i >= 0) {
      const etapes = t.etapes.slice(i);
      return { etapes, km: etapes.reduce((n, e) => n + (e.type === 'vol' ? e.km : 0), 0), sauts: etapes.filter((e) => e.type === 'saut').length };
    }
  }
  return trajet(atlas, ici, vers);
}

/** Trie du plus proche au plus lointain, trajets par les portails compris. */
export const parDistance = (atlas: Atlas, de: Objet, objets: Objet[]) =>
  objets.map((o) => ({ o, km: o === de ? 0 : trajet(atlas, de, o)?.km ?? Infinity })).sort((a, b) => a.km - b.km);

/**
 * Un vol en ligne droite entre deux points du même système traverse-t-il l'étoile ? `marge` : combien de rayons
 * d'étoile compter comme trop près. Le jeu ne l'interdit pas toujours (bug reconnu par CIG).
 */
export function traverseEtoile(atlas: Atlas, a: Objet, b: Objet, marge = 1.05): boolean {
  if (a.systeme !== b.systeme || a.genre === 'etoile' || b.genre === 'etoile') return false;
  const etoile = atlas.etoile(a.systeme), rayon = (etoile.rayon_km ?? 0) * marge;
  if (!rayon) return false;
  const d = sub(b.pos, a.pos), l2 = dot(d, d);
  if (!l2) return false;
  const t = Math.min(1, Math.max(0, dot(sub(etoile.pos, a.pos), d) / l2));
  return norme(sub(add(a.pos, mul(d, t)), etoile.pos)) < rayon;
}

/** L'étape qui contourne l'étoile en rallongeant le moins : une station ou une planète d'où les deux vols passent au large. */
export function detourEtoile(atlas: Atlas, a: Objet, b: Objet): { par: Objet; enPlusKm: number } | null {
  if (!traverseEtoile(atlas, a, b)) return null;
  let mieux: { par: Objet; km: number } | null = null;
  for (const o of atlas.parSysteme[a.systeme]) {
    if ((o.genre !== 'station' && o.genre !== 'planete') || o === a || o === b) continue;
    const km = ecart(a, o) + ecart(o, b);
    if ((!mieux || km < mieux.km) && !traverseEtoile(atlas, a, o, 1.5) && !traverseEtoile(atlas, o, b, 1.5)) mieux = { par: o, km };
  }
  return mieux && { par: mieux.par, enPlusKm: mieux.km - ecart(a, b) };
}
