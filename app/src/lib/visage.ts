// FOIP et suivi de la tête : le paquet du patch, et les touches du jeu qui vont avec.
import { changements, completer, diagnostiquer, type PaquetVisage } from '@copilote/suivi-visage';
import brut from '../../../donnees/patchs/5.0.0/suivi_visage.json';
import { api, type VueVisage } from './api';
import { depuisId, estVide, libelleFr, lireEntree, paquetCommandes } from './commandes';

export const paquetVisage = brut as unknown as PaquetVisage;
export const completerVisage = (lues: Record<string, number>) => completer(paquetVisage, lues);

export const CARTE_SUIVI = 'player_input_optical_tracking';
const PAVE: Record<string, string> = { divide: '/', multiply: '*', subtract: '-', add: '+', period: '.', enter: 'Entrée' };

/** « np_divide » ou « kb1_np_divide » → « pavé num. / ». */
export function nomTouche(entree: string): string {
  const pave = /^(?:kb\d+_)?np_(\w+)$/.exec(entree);
  if (pave) return `pavé num. ${PAVE[pave[1]] ?? pave[1]}`;
  return /^(js|kb|mo|gp)\d+_/.test(entree) ? lireEntree(entree) : entree.toUpperCase();
}

export interface ToucheSuivi { id: string; nom: string; touche: string | null }
/** Les actions utiles pendant la partie, avec la touche du joueur, sinon celle du jeu. */
export function touchesSuivi(liaisons: { carte: string; action: string; entree: string }[]): ToucheSuivi[] {
  return paquetVisage.actions.map((id) => {
    const fiche = paquetCommandes.actions.find((a) => a.carte === CARTE_SUIVI && a.id === id);
    const siennes = liaisons.filter((l) => l.carte === CARTE_SUIVI && l.action === id);
    const posee = siennes.find((l) => !estVide(l.entree));
    const clavierRetire = siennes.some((l) => estVide(l.entree) && l.entree.startsWith('kb'));
    const defaut = clavierRetire ? null : fiche?.clavier;
    const entree = posee?.entree ?? defaut;
    return { id, nom: (fiche && (libelleFr(fiche) || fiche.nom_en)) || depuisId(id), touche: entree ? nomTouche(entree) : null };
  });
}

/** Une étape du lancement de session : où elle en est, en une phrase, et ce qu'on peut corriger d'un clic. */
export interface EtapeVisage {
  id: 'visage';
  nom: string;
  etat: 'ok' | 'a_regler' | 'erreur';
  resume: string;
  points: string[];
  /** Corrige les réglages du jeu ; absent s'il n'y a rien à écrire ou si le jeu est ouvert. Sur un clic du joueur. */
  corriger?: () => Promise<EtapeVisage>;
}

/** Webcam branchée et réglages FOIP bons ? N'allume pas la webcam et n'écrit rien. */
export async function verifierVisage(): Promise<EtapeVisage> {
  const base = { id: 'visage', nom: 'Webcam et suivi de la tête' } as const;
  let vue: VueVisage;
  try {
    vue = await api.lireVisage();
  } catch (e) {
    return { ...base, etat: 'erreur', resume: String(e), points: [] };
  }
  // Sans demander l'accès : Windows dit seulement s'il y a une webcam, pas laquelle. `null` : il ne répond pas.
  const branchee = (await navigator.mediaDevices?.enumerateDevices().catch(() => null))?.some((d) => d.kind === 'videoinput') ?? null;
  return { ...base, ...bilanVisage(vue, branchee), ...correction(vue) };
}

/** Le bilan seul, sans rien lire sur le PC. */
export function bilanVisage(vue: VueVisage, branchee: boolean | null): Pick<EtapeVisage, 'etat' | 'resume' | 'points'> {
  const constats = diagnostiquer(paquetVisage, completerVisage(vue.valeurs), vue.cameraChoisie, vue.camera).filter((c) => c.ton !== 'info');
  const points = [...(branchee === false ? ['Aucune webcam branchée'] : []), ...constats.map((c) => c.titre)];
  if (!points.length) return { etat: 'ok', resume: branchee ? 'Webcam branchée, réglages du jeu bons' : 'Réglages du jeu bons', points };
  return { etat: 'a_regler', resume: points.length === 1 ? points[0] : `${points.length} points à régler`, points };
}

function correction(vue: VueVisage): Pick<EtapeVisage, 'corriger'> {
  const v = completerVisage(vue.valeurs);
  const manque = changements(v, { ...v, ...paquetVisage.conseil_webcam });
  if (vue.jeuOuvert || !Object.keys(manque).length) return {};
  return { corriger: async () => { await api.enregistrerVisage(manque); return verifierVisage(); } };
}
