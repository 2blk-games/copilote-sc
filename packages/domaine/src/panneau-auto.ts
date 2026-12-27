// Les pages du panneau du téléphone (ADR 0020) : quelle situation le joueur vit, quelle page il veut
// voir dans cette situation, et quand changer. Fonctions pures. Rien ici n'envoie quoi que ce soit au
// jeu : seule la page affichée change.
import type { EtatDirect } from './etat';
import { FENETRE_COMMERCE_MS } from './declencheurs';

export type Situation = 'combat' | 'minage' | 'saut' | 'cargaison' | 'pose' | 'vol' | 'sol' | 'pied' | 'attente';
export type Page = 'vol' | 'combat' | 'minage' | 'cargaison' | 'pied' | 'commandes' | 'mission' | 'minuteurs';
/** Une page, ou `rester` : cette situation ne change pas la page affichée. */
export type ChoixPage = Page | 'rester';
/** `attente` (jeu fermé, chargement) n'ouvre rien : la page en place attend. */
export type SituationReglable = Exclude<Situation, 'attente'>;

export const SITUATIONS: { id: SituationReglable; nom: string; quand: string }[] = [
  { id: 'combat', nom: 'Combat', quand: 'mode combat, ou missile en approche' },
  { id: 'minage', nom: 'Minage', quand: 'mode minage activé, ou au volant d\'un ROC' },
  { id: 'saut', nom: 'Saut quantique', quand: 'alignement et voyage' },
  { id: 'cargaison', nom: 'Chargement', quand: 'posé, marchandise achetée depuis peu' },
  { id: 'pose', nom: 'Posé', quand: 'aux commandes, au sol' },
  { id: 'vol', nom: 'Vol', quand: 'aux commandes, le reste du temps' },
  { id: 'sol', nom: 'Véhicule au sol', quand: 'à bord d\'un véhicule à roues' },
  { id: 'pied', nom: 'À pied', quand: 'hors du vaisseau' },
];

export const PAGES_PAR_DEFAUT: Record<SituationReglable, ChoixPage> = {
  combat: 'combat', minage: 'minage', saut: 'vol', cargaison: 'cargaison', pose: 'vol', vol: 'vol', sol: 'vol', pied: 'pied',
};

type Vu = Pick<EtatDirect, 'contexte' | 'operateur' | 'menuOuvert' | 'alarmes' | 'commerce' | 'quantum' | 'vol' | 'vaisseau' | 'pied'> & Partial<Pick<EtatDirect, 'vehiculeSol'>>;

/** Ce que vit le joueur ; null quand il est dans un menu : on ne touche à rien. */
export function situation(e: Vu, maintenant: number): Situation | null {
  if (e.menuOuvert) return null;
  if (e.contexte === 'pied' || e.contexte === 'eva') return e.pied ? 'pied' : 'attente';
  // Le jeu n'envoie pas toujours un véhicule au sol : son siège suffit à savoir quoi montrer.
  if (e.vehiculeSol && e.alarmes?.misl !== 'majeur') {
    if (e.operateur === 'minage' || e.vehiculeSol.minage) return 'minage';
    return e.operateur === 'combat' || e.operateur === 'missiles' ? 'combat' : 'sol';
  }
  if (!e.vaisseau) return e.contexte && e.pied ? 'pied' : 'attente';
  if (e.alarmes?.misl === 'majeur') return 'combat';
  if (e.operateur === 'minage') return 'minage';
  if (e.operateur === 'combat' || e.operateur === 'missiles') return 'combat';
  if (e.quantum?.etat === 'voyage' || e.quantum?.etat === 'alignement') return 'saut';
  if (e.vol?.atterri) {
    const c = e.commerce;
    return c && c.scuABord > 0 && c.dernier === 'achat' && maintenant - c.dernierLe < FENETRE_COMMERCE_MS ? 'cargaison' : 'pose';
  }
  return 'vol';
}

/** Pourquoi la page s'est ouverte seule. */
export function raisonSituation(s: Situation, e: Vu): string {
  switch (s) {
    case 'combat': return e.alarmes?.misl === 'majeur' ? 'missile en approche' : 'mode combat';
    case 'minage': return e.operateur === 'minage' || !e.vehiculeSol?.nom ? 'mode minage activé' : `au volant, ${e.vehiculeSol.nom}`;
    case 'saut': return 'saut quantique';
    case 'cargaison': return `${Math.round(e.commerce?.scuABord ?? 0)} SCU à bord`;
    case 'pose': return 'vaisseau posé';
    case 'vol': return 'aux commandes';
    case 'sol': return e.vehiculeSol?.nom ? `à bord, ${e.vehiculeSol.nom}` : 'véhicule au sol';
    case 'pied': return e.contexte === 'eva' ? 'sortie dans l\'espace' : 'à pied';
    case 'attente': return 'en attente du jeu';
  }
}

export interface Suivi {
  /** Dernière situation prise en compte. */
  situation: Situation | null;
  /** Situation différente en train de s'installer, et depuis quand (ms). */
  candidate: Situation | null;
  depuis: number;
}
export const SUIVI_VIDE: Suivi = { situation: null, candidate: null, depuis: 0 };

/** Une situation nouvelle doit tenir ce temps : un état qui clignote ne fait pas danser les pages. */
export const DELAI_MS = 700;
/** Quitter le combat demande plus : entre deux missiles, les leurres restent sous le doigt. */
export const DELAI_FIN_COMBAT_MS = 8_000;
/** La page ne change jamais sous un doigt qui vient d'appuyer. */
export const DELAI_TOUCHER_MS = 1_500;

/** Avance le suivi d'un pas. Rend le même objet si rien ne bouge ; `situation` change quand il faut ouvrir la page. */
export function avancer(s: Suivi, vue: Situation | null, maintenant: number, toucheLe: number): Suivi {
  if (vue === null || vue === s.situation) return s.candidate === null ? s : { ...s, candidate: null };
  if (vue !== s.candidate) s = { ...s, candidate: vue, depuis: maintenant };
  // Premier état connu : la page s'ouvre, elle ne change pas.
  if (s.situation === null) return { situation: vue, candidate: null, depuis: maintenant };
  const delai = s.situation === 'combat' ? DELAI_FIN_COMBAT_MS : vue === 'combat' ? 0 : DELAI_MS;
  if (maintenant - s.depuis < delai || maintenant - toucheLe < DELAI_TOUCHER_MS) return s;
  return { situation: vue, candidate: null, depuis: maintenant };
}

/** La page à ouvrir pour une situation ; null s'il faut rester où l'on est. */
export function pagePour(s: Situation, choix: Partial<Record<SituationReglable, ChoixPage>>): Page | null {
  if (s === 'attente') return null;
  const p = choix[s] ?? PAGES_PAR_DEFAUT[s];
  return p === 'rester' ? null : p;
}
