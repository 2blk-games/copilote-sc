// Dire combien de temps il reste (oxygène, faim, soif, réserve de la combinaison). Le calcul est fait une
// seule fois, côté Rust (crates/telemetrie/src/autonomie.rs) : ici, seulement les mots. Tout est « environ ».
import type { Autonomie, EtatDirect } from './etat';

/** « 40 s », « 12 min », « 1 h 40 ». */
export function dureeCourte(s: number): string {
  if (s < 5) return 'quelques secondes';
  if (s < 60) return `${Math.round(s)} s`;
  const min = Math.floor(s / 60), reste = Math.round(s % 60);
  if (min >= 60) return min % 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min / 60} h`;
  return reste && min < 5 ? `${min} min ${String(reste).padStart(2, '0')}` : `${min} min`;
}
const minutes = (m: number) => (m < 1 ? 'moins d\'une minute' : `environ ${dureeCourte(m * 60)}`);

/** Pour un téléphone, où la place manque : « environ 5 min » devient « ≈ 5 min ». */
export const resteCourt = (x: string) => x.replace('environ', '≈').replace('moins d\'une minute', '< 1 min').replace('quelques secondes', '< 5 s');

export type JaugeSuivie = 'oxygene' | 'faim' | 'soif';

/** Ce qui se lit sous une jauge : « environ 1 h 40 » ; null quand il n'y a rien à dire. */
export function resteJauge(a: Autonomie | null | undefined, j: JaugeSuivie): string | null {
  if (!a) return null;
  if (j === 'oxygene') return a.oxygeneS == null ? null : a.oxygeneS < 5 ? 'quelques secondes' : `environ ${dureeCourte(a.oxygeneS)}`;
  const m = j === 'faim' ? a.faimMin : a.soifMin;
  return m == null ? null : minutes(m);
}

export interface ReserveAir {
  /** Ce que mesure la valeur : sans sortie déjà mesurée, seulement le temps passé dehors. */
  nom: 'Réserve d\'air' | 'Casque depuis';
  /** Ce qu'il faut lire en premier : ce qui reste si on le sait, sinon le temps déjà passé. */
  valeur: string;
  /** D'où vient ce chiffre. */
  detail: string;
  /** Plus que deux minutes, ou l'oxygène descend déjà. */
  bas: boolean;
}

/** L'air de la combinaison, hors d'une atmosphère respirable. Le jeu ne transmet pas sa réserve. */
export function reserveAir(a: Autonomie | null | undefined): ReserveAir | null {
  const c = a?.combinaison;
  if (!c) return null;
  const depuis = c.depuisMin < 1 ? 'moins d\'une minute' : dureeCourte(c.depuisMin * 60);
  if (a!.oxygeneS != null) return { nom: 'Réserve d\'air', valeur: 'Vide', detail: `après ${depuis} dehors`, bas: true };
  if (c.resteMin == null) return { nom: 'Casque depuis', valeur: depuis, detail: 'le jeu ne transmet pas ta réserve d\'air', bas: false };
  return { nom: 'Réserve d\'air', valeur: minutes(c.resteMin), detail: `dehors depuis ${depuis}, d'après tes sorties`, bas: c.resteMin <= RESERVE_BASSE_MIN };
}

/** Choix de l'app : le temps de rentrer. */
export const RESERVE_BASSE_MIN = 2;

/** L'oxygène du sang descend pour de bon : il faut de l'air. Un simple essoufflement reste au-dessus. */
export const oxygeneTombe = (e: Partial<Pick<EtatDirect, 'pied' | 'autonomie'>>) => e.autonomie?.oxygeneS != null && (e.pied?.oxygene ?? 1) < 0.9;
