// Repères : où l'on est mort, et comment dire le retour, à l'oreille et sur le HUD. Fonctions pures.
import { titreRepere, type Ancre, type Releve, type Repere, type Retour } from '@copilote/entraide';
import { formatDistance } from '@copilote/ui';
import { distanceDite, enLettres } from '@copilote/voix';

/** La distance d'un repère : à pied, 1,2 et 1,8 km ne sont pas la même marche. */
export const distanceRepere = (m: number) => (m >= 1000 && m < 99_950 ? `${(m / 1000).toFixed(1).replace('.', ',')}\u00a0km` : formatDistance(m).replace(' ', '\u00a0'));

/** Le jeu dresse l'inventaire du corps un peu après la mort : on regarde où l'on était juste avant. */
const RECUL_MORT_MS = 10_000;
/** Une position plus vieille ne dit plus où l'on est mort. */
const FRAICHEUR_MORT_MS = 10 * 60_000;

export function repereDeMort(ts: number, dernier: Releve | null, ancre: Ancre | null, lieux: { le: number; ancre: Ancre | null }[]): Pick<Repere, 'ancre' | 'approximatif' | 'note'> | null {
  if (dernier && ancre && dernier.le <= ts && ts - dernier.le <= FRAICHEUR_MORT_MS) {
    const min = Math.round((ts - dernier.le) / 60_000);
    return { ancre, approximatif: false, note: min ? `Position copiée ${min} min avant` : 'Position copiée juste avant' };
  }
  const l = lieux.filter((x) => x.le <= ts - RECUL_MORT_MS).at(-1)?.ancre;
  return l ? { ancre: l, approximatif: true, note: 'D\'après le dernier lieu annoncé par le jeu' } : null;
}

/** « Douze kilomètres, tourne de trente degrés à droite. » */
export function phraseRetour(t: Retour): string {
  const d = distanceDite(t.sol?.distance ?? t.distance), v = t.marche?.virage;
  if (v === null || v === undefined) return `${d}${t.sol ? `, cap ${enLettres(Math.round(t.sol.cap))}` : ''}.`;
  return Math.abs(v) < 5 ? `${d}, tout droit.` : `${d}, ${enLettres(Math.round(Math.abs(v) / 5) * 5)} degrés à ${v > 0 ? 'droite' : 'gauche'}.`;
}

/** Au-delà, la distance affichée n'est plus d'actualité : le HUD dit son âge. */
const AGE_A_DIRE_MS = 2 * 60_000;
export function ligneRepere(r: Repere | null, t: Retour | null, le: number, maintenant: number) {
  if (!r) return null;
  if (!t) return { cle: 'Repère', texte: `${titreRepere(r)} · tape /showlocation` };
  if (t.arrive) return { cle: 'Repère', texte: `${titreRepere(r)} · tu y es` };
  const age = maintenant - le, v = t.marche?.virage;
  const sens = v != null ? (Math.abs(v) < 5 ? 'tout droit' : `${Math.round(Math.abs(v))}° à ${v > 0 ? 'droite' : 'gauche'}`) : t.sol ? `cap ${Math.round(t.sol.cap)}°` : '';
  return { cle: 'Repère', valeur: distanceRepere(t.sol?.distance ?? t.distance), texte: [sens, age > AGE_A_DIRE_MS ? `il y a ${Math.round(age / 60_000)} min` : '', titreRepere(r)].filter(Boolean).join(' · ') };
}
