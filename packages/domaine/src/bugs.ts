// Les bugs que CIG reconnaît, et ceux qui concernent le joueur maintenant : son vaisseau, son lieu, sa
// mission, sa route. Fonctions pures ; la liste vient de donnees/patchs/<version>/bugs-connus.json.
import type { EtatDirect } from './etat';

export type ThemeBug = 'vaisseau' | 'trajet' | 'mission' | 'lieu' | 'objet' | 'minage' | 'arena' | 'technique';
export const THEMES_BUG: { id: ThemeBug; nom: string }[] = [
  { id: 'vaisseau', nom: 'Vaisseaux' }, { id: 'trajet', nom: 'Trajets' }, { id: 'mission', nom: 'Missions' }, { id: 'lieu', nom: 'Lieux' },
  { id: 'objet', nom: 'Objets' }, { id: 'minage', nom: 'Minage' }, { id: 'technique', nom: 'Technique' }, { id: 'arena', nom: 'Arena Commander' },
];

/** `etoile` : la route réglée traverse l'étoile ; `pose` : le vaisseau vient de se poser. */
export type MomentBug = 'etoile' | 'pose';
export interface BugConnu {
  id: string;
  theme: ThemeBug;
  titre: string;
  quoi: string;
  parade: string;
  /** Les écrans de l'app où ce bug compte. */
  ecrans?: string[];
  /** Ce qui rend le bug actuel pour le joueur : un seul de ces cas suffit. */
  quand?: {
    /** Débuts de classe de vaisseau (« DRAK_Corsair »). */
    vaisseaux?: string[];
    lieux?: string[];
    missions?: { titres: string[]; cles?: string[] };
    moment?: MomentBug;
  };
  /** À dire au moment où il devient actuel, pas seulement à montrer sur les écrans. */
  prevenir?: boolean;
  /** La phrase dite à voix haute et sur le HUD. */
  court?: string | null;
  /** Date de correction par CIG : le bug ne prévient plus. */
  corrige_le?: string | null;
}
export interface PaquetBugs {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: 'haute' | 'moyenne' | 'faible';
  /** Dernière mise à jour de la page de CIG. */
  page_du: string;
  url: string;
  bugs: BugConnu[];
}

const plat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** `mots` se trouve dans `texte`, en mots entiers. */
const contient = (texte: string, mots: string) => !!plat(mots) && ` ${plat(texte)} `.includes(` ${plat(mots)} `);

export const debute = (classe: string, prefixe: string) => {
  const c = classe.toLowerCase(), p = prefixe.toLowerCase();
  return c === p || c.startsWith(`${p}_`);
};

export interface SituationBugs {
  etat: Pick<EtatDirect, 'vaisseau' | 'lieu' | 'contrats' | 'mission' | 'vol'>;
  /** La route réglée passe par l'étoile. */
  etoile?: boolean;
  /** Les titres du jeu dans la langue installée, par clé. */
  textes?: Record<string, string>;
}

/** Ce bug est-il d'actualité pour le joueur en ce moment ? */
export function concerne(b: BugConnu, s: SituationBugs): boolean {
  if (b.corrige_le || !b.quand) return false;
  const { vaisseaux, lieux, missions, moment } = b.quand, e = s.etat;
  if (vaisseaux && e.vaisseau && vaisseaux.some((v) => debute(e.vaisseau!.classe, v))) return true;
  if (lieux && e.lieu && lieux.some((l) => e.lieu!.chemin.some((c) => contient(c, l)))) return true;
  if (missions) {
    const titres = [...e.contrats.map((c) => c.titre), e.mission?.titre].filter((t): t is string => !!t);
    const cherches = [...missions.titres, ...(missions.cles ?? []).map((c) => s.textes?.[c] ?? '')];
    if (titres.some((t) => cherches.some((x) => contient(t, x)))) return true;
  }
  if (moment === 'etoile') return !!s.etoile;
  if (moment === 'pose') return !!e.vol?.atterri;
  return false;
}

/** Les bugs d'un écran : d'abord ceux qui concernent le joueur maintenant, puis les autres. */
export function bugsPour(p: PaquetBugs, ecran: string, s: SituationBugs, masques: string[] = []): { actuels: BugConnu[]; autres: BugConnu[] } {
  const ici = p.bugs.filter((b) => !b.corrige_le && b.ecrans?.includes(ecran) && !masques.includes(b.id));
  const actuels = ici.filter((b) => concerne(b, s));
  // Un bug lié à un vaisseau, un lieu ou une mission ne dit rien à qui n'y est pas ; il reste dans la liste complète.
  return { actuels, autres: ici.filter((b) => !b.quand && !actuels.includes(b)) };
}

/** Ceux qui méritent un mot tout de suite. */
export const bugsAPrevenir = (p: PaquetBugs, s: SituationBugs, masques: string[] = []) => p.bugs.filter((b) => b.prevenir && !masques.includes(b.id) && concerne(b, s));

const THEMES = new Set<string>(THEMES_BUG.map((t) => t.id));
const texte = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max;
const liste = (v: unknown) => v === undefined || (Array.isArray(v) && v.length < 60 && v.every((x) => texte(x, 80)));
const objet = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Contrôle une liste relue en ligne : même forme, même version du jeu, lien vers le site de CIG. null si quelque chose cloche. */
export function lirePaquetBugs(brut: unknown, version: string): PaquetBugs | null {
  if (!objet(brut) || brut.version_jeu !== version || !texte(brut.url, 300) || !String(brut.url).startsWith('https://support.robertsspaceindustries.com/')) return null;
  if ([brut.lu_le, brut.page_du].some((d) => typeof d !== 'string' || Number.isNaN(Date.parse(d)))) return null;
  if (!Array.isArray(brut.bugs) || !brut.bugs.length || brut.bugs.length > 300) return null;
  const bon = (b: unknown) => {
    if (!objet(b) || !texte(b.id, 60) || !THEMES.has(String(b.theme)) || !texte(b.titre, 160) || !texte(b.quoi, 600) || !texte(b.parade, 600) || !liste(b.ecrans)) return false;
    if (b.court != null && !texte(b.court, 160)) return false;
    if (b.corrige_le != null && Number.isNaN(Date.parse(String(b.corrige_le)))) return false;
    if (b.quand === undefined) return true;
    if (!objet(b.quand) || !liste(b.quand.vaisseaux) || !liste(b.quand.lieux)) return false;
    const m = b.quand.missions;
    return m === undefined || (objet(m) && Array.isArray(m.titres) && liste(m.titres) && liste(m.cles));
  };
  if (!brut.bugs.every(bon) || new Set(brut.bugs.map((b: BugConnu) => b.id)).size !== brut.bugs.length) return null;
  return brut as unknown as PaquetBugs;
}
