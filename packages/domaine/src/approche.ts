// Près du sol : ce qui mérite un mot pendant une descente, et ce qu'on dit d'un posé. Fonctions pures,
// à partir de `etat.approche` et `etat.dernierPose` (mesurés dans crates/telemetrie/src/sol.rs).
// Les seuils sont des choix de l'app, pas des valeurs du jeu.
import type { EtatDirect, Pose } from './etat';

/** Les hauteurs qu'on peut faire annoncer, en mètres, et celles d'origine. */
export const PALIERS_POSSIBLES = [200, 100, 50, 30, 20, 10, 5] as const;
export const PALIERS = [100, 50, 20, 10];

type Vue = Pick<EtatDirect, 'contexte' | 'operateur' | 'vol' | 'approche'>;

/** Ces métiers se font près du sol sans vouloir s'y poser. */
const METIERS = ['minage', 'scan', 'recuperation', 'ravitaillement'];
const pilote = (e: Vue) => e.contexte === 'pilote' && !!e.vol && !e.vol.atterri && !!e.approche && !METIERS.includes(e.operateur ?? '');
const trainDehors = (e: Vue) => e.vol?.train === 'sorti' || e.vol?.train === 'sortie';

const BAS_M = 60;
const LENT_MS = 40;
/** Bas, lent et en descente : quelqu'un qui passe au ras du sol ou se bat ne fait pas les trois. */
const descendLentement = (e: Vue) => e.approche!.hauteurM < BAS_M && e.approche!.descenteMs >= 1 && e.vol!.vitesseMs < LENT_MS;

/** Le pilote est en train de se poser : train dehors, ou vaisseau sans train qui descend lentement. */
export const sePose = (e: Vue): boolean => pilote(e) && (trainDehors(e) || (e.vol!.train === null && descendLentement(e)));

/** Il va se poser sur le ventre. */
export const trainOublie = (e: Vue): boolean =>
  pilote(e) && (e.vol!.train === 'rentre' || e.vol!.train === 'rentree') && descendLentement(e) && e.operateur !== 'combat' && e.operateur !== 'missiles';

const DESCENTE_FORTE_MS = 5;
const AVANT_CONTACT_S = 4;
/** Moins de quatre secondes avant le sol à cette allure. */
export const descendTropVite = (e: Vue): boolean =>
  sePose(e) && e.approche!.descenteMs >= DESCENTE_FORTE_MS && e.approche!.hauteurM < e.approche!.descenteMs * AVANT_CONTACT_S;

/** Rend la hauteur qui vient d'être passée en descendant. Un palier ne revient qu'après être nettement remonté. */
export class SuiviPaliers {
  private avant: number | null = null;
  private passes = new Set<number>();

  relever(e: Vue, paliers: readonly number[]): number | null {
    if (!sePose(e)) {
      this.avant = null;
      this.passes.clear();
      return null;
    }
    const h = e.approche!.hauteurM, avant = this.avant;
    this.avant = h;
    for (const p of this.passes) if (h > p * 1.2 + 3) this.passes.delete(p);
    if (avant === null) return null;
    const franchis = paliers.filter((p) => avant > p && h <= p && !this.passes.has(p));
    franchis.forEach((p) => this.passes.add(p));
    // Deux paliers d'un coup : seul le plus bas est encore vrai.
    return franchis.length ? Math.min(...franchis) : null;
  }
}

export type NotePose = 'plume' | 'douceur' | 'correct' | 'ferme' | 'dur';
export const NOTES_POSE: Record<NotePose, { nom: string; dire: string; ton: 'ok' | 'neutre' | 'attention' | 'danger' }> = {
  plume: { nom: 'Comme une plume', dire: 'Comme une plume.', ton: 'ok' },
  douceur: { nom: 'En douceur', dire: 'En douceur.', ton: 'ok' },
  correct: { nom: 'Correct', dire: 'Correct.', ton: 'neutre' },
  ferme: { nom: 'Un peu ferme', dire: 'Un peu ferme.', ton: 'attention' },
  dur: { nom: 'Rude', dire: 'Posé rude.', ton: 'danger' },
};
const ORDRE: NotePose[] = ['plume', 'douceur', 'correct', 'ferme', 'dur'];
const BORNES = [0.5, 1.5, 3, 6];

/** La douceur d'un posé : la vitesse de descente d'abord ; un rebond ou une glissade coûtent un cran, de la coque perdue mène au pire. */
export function noterPose(p: Pick<Pose, 'descenteMs' | 'deriveMs' | 'rebonds' | 'coquePerdue'>): NotePose {
  if (p.coquePerdue >= 0.01) return 'dur';
  const base = BORNES.filter((b) => p.descenteMs > b).length;
  return ORDRE[Math.min(ORDRE.length - 1, base + Math.min(1, p.rebonds) + (p.deriveMs > 3 ? 1 : 0))];
}
