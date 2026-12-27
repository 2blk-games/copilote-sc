// Les pages du Copilote sur les boutons des sticks (ADR 0031) : la liste, les boutons d'origine, et ce
// qu'un appui doit montrer. Fonctions pures ; l'effet est dans boutons.svelte.ts.
import { decouper, type ActionJeu, type Liaison, type Montage } from '@copilote/commandes';
import { situation, type EtatDirect } from '@copilote/domaine';
import { deSource, type Touche } from './touches';

/** `court` : part à l'appui. `long` : tenu une demi-seconde. `tenu` : suit le bouton, appui puis relâchement. */
export type Geste = 'court' | 'long' | 'tenu';
export interface Bouton {
  id: string; nom: string; aide?: string; geste: Geste;
  /** Posé d'avance quand le profil Joystick Gremlin du joueur l'émet et que son jeu ne s'en sert pas. */
  origine: string;
  /** Réglé ailleurs que dans la liste des pages. */
  ailleurs?: true;
}

/** Libres sur deux SOL-R 2 avec un profil Joystick Gremlin courant ; `boutonDe` le revérifie chez chaque joueur. */
export const BOUTONS: Bouton[] = [
  { id: 'hud', nom: 'HUD sur le jeu', aide: 'Appui bref : l\'affiche ou le masque.', geste: 'court', origine: 'js2_button42' },
  { id: 'copilote', nom: 'Copilote devant le jeu', aide: 'Tenu une demi-seconde. Un second appui te rend au jeu.', geste: 'long', origine: 'js2_button42' },
  { id: 'trading', nom: 'Trading', geste: 'court', origine: 'js2_button67' },
  { id: 'minage', nom: 'Minage', geste: 'court', origine: 'js2_button66' },
  { id: 'hangar', nom: 'Hangar', geste: 'court', origine: 'js2_button64' },
  { id: 'plans', nom: 'Plans', geste: 'court', origine: 'js2_button65' },
  { id: 'missions', nom: 'Missions', geste: 'court', origine: 'js2_button62' },
  { id: 'carte', nom: 'Carte', geste: 'court', origine: 'js2_button63' },
  { id: 'suivante', nom: 'Page suivante', geste: 'court', origine: 'js2_button59' },
  { id: 'precedente', nom: 'Page précédente', geste: 'court', origine: 'js2_button60' },
  { id: 'situation', nom: 'Page du moment', aide: 'Minage en mode minage, Trading avec une cargaison, Missions avec un contrat suivi.', geste: 'court', origine: 'js2_button61' },
  { id: 'parler', nom: 'Parler au Copilote', aide: 'À tenir le temps de parler.', geste: 'tenu', origine: 'js1_button89', ailleurs: true },
];

export interface ReglageBoutons {
  /** Faux : l'app ne lit plus aucun bouton. */
  actif: boolean;
  /** Boutons changés par le joueur, par identifiant ; vide = retiré. Absent = bouton d'origine. */
  choix: Record<string, string>;
}

export const DEFAUT_BOUTONS: ReglageBoutons = { actif: true, choix: {} };

/** Ce que l'app sait des sticks du joueur ; null tant que ses fichiers ne sont pas lus. */
export interface Sticks { montage: Montage; liaisons: Liaison[]; actions: ActionJeu[] }

/** Le jeu nomme-t-il ce bouton ainsi (vJoy) ? Un stick lu sans vJoy a un nom que le jeu ne connaît pas. */
const connuDuJeu = (bouton: string) => /^js\d+_/.test(bouton);

/** Ce que le jeu fait déjà de ce bouton, d'après les commandes du joueur, sinon celles d'origine. */
export function usageBouton(bouton: string, s: Sticks | null): string | null {
  if (!s || !connuDuJeu(bouton)) return null;
  const [manette, touche] = bouton.split('_');
  const parmi = (entree: string) => entree.toLowerCase().split('+').some((t) => t.trim() === touche);
  const noms = new Set<string>();
  const nom = (carte: string, id: string) => { const a = s.actions.find((x) => x.carte === carte && x.id === id); return a?.nom_fr ?? a?.nom_en ?? id; };
  for (const l of s.liaisons) {
    const d = decouper(l.entree);
    if (d && `${d.p}${d.instance}` === manette && parmi(d.touche)) noms.add(nom(l.carte, l.action));
  }
  // Les commandes de joystick d'origine valent pour le premier, tant que le joueur n'a rien mis à la place.
  if (manette === 'js1') for (const a of s.actions)
    if (a.joystick && parmi(a.joystick) && !s.liaisons.some((l) => l.carte === a.carte && l.action === a.id && l.entree.startsWith('js'))) noms.add(nom(a.carte, a.id));
  if (!noms.size) return null;
  const [premier] = noms;
  return `Le jeu s'en sert aussi : ${premier}${noms.size > 1 ? `, et ${noms.size - 1} autre${noms.size > 2 ? 's' : ''}` : ''}.`;
}

/** Le bouton d'un raccourci : le choix du joueur, sinon celui d'origine s'il est émis et libre chez lui. Vide : aucun. */
export function boutonDe(id: string, choix: Record<string, string>, s: Sticks | null): string {
  if (choix[id] !== undefined) return choix[id];
  const o = BOUTONS.find((b) => b.id === id)?.origine;
  if (!o || !s?.montage.sources.has(o) || usageBouton(o, s)) return '';
  // Le joueur l'a donné à autre chose : il passe avant l'origine.
  const pris = Object.entries(choix).some(([autre, b]) => b === o && seGenent(id, autre));
  return pris ? '' : o;
}

const gesteDe = (id: string) => BOUTONS.find((b) => b.id === id)?.geste;
/** Un bouton porte deux raccourcis seulement si l'un est bref et l'autre long. */
export const seGenent = (a: string, b: string) => a !== b && (gesteDe(a) === gesteDe(b) || gesteDe(a) === 'tenu' || gesteDe(b) === 'tenu');

/** Le raccourci qui occupe déjà ce bouton. */
export const dejaPris = (id: string, bouton: string, choix: Record<string, string>, s: Sticks | null) =>
  BOUTONS.find((b) => seGenent(b.id, id) && boutonDe(b.id, choix, s) === bouton) ?? null;

export interface BoutonPose { id: string; bouton: string; geste: Geste }
/** Ceux que l'app doit lire. */
export const boutonsPoses = (r: ReglageBoutons, s: Sticks | null): BoutonPose[] =>
  r.actif ? BOUTONS.map(({ id, geste }) => ({ id, geste, bouton: boutonDe(id, r.choix, s) })).filter((b) => b.bouton) : [];

/** Le bouton en clair : « Modificateur + Bouton 17 », ou « vJoy 2, bouton 67 » si on ne sait pas où il est. */
export function nomBouton(bouton: string, s: Sticks | null, solr2: boolean): Pick<Touche, 'court' | 'long'> {
  const source = solr2 ? s?.montage.sources.get(bouton)?.[0] : undefined;
  if (s && source) {
    const t = deSource(source, s.montage);
    return { court: `${t.court} · ${source.cote === 'G' ? 'gauche' : 'droit'}`, long: t.long };
  }
  const [manette, numero] = bouton.split('_button');
  const nom = connuDuJeu(bouton) ? `vJoy ${manette.slice(2)}, bouton ${numero}` : `Stick, bouton ${numero}`;
  return { court: nom, long: nom };
}

/** Les pages que « suivante » et « précédente » font défiler, dans l'ordre du menu. */
const DEFILE = ['tableau', 'missions', 'session', 'trading', 'minage', 'plans', 'hangar', 'carte', 'encyclopedie'];

/** La page qui va avec ce que vit le joueur. */
export function pageDuMoment(e: EtatDirect, maintenant: number): string {
  if (situation(e, maintenant) === 'minage') return 'minage';
  if ((e.commerce?.scuABord ?? 0) > 0) return 'trading';
  return e.mission ? 'missions' : 'tableau';
}

/** Les écrans de la fenêtre du 2e écran qui répondent à une page. */
const SUR_LE_SECOND: Record<string, string> = { tableau: 'general', trading: 'trading', minage: 'minage', carte: 'carte' };

export interface Appui { id: string; devant: boolean; secondEcran: boolean }
export type Effet =
  | { type: 'hud' }
  | { type: 'retour' }
  | { type: 'rien' }
  /** Pose le Copilote sur le jeu, sur cette page (absente : celle où il est). */
  | { type: 'poser'; page?: string }
  /** Change l'écran de la fenêtre du 2e écran ; le jeu n'est pas couvert. */
  | { type: 'second'; ecran: string };

/** Ce qu'un appui doit faire. `page` : celle où est le Copilote. */
export function effetDe({ id, devant, secondEcran }: Appui, page: string, e: EtatDirect, maintenant: number): Effet {
  if (id === 'hud') return { type: 'hud' };
  if (id === 'copilote') return { type: devant ? 'retour' : 'poser' };
  if (id === 'suivante' || id === 'precedente') {
    // Le premier cran montre la page où l'on était, les suivants tournent.
    if (!devant) return { type: 'poser' };
    const i = DEFILE.indexOf(page), n = DEFILE.length;
    if (i < 0) return { type: 'poser', page: DEFILE[0] };
    return { type: 'poser', page: DEFILE[(i + (id === 'suivante' ? 1 : n - 1)) % n] };
  }
  const voulue = id === 'situation' ? pageDuMoment(e, maintenant) : DEFILE.includes(id) ? id : null;
  if (!voulue) return { type: 'rien' };
  if (!devant && secondEcran && SUR_LE_SECOND[voulue]) return { type: 'second', ecran: SUR_LE_SECOND[voulue] };
  return devant && page === voulue ? { type: 'retour' } : { type: 'poser', page: voulue };
}
