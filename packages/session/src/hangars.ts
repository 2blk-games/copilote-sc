// Les hangars exécutifs de Pyro : où en est leur cycle, quand ils rouvrent, et comment le recaler en
// regardant les lampes. Fonctions pures ; durées et ancre viennent de donnees/patchs/<version>/hangars-executifs.json.
// Le cycle : fermé (lampes rouges, une passe au vert à intervalle régulier), ouvert (lampes vertes, une s'éteint
// à intervalle régulier), puis tout éteint quelques minutes.

export type PhaseHangar = 'ferme' | 'ouvert' | 'eteint';
export interface PaquetHangars {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: 'haute' | 'moyenne' | 'faible';
  /** L'identifiant du lieu dans carte.json. */
  lieu: string;
  lampes: number;
  phases: { id: PhaseHangar; duree_ms: number }[];
  ancre: { ouverture: string; serveur: string; url: string };
}
export interface CycleHangar { ferme: number; ouvert: number; eteint: number; total: number; lampes: number }
export const cycleDe = (p: PaquetHangars): CycleHangar => {
  const d = (id: PhaseHangar) => p.phases.find((x) => x.id === id)?.duree_ms ?? 0;
  return { ferme: d('ferme'), ouvert: d('ouvert'), eteint: d('eteint'), total: d('ferme') + d('ouvert') + d('eteint'), lampes: p.lampes };
};

export type Lampe = 'verte' | 'rouge' | 'eteinte';
export interface EtatHangars {
  phase: PhaseHangar;
  lampes: Lampe[];
  /** Début de l'ouverture en cours, ou de la prochaine (ms). */
  ouverture: number;
  fermeture: number;
  /** Fin de la phase en cours (ms) et part déjà passée, de 0 à 1. */
  finPhase: number;
  part: number;
  /** Quand une lampe change (ms). */
  prochaineLampe: number;
}

const modulo = (a: number, b: number) => ((a % b) + b) % b;

/** `ouverture` : l'heure d'une ouverture connue, passée ou future (ms). */
export function etatHangars(c: CycleHangar, ouverture: number, maintenant: number): EtatHangars {
  const depuis = modulo(maintenant - ouverture, c.total), debut = maintenant - depuis;
  if (depuis < c.ouvert) {
    const pas = c.ouvert / c.lampes, eteintes = Math.floor(depuis / pas);
    return {
      phase: 'ouvert', lampes: Array.from({ length: c.lampes }, (_, i) => (i < c.lampes - eteintes ? 'verte' : 'eteinte')),
      ouverture: debut, fermeture: debut + c.ouvert, finPhase: debut + c.ouvert, part: depuis / c.ouvert, prochaineLampe: debut + (eteintes + 1) * pas,
    };
  }
  const prochaine = debut + c.total;
  if (depuis < c.ouvert + c.eteint) {
    const fin = debut + c.ouvert + c.eteint;
    return { phase: 'eteint', lampes: Array.from({ length: c.lampes }, () => 'eteinte'), ouverture: prochaine, fermeture: prochaine + c.ouvert, finPhase: fin, part: (depuis - c.ouvert) / c.eteint, prochaineLampe: fin };
  }
  const ferme = depuis - c.ouvert - c.eteint, pas = c.ferme / c.lampes, vertes = Math.min(c.lampes - 1, Math.floor(ferme / pas));
  return {
    phase: 'ferme', lampes: Array.from({ length: c.lampes }, (_, i) => (i < vertes ? 'verte' : 'rouge')),
    ouverture: prochaine, fermeture: prochaine + c.ouvert, finPhase: prochaine, part: ferme / c.ferme, prochaineLampe: prochaine - (c.lampes - vertes - 1) * pas,
  };
}

/** Les prochaines ouvertures, celle en cours comprise. */
export function ouvertures(c: CycleHangar, ouverture: number, maintenant: number, nombre: number): { debut: number; fin: number }[] {
  const premiere = etatHangars(c, ouverture, maintenant).ouverture;
  return Array.from({ length: nombre }, (_, i) => ({ debut: premiere + i * c.total, fin: premiere + i * c.total + c.ouvert }));
}

/** Ce que le joueur voit : tant de lampes vertes, les autres rouges (fermé) ou éteintes (ouvert). */
export interface LampesVues { vertes: number; autres: 'rouges' | 'eteintes' }

/** Tous les états qu'on peut voir aux lampes, dans l'ordre du cycle. */
export function etatsVisibles(lampes: number): LampesVues[] {
  return [
    ...Array.from({ length: lampes }, (_, i): LampesVues => ({ vertes: i, autres: 'rouges' })),
    ...Array.from({ length: lampes + 1 }, (_, i): LampesVues => ({ vertes: lampes - i, autres: 'eteintes' })),
  ];
}

/** L'instant où ces lampes s'allument, compté depuis l'ouverture, et combien de temps elles restent ainsi. */
function fenetre(c: CycleHangar, v: LampesVues): { debut: number; duree: number } {
  if (v.autres === 'rouges') return { debut: -(c.lampes - v.vertes) * (c.ferme / c.lampes), duree: c.ferme / c.lampes };
  if (v.vertes === 0) return { debut: c.ouvert, duree: c.eteint };
  return { debut: (c.lampes - v.vertes) * (c.ouvert / c.lampes), duree: c.ouvert / c.lampes };
}

export interface Recalage {
  /** L'ouverture recalée (ms). */
  ouverture: number;
  /** De combien le vrai cycle peut encore s'écarter, au plus (ms). 0 quand une lampe vient de changer. */
  marge: number;
  /** Ce que le recalage a déplacé (ms) ; 0 si les lampes confirment ce qui était prévu. */
  decalage: number;
}

/**
 * Recale le cycle sur les lampes vues. Si une lampe vient de changer, l'heure est exacte. Sinon rien ne
 * bouge quand ce qui était prévu montre déjà ces lampes ; autrement on se place au milieu de l'état vu, là où
 * l'erreur possible est la plus petite.
 */
export function recaler(c: CycleHangar, ouverture: number, maintenant: number, vues: LampesVues, vientDeChanger: boolean): Recalage {
  const f = fenetre(c, vues);
  // Où en est le cycle prévu par rapport au début de cet état, au plus proche dans un sens ou dans l'autre.
  const brut = modulo(maintenant - ouverture - f.debut, c.total);
  const ecart = brut > c.total / 2 + f.duree / 2 ? brut - c.total : brut;
  // À une milliseconde du bord, l'arrondi des calculs peut faire croire à l'état voisin.
  const voulu = vientDeChanger ? 0 : ecart >= 0 && ecart < f.duree - 1 ? ecart : f.duree / 2;
  const decalage = ecart - voulu;
  return { ouverture: ouverture + decalage, marge: vientDeChanger ? 0 : Math.max(voulu, f.duree - voulu), decalage };
}
