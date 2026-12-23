// Libellés en clair et recherche.
import { decouper, type Liaison } from './actionmaps';
import type { ActionJeu, PaquetCommandes } from './croisement';

const propre = (s: string) => s.replace(/\u00a0/g, ' ').replace(/\u202f/g, ' ');
export const nomAction = (a: ActionJeu) => propre(a.nom_fr ?? a.nom_en);
export function nomCarte(paquet: PaquetCommandes, id: string): string {
  const c = paquet.cartes.find((x) => x.id === id);
  return propre(c?.nom_fr ?? c?.nom_en ?? id);
}

const PERIPH: Record<string, string> = { js: 'Joystick', kb: 'Clavier', mo: 'Souris', gp: 'Manette' };
const SENS: Record<string, string> = { up: 'haut', down: 'bas', left: 'gauche', right: 'droite' };

/** « js2_button56 » → « Joystick 2 · bouton 56 ». */
export function lireEntree(entree: string): string {
  const d = decouper(entree);
  if (!d) return entree;
  if (!d.touche) return 'aucune';
  const touche = d.touche
    .replace(/^button(\d+)$/, 'bouton $1')
    .replace(/^hat(\d+)_(up|down|left|right)$/, (_, h: string, s: string) => `chapeau ${h} ${SENS[s]}`)
    .replace(/^(rot)?([xyz])$/, (_, r: string | undefined, a: string) => `axe ${r ? 'rot ' : ''}${a.toUpperCase()}`)
    .replace(/^slider(\d)$/, 'curseur $1')
    .replace(/^maxis_([xy])$/, (_, a: string) => `mouvement ${a.toUpperCase()}`)
    .replace(/^mouse(\d)$/, 'bouton $1');
  return `${PERIPH[d.p] ?? d.p} ${d.p === 'js' ? d.instance + ' ' : ''}· ${touche}`;
}

export const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Mots que les joueurs emploient et que les libellés du jeu ne contiennent pas. Aide à la recherche, pas une donnée du jeu. */
const SYNONYMES: Record<string, string[]> = {
  train: ['atterrissage', 'landing'], gear: ['landing'], phare: ['lumiere', 'lights'], phares: ['lumiere', 'lights'], lumiere: ['phares', 'lights'],
  frein: ['brake', 'freiner'], boost: ['afterburner', 'turbo'], postcombustion: ['boost', 'afterburner'], leurre: ['decoy', 'countermeasure'], leurres: ['decoy', 'countermeasure'],
  quantum: ['quantique'], saut: ['jump', 'quantique'], vtol: ['adav'], adav: ['vtol'], porte: ['door'], portes: ['door'], bouclier: ['shield'], boucliers: ['shield'],
  minage: ['miniere', 'mining'], laser: ['mining', 'miniere'], recyclage: ['salvage', 'recuperation'], recuperation: ['salvage', 'recyclage'], cible: ['target'], viser: ['target', 'visee'],
  ejecter: ['eject'], ejection: ['eject'], amarrage: ['docking'], scanner: ['scan'], ping: ['scan'], decouple: ['decoupl'], decoupler: ['decoupl'], moteur: ['engine', 'propulseur'], moteurs: ['engine', 'propulseur'],
};

/** Cherche une action par son nom français ou anglais, son identifiant, sa carte ou sa touche. */
export function chercher(q: string, paquet: PaquetCommandes, liaisons: Liaison[], max = 60): ActionJeu[] {
  const mots = sansAccent(q).split(/\s+/).filter(Boolean);
  if (!mots.length) return [];
  const touches = new Map<string, string>();
  for (const l of liaisons) touches.set(`${l.carte}/${l.action}`, `${touches.get(`${l.carte}/${l.action}`) ?? ''} ${l.entree} ${lireEntree(l.entree)}`);
  const trouve: { a: ActionJeu; rang: number }[] = [];
  for (const a of paquet.actions) {
    const nom = sansAccent(`${a.nom_fr ?? ''} ${a.nom_en}`);
    const texte = `${nom} ${a.id.toLowerCase()} ${sansAccent(nomCarte(paquet, a.carte))} ${sansAccent(touches.get(`${a.carte}/${a.id}`) ?? '')}`;
    if (!mots.every((m) => texte.includes(m) || SYNONYMES[m]?.some((x) => texte.includes(x)))) continue;
    // Les actions dont le nom commence par la recherche d'abord, puis celles déjà réglées.
    trouve.push({ a, rang: (nom.startsWith(mots[0]) ? 0 : mots.every((m) => nom.includes(m)) ? 1 : 2) + (touches.has(`${a.carte}/${a.id}`) ? 0 : 0.5) });
  }
  return trouve.sort((x, y) => x.rang - y.rang).slice(0, max).map((x) => x.a);
}
