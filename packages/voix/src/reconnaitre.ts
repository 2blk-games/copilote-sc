// D'une phrase entendue à une commande. La reconnaissance écrit ce qu'elle croit entendre (« Vers où il
// les porte » pour « Verrouille les portes ») : on compare donc des sons, pas des lettres, et on refuse
// quand rien n'est assez proche ou quand deux commandes se valent.
import { allumee, COMMANDES } from './commandes';
import type { Certitude } from './reglages';

/** Le moteur sait 25 langues : il lui arrive d'écrire du français en cyrillique. */
const CYRILLIQUE: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', є: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 'ss', т: 't', у: 'ou', ф: 'f', х: 'k', ц: 'ts', ч: 'ch', ш: 'ch', щ: 'ch', ы: 'i', э: 'e', ю: 'iou', я: 'ia', ь: '', ъ: '', ў: 'ou',
};

/** Minuscules sans accents, mots séparés d'une espace. Le « é » reste à part : il se prononce toujours. */
export function aplatir(texte: string): string {
  return texte.toLowerCase().replace(/[\u0400-\u04ff]/g, (c) => CYRILLIQUE[c] ?? '')
    .replace(/œ/g, 'oe').replace(/[éèêë]/g, '1').normalize('NFD').replace(/c\u0327/g, 'ss').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Mots de politesse ou d'adresse, sans effet sur le sens. */
const REMPLISSAGE = /\b(copilote|ordinateur|s il te pla[ i]*t|stp|merci|allez|alors|bon|euh|heu|ok|okay|maintenant|vas y|tu peux|peux tu|est ce que)\b/g;

const REGLES: [RegExp, string][] = [
  [/x$/, ''], [/h/g, ''], [/ph/g, 'f'],
  [/(1|e)nt$/, 'A'], [/ment$/, 'mA'],
  [/e?aux?/g, 'o'], [/ou[xst]?$/, 'U'], [/ou/g, 'U'], [/oi[stxe]*$/, 'wa'], [/oi/g, 'wa'], [/oe?u/g, 'E'], [/eu[xst]?/g, 'E'],
  [/qu/g, 'k'], [/q/g, 'k'], [/ch/g, 'C'], [/gn/g, 'N'], [/ge(?=[aou])/g, 'j'], [/g(?=[ei1y])/g, 'j'], [/gu(?=[ei1])/g, 'g'],
  [/c(?=[ei1y])/g, 's'], [/c/g, 'k'],
  [/(?<=[aeoU1E])ill?e?s?$/, 'y'], [/(?<=[aeoU1E])ill/g, 'y'], [/ille/g, 'iy'],
  [/(ain|ein|aim|in|im|ym|un|um)(?![aeiouy1nmUE])/g, 'I'], [/(an|am|en|em)(?![aeiouy1nmUE])/g, 'A'], [/(on|om)(?![aeiouy1nmUE])/g, 'O'],
  [/ai[st]?$/, '1'], [/(ai|ei)/g, '1'], [/(er|ez|ed)$/, '1'], [/1(e|s|es)$/, '1'],
  [/(?<=[aeiou1UEOIAyC])s(?=[aeiou1UEOIA])/g, 'z'], [/ss/g, 's'],
  [/[tdspzx]+$/, ''], [/(?<=.)es?$/, ''],
  [/y/g, 'i'], [/(.)\1+/g, '$1'],
];

const EXCEPTIONS: Record<string, string> = {
  les: 'l1', des: 'd1', mes: 'm1', ces: 's1', ses: 's1', est: '1', et: '1', es: '1', le: 'le', de: 'de', je: 'je', me: 'me', ne: 'ne', se: 'se', te: 'te', un: 'I', une: 'un', que: 'ke',
  hud: 'Ud', vtol: 'v1t1o1l', vetol: 'v1tol', scan: 'skan', scans: 'skan', ping: 'pin', sante: 'sAt1', temps: 'tA', heure: 'Er', chut: 'Cut', trading: 'tr1din', sept: 's1t', huit: 'uit',
  feux: 'fE', feu: 'fE', deux: 'dE', solde: 'sold', portes: 'port', porte: 'port', phares: 'far', phare: 'far', armes: 'arm', lampe: 'lAp', torche: 'torC', il: 'il', tour: 'tUr',
};

/** Les sons d'un mot, à gros traits : assez pour rapprocher deux façons d'écrire la même chose. */
export function sonsMot(mot: string): string {
  const connu = EXCEPTIONS[mot.replace(/1/g, 'e')];
  if (connu !== undefined) return connu;
  let s = mot;
  for (const [de, vers] of REGLES) s = s.replace(de, vers);
  return s;
}
export const sons = (texte: string) => aplatir(texte).replace(REMPLISSAGE, ' ').split(' ').filter(Boolean).map(sonsMot).join('');

const PROCHES = ['pb', 'td', 'kg', 'fv', 'sz', 'Cj', 'mn', 'AO', 'AI', 'a1', 'e1', 'eE', 'uU', 'oU', 'oO', 'iu', 'lr', 'aA', '1I', 'uE', 'ie'];
const PAIRES = new Set(PROCHES.flatMap((x) => [x, x[1] + x[0]]));
/** Ce que coûte un son en trop ou en moins : une voyelle avalée compte moins qu'une consonne. */
const poids = (c: string) => (c === 'e' ? 0.4 : /[a1iouUEAOI]/.test(c) ? 0.9 : 1);

/** De 0 (rien à voir) à 1 (mêmes sons). */
export function ressemblance(a: string, b: string): number {
  if (!a || !b) return 0;
  let ligne = [0];
  for (const c of b) ligne.push(ligne.at(-1)! + poids(c));
  for (let i = 1; i <= a.length; i++) {
    const suite = [ligne[0] + poids(a[i - 1])];
    for (let j = 1; j <= b.length; j++) {
      const x = a[i - 1], y = b[j - 1];
      suite.push(Math.min(ligne[j] + poids(x), suite[j - 1] + poids(y), ligne[j - 1] + (x === y ? 0 : PAIRES.has(x + y) ? 0.5 : 1)));
    }
    ligne = suite;
  }
  return Math.max(0, 1 - ligne[b.length] / Math.max(a.length, b.length));
}

export interface Reconnue { id: string; phrase: string; score: number }
export interface Lecture {
  /** La commande comprise ; null quand rien n'est assez sûr. */
  commande: Reconnue | null;
  /** Pourquoi rien n'a été lancé. */
  raison: 'vide' | 'inconnue' | 'hesitation' | 'coupee' | null;
  /** Les plus proches, la meilleure d'abord. */
  proches: Reconnue[];
}

/** Ressemblance demandée, et avance demandée sur la commande suivante. */
export const SEUILS: Record<Certitude, { score: number; avance: number }> = {
  souple: { score: 0.62, avance: 0.04 }, normale: { score: 0.72, avance: 0.07 }, stricte: { score: 0.85, avance: 0.12 },
};

export type Vocabulaire = { id: string; phrase: string; sons: string; allumee: boolean }[];

/** Toutes les phrases possibles, celles du joueur comprises. À refaire quand il change ses réglages. */
export function vocabulaire(choix: Record<string, boolean> = {}, ajoutees: Record<string, string[]> = {}): Vocabulaire {
  return COMMANDES.flatMap((c) => [...c.phrases, ...(c.entendus ?? []), ...(ajoutees[c.id] ?? [])].map((phrase) => ({ id: c.id, phrase, sons: sons(phrase), allumee: allumee(c, choix) })));
}

export function reconnaitre(texte: string, mots: Vocabulaire, certitude: Certitude = 'normale'): Lecture {
  const s = sons(texte);
  if (s.length < 2) return { commande: null, raison: 'vide', proches: [] };
  const parCommande = new Map<string, Reconnue & { allumee: boolean }>();
  for (const m of mots) {
    const score = ressemblance(s, m.sons);
    if (score > (parCommande.get(m.id)?.score ?? 0)) parCommande.set(m.id, { id: m.id, phrase: m.phrase, score, allumee: m.allumee });
  }
  const tri = [...parCommande.values()].sort((a, b) => b.score - a.score);
  const proches = tri.slice(0, 3).map(({ id, phrase, score }) => ({ id, phrase, score }));
  const [un, deux] = tri;
  const { score, avance } = SEUILS[certitude];
  if (!un || un.score < score) return { commande: null, raison: 'inconnue', proches };
  // Mot pour mot, il n'y a pas à hésiter.
  if (deux && (un.score >= 0.99 ? deux.score >= 0.99 : un.score - deux.score < avance)) return { commande: null, raison: 'hesitation', proches };
  // Une commande coupée est reconnue comme telle : sans cela, sa voisine partirait à sa place.
  if (!un.allumee) return { commande: null, raison: 'coupee', proches };
  return { commande: proches[0], raison: null, proches };
}
