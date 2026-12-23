// Calculs sur une arme, à partir de sa fiche seule. Ce sont les valeurs de base du jeu : ni la surchauffe,
// ni le condensateur du vaisseau, ni les réglages de puissance ne sont comptés, et l'app le dit à l'écran.
import type { Arme, Degats } from './types';

export const GENRES_DEGATS: Record<string, string> = {
  physique: 'Physique', energie: 'Énergie', distorsion: 'Distorsion',
  thermique: 'Thermique', biochimique: 'Biochimique', etourdissement: 'Étourdissement',
};

export const somme = (d: Degats | undefined) => Object.values(d ?? {}).reduce((s, v) => s + v, 0);

/** Dégâts d'une pression sur la détente (tous les plombs d'un canon à dispersion comptés). */
export function alpha(a: Arme): number | null {
  return a.mode === 'faisceau' ? null : somme(a.degats_tir);
}

/** Tirs par seconde en tenant la détente ; null si la fiche ne permet pas de le dire (salve). */
export function tirsParSeconde(a: Arme): number | null {
  if (a.mode === 'charge') {
    const cycle = (a.charge_s ?? 0) + (a.repos_s ?? 0);
    return cycle > 0 ? 1 / cycle : null;
  }
  if (a.mode === 'coup' || a.mode === 'rafale') return a.cadence_tr_min ? a.cadence_tr_min / 60 : null;
  return null;
}

/** Dégâts par seconde, par genre de dégâts ; null si la cadence n'est pas connue. */
export function dpsParGenre(a: Arme): Degats | null {
  if (a.mode === 'faisceau') return { ...(a.degats_s ?? {}) };
  const t = tirsParSeconde(a);
  if (t === null) return null;
  return Object.fromEntries(Object.entries(a.degats_tir ?? {}).map(([g, v]) => [g, v * t]));
}

export function dps(a: Arme): number | null {
  const d = dpsParGenre(a);
  return d ? somme(d) : null;
}

/** Portée en mètres : distance parcourue par le projectile avant de disparaître, ou portée pleine du faisceau. */
export function portee(a: Arme): number | null {
  if (a.mode === 'faisceau') return a.portee_pleine_m ?? null;
  return a.vitesse_m_s && a.duree_vie_s ? a.vitesse_m_s * a.duree_vie_s : null;
}

/** Secondes de tir continu avant d'avoir vidé les munitions ; null pour une arme à énergie. */
export function autonomie(a: Arme): number | null {
  const t = tirsParSeconde(a);
  return a.munitions && t ? a.munitions / t : null;
}

/** Genre de dégâts principal de l'arme. */
export function genrePrincipal(a: Arme): string | null {
  const d = a.mode === 'faisceau' ? a.degats_s : a.degats_tir;
  const tri = Object.entries(d ?? {}).sort((x, y) => y[1] - x[1]);
  return tri[0]?.[0] ?? null;
}

/** Arme à munitions (à réarmer) ou à énergie (qui se recharge seule). */
export const aMunitions = (a: Arme) => !!a.munitions;

export const nomAffiche = (f: { nom: string; nom_fr?: string | null }, fr = true) => (fr && f.nom_fr ? f.nom_fr : f.nom);
