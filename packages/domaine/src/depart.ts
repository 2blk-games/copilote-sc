// Avant de décoller : ce que le jeu permet de vérifier à la place du joueur. Rien n'est deviné : sans la
// donnée, le point reste inconnu et le dit. Rien n'est envoyé au jeu non plus : l'app coche, le joueur agit.
import type { EtatDirect } from './etat';

export type IdPointDepart = 'portes' | 'energie' | 'moteurs' | 'boucliers' | 'survie' | 'coque' | 'hydrogene' | 'quantique' | 'pilote';

/** Un point de la liste de départ. */
export interface PointDepart {
  id: IdPointDepart;
  /** Quand c'est bon : « portes fermées ». */
  nom: string;
  /** null : le jeu ne le dit pas, ou pas maintenant. */
  bon: boolean | null;
  /** Quand ça cloche : « portes ouvertes », « hydrogène » (suivi de la part). */
  souci: string;
  /** Le niveau lu, de 0 à 1, pour un point qui en a un. */
  part?: number;
  /** Pourquoi c'est inconnu, quand on le sait. */
  attente?: string;
  /** La phrase qui le règle à la voix, dite par le joueur. */
  dire?: string;
}

export interface ReglagesDepart {
  /** Points que le joueur ne veut pas voir. */
  coupes: string[];
  /** Part de carburant à partir de laquelle un réservoir est bon. */
  carburantMin: number;
}
export const REGLAGES_DEPART: ReglagesDepart = { coupes: [], carburantMin: 0.5 };

/** Seuils : choix de l'app. */
const COQUE_MIN = 0.9;
const FORME_MIN = 0.4;

export const POINTS_DEPART: { id: IdPointDepart; nom: string }[] = [
  { id: 'energie', nom: 'Énergie allumée' }, { id: 'moteurs', nom: 'Moteurs allumés' }, { id: 'boucliers', nom: 'Boucliers allumés' }, { id: 'survie', nom: 'Support de vie allumé' },
  { id: 'portes', nom: 'Portes fermées' }, { id: 'coque', nom: 'Coque en état' }, { id: 'hydrogene', nom: 'Hydrogène' }, { id: 'quantique', nom: 'Carburant quantique' },
  { id: 'pilote', nom: 'Toi : ni faim, ni soif, ni blessure' },
];

export function verifierDepart(e: Pick<EtatDirect, 'vaisseau' | 'vol' | 'pied' | 'blessures'>, r: ReglagesDepart = REGLAGES_DEPART): PointDepart[] {
  const v = e.vaisseau, n = v?.energie, vol = e.vol, p = e.pied;
  const points: PointDepart[] = [];
  const ajouter = (id: IdPointDepart, nom: string, bon: boolean | null | undefined, souci: string, plus: Partial<PointDepart> = {}) => {
    if (!r.coupes.includes(id)) points.push({ id, nom, bon: bon ?? null, souci, ...plus });
  };
  ajouter('energie', 'énergie allumée', n?.centrales, 'énergie coupée', { dire: 'prêt au vol' });
  ajouter('moteurs', 'moteurs allumés', n?.moteurs, 'moteurs éteints', { dire: 'allume les moteurs' });
  // Navigation : les boucliers y sont baissés sans que le pilote ait rien oublié.
  const boucliers = n ? n.generateursBoucliers && n.emetteursBoucliers : null, enNav = boucliers === false && v?.modeMaitre === 'nav';
  ajouter('boucliers', 'boucliers allumés', enNav ? null : boucliers, 'boucliers éteints', { dire: 'allume les boucliers', attente: enNav ? 'baissés en mode navigation' : undefined });
  ajouter('survie', 'support de vie allumé', n?.supportVie, 'support de vie coupé');
  ajouter('portes', 'portes fermées', v?.portes && !v.portes.ouvertes, 'portes ouvertes', { dire: 'ferme les portes' });
  ajouter('coque', 'coque en état', v?.coque == null ? null : v.coque >= COQUE_MIN, 'coque', { part: v?.coque ?? undefined });
  // Moteurs coupés, le jeu ne dit pas ce qu'il reste d'hydrogène (crates/telemetrie/src/apercu.rs).
  const h = vol?.hydrogene;
  ajouter('hydrogene', 'hydrogène', h == null ? null : h >= r.carburantMin, 'hydrogène', { part: h ?? undefined, attente: vol && h == null ? 'se lit moteurs allumés' : undefined });
  const q = vol?.quantumCarburant;
  ajouter('quantique', 'carburant quantique', q == null ? null : q >= r.carburantMin, 'carburant quantique', { part: q ?? undefined });
  const maux = [p?.soif != null && p.soif < FORME_MIN ? 'soif' : '', p?.faim != null && p.faim < FORME_MIN ? 'faim' : '', e.blessures?.length ? 'blessure' : ''].filter(Boolean);
  ajouter('pilote', 'pilote en forme', maux.length ? false : p?.soif == null && p?.faim == null ? null : true, maux.join(', '));
  return points;
}

/** « portes ouvertes », « hydrogène à 30 % ». `enMots` écrit la part comme elle doit se lire ou se dire. */
export const direSouci = (p: PointDepart, enMots: (part: number) => string = (x) => `${Math.round(x * 100)}\u00a0%`) => (p.part === undefined ? p.souci : `${p.souci} à ${enMots(p.part)}`);
export const soucisDepart = (points: PointDepart[]) => points.filter((p) => p.bon === false);

/** Les systèmes mettent quelques secondes à démarrer : avant, « boucliers éteints » serait une fausse alerte. */
export const DEMARRAGE_MS = 8000;

/**
 * Dit si le joueur se prépare à partir. Posé ne suffit pas : après un atterrissage moteurs allumés, il ne
 * part pas forcément. Il se prépare quand il s'installe aux commandes d'un vaisseau posé, ou qu'il rallume les moteurs.
 */
export class SuiviDepart {
  private avant: { pilote: boolean; moteurs: boolean } | null = null;
  private prepare = false;
  private moteursLe: number | null = null;

  relever(e: Pick<EtatDirect, 'contexte' | 'vaisseau' | 'vol'>, t: number): { prepare: boolean; demarre: boolean } {
    const pilote = e.contexte === 'pilote' && !!e.vaisseau && !!e.vol, moteurs = pilote && !!e.vaisseau!.energie?.moteurs;
    if (!pilote || !e.vol!.atterri) this.prepare = false;
    else if (!this.avant?.pilote || (moteurs && !this.avant.moteurs)) this.prepare = true;
    if (!moteurs) this.moteursLe = null;
    else this.moteursLe ??= t;
    this.avant = { pilote, moteurs };
    return { prepare: this.prepare, demarre: this.prepare && this.moteursLe !== null && t - this.moteursLe >= DEMARRAGE_MS };
  }
}
