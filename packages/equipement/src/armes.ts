// Calculs sur une arme, à partir de sa fiche seule. Ce sont les valeurs de base du jeu : ni la surchauffe,
// ni le condensateur du vaisseau, ni les réglages de puissance ne sont comptés, et l'app le dit à l'écran.
import type { Arme, Degats } from './types';

export const GENRES_DEGATS: Record<string, string> = {
  physique: 'Physique', energie: 'Énergie', distorsion: 'Distorsion',
  thermique: 'Thermique', biochimique: 'Biochimique', etourdissement: 'Étourdissement',
};

export const somme = (d: Degats | undefined) => Object.values(d ?? {}).reduce((s, v) => s + v, 0);

/** Les fiches donnent-elles ses dégâts ? Celles des armes à distorsion portent zéro : c'est « inconnu », pas « aucun ». */
export const degatsConnus = (a: Arme) => somme(a.mode === 'faisceau' ? a.degats_s : a.degats_tir) > 0;

/** Dégâts d'un tir (tous les plombs d'un canon à dispersion comptés) ; null pour un faisceau ou des dégâts inconnus. */
export function alpha(a: Arme): number | null {
  return a.mode === 'faisceau' || !degatsConnus(a) ? null : somme(a.degats_tir);
}

/** Dégâts d'une pression sur la détente : une salve compte tous ses tirs. */
export function pression(a: Arme): number | null {
  const d = alpha(a);
  return d === null ? null : d * (a.mode === 'salve' ? a.salve ?? 1 : 1);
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

/** Dégâts par seconde, par genre de dégâts ; null si la cadence ou les dégâts ne sont pas connus. */
export function dpsParGenre(a: Arme): Degats | null {
  if (!degatsConnus(a)) return null;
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
  return aMunitions(a) && t ? a.munitions! / t : null;
}

/** Genre de dégâts principal de l'arme. */
export function genrePrincipal(a: Arme): string | null {
  const d = a.mode === 'faisceau' ? a.degats_s : a.degats_tir;
  const tri = Object.entries(d ?? {}).sort((x, y) => y[1] - x[1]);
  return tri[0]?.[1] ? tri[0][0] : null;
}

/**
 * Retire les armes en tout point pareilles (même nom, même taille, mêmes chiffres : éditions de collection, livrées).
 * Entre jumelles, on garde celle citée dans `garder`, sinon la première.
 */
export function sansJumelles(armes: Arme[], garder: (string | undefined)[] = []): Arme[] {
  const cites = new Set(garder.filter((x): x is string => !!x).map((x) => x.toLowerCase()));
  const cle = (a: Arme) => JSON.stringify([a.nom, a.taille, a.mode, !!a.propre, a.degats_tir, a.degats_s, a.plombs, a.cadence_tr_min, a.charge_s, a.repos_s, a.vitesse_m_s, a.duree_vie_s, a.munitions]);
  const vues = new Set(armes.filter((a) => cites.has(a.id.toLowerCase())).map(cle));
  return armes.filter((a) => {
    if (cites.has(a.id.toLowerCase())) return true;
    const k = cle(a);
    return !vues.has(k) && !!vues.add(k);
  });
}

/** Arme à munitions (à réarmer) ou à énergie (qui se recharge seule). Un faisceau est à énergie, même si sa fiche porte une réserve. */
export const aMunitions = (a: Arme) => !!a.munitions && a.mode !== 'faisceau';

export const nomAffiche = (f: { nom: string; nom_fr?: string | null }, fr = true) => (fr && f.nom_fr ? f.nom_fr : f.nom);
