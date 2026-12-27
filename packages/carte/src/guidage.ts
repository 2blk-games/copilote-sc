// Suivre un trajet pendant le vol : l'étape à viser dans la carte du jeu, et où l'on en est. Fonctions
// pures sur des données simples : la fenêtre principale, le HUD et le téléphone lisent le même plan.
// Rien ici n'envoie quoi que ce soit au jeu.
import { nomEnJeu, SYSTEMES, titre, type Atlas, type IdSysteme, type Objet } from './modele';
import { aplatir, nomsConnus } from './recherche';
import { trajet } from './trajet';

export interface EtapeGuidee {
  /** Le nom que la carte du jeu affiche, à chercher tel quel. */
  nom: string;
  /** Le nom que l'app affiche ailleurs. */
  titre: string;
  systeme: IdSysteme;
  km: number;
  /** Noms aplatis de l'étape, puis de ce qui la contient (sa planète, son portail). */
  noms: string[];
  autour: string[];
  /** Système où mène le portail de cette étape ; null pour l'arrivée. */
  puis: string | null;
}

export interface PlanGuidage {
  de: string;
  vers: string;
  etapes: EtapeGuidee[];
  index: number;
  /** On part déjà de l'intérieur de l'arrivée (de New Babbage vers microTech) : y être ne prouve rien. */
  dedans: boolean;
}

export function planifierGuidage(atlas: Atlas, de: Objet, vers: Objet): PlanGuidage | null {
  const t = trajet(atlas, de, vers);
  if (!t) return null;
  const etapes = t.etapes.flatMap((e, i): EtapeGuidee[] => {
    if (e.type !== 'vol') return [];
    const autour: string[] = [];
    for (let p = e.b.parent; p && p.genre !== 'etoile'; p = p.parent) autour.push(...nomsConnus(p));
    const saut = t.etapes[i + 1];
    return [{ nom: nomEnJeu(e.b), titre: titre(e.b), systeme: e.systeme, km: e.km, noms: nomsConnus(e.b), autour, puis: saut?.type === 'saut' ? atlas.etoile(saut.vers).nom : null }];
  });
  let dedans = false;
  for (let p: Objet | null = de; p; p = p.parent) if (p === vers) dedans = true;
  return { de: de.id, vers: vers.id, etapes, index: 0, dedans };
}

/** Ce que le jeu annonce, et que le guidage regarde. */
export interface SignauxJeu {
  /** Du système au lieu précis. */
  chemin: string[];
  quantum: { etat: string; destination: string | null } | null;
}

/**
 * `viser` : étape à choisir dans la carte du jeu ; `regle` : le vaisseau la vise ; `voyage` : en saut vers elle,
 * ou vers un lieu que le jeu ne nomme pas (les stations, en 5.0) ;
 * `portail` : arrivé au portail, à traverser ; `arrive` : au bout.
 */
export type PhaseGuidage = 'viser' | 'regle' | 'voyage' | 'portail' | 'arrive';

export interface Guidage {
  index: number;
  etape: EtapeGuidee;
  phase: PhaseGuidage;
  /** Le vaisseau vise autre chose que l'étape. */
  autre: string | null;
  /** Le joueur est dans un système par où le trajet ne passe pas : à recalculer. */
  horsTrajet: boolean;
}

/** Le premier nom du chemin est celui du système (« Stanton », « Stanton System »). */
const systemeDe = (chemin: string[]) => {
  const mots = aplatir(chemin[0]).split(' ');
  return SYSTEMES.find((s) => mots.includes(s)) ?? null;
};

export function lireGuidage(plan: PlanGuidage, jeu: SignauxJeu): Guidage {
  const systeme = systemeDe(jeu.chemin);
  const trouve = systeme ? plan.etapes.findIndex((e) => e.systeme === systeme) : plan.index;
  const index = Math.min(trouve < 0 ? plan.index : trouve, plan.etapes.length - 1);
  const etape = plan.etapes[index], horsTrajet = trouve < 0;
  const destination = jeu.quantum?.destination ?? null, cle = aplatir(destination ?? '');
  const enVoyage = jeu.quantum?.etat === 'voyage';
  const visee = !!cle && (etape.noms.includes(cle) || etape.autour.includes(cle));
  const surPlace = !horsTrajet && !(plan.dedans && !etape.puis) && jeu.chemin.some((n) => etape.noms.includes(aplatir(n)));
  const phase: PhaseGuidage = surPlace ? (etape.puis ? 'portail' : 'arrive') : enVoyage && (visee || !cle) ? 'voyage' : visee ? 'regle' : 'viser';
  return { index, etape, phase, autre: cle && !visee ? destination : null, horsTrajet };
}
