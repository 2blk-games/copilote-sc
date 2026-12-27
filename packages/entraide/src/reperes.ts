// Les repères du joueur et les codes qui les partagent. Un code porte tout le repère : aucun serveur,
// aucun compte. Il ne contient que ce que le joueur a copié lui-même dans le jeu ou tapé ici, jamais
// une donnée de la télémétrie (licence du SDK, section 5). Un code reçu est un texte étranger : tout
// y est vérifié avant d'entrer dans l'app.
import { SYSTEMES, type Ancre, type Systeme, type Vec3 } from './position';

export const TYPES = {
  endroit: 'Endroit',
  vaisseau: 'Vaisseau laissé là',
  cargaison: 'Cargaison, butin',
  minerai: 'Minerai, gemmes',
  danger: 'Danger',
  secours: 'Appel à l’aide',
  mort: 'Dernière mort',
} as const;
export type TypeRepere = keyof typeof TYPES;

export const BESOINS = {
  soins: 'Besoin de soins',
  renfort: 'Besoin de renfort',
  carburant: 'Besoin de carburant',
  transport: 'Besoin d’un transport',
  minage: 'Besoin d’aide au minage',
} as const;
export type BesoinAide = keyof typeof BESOINS;

export const DANGERS = { interdiction: 'Interdiction', pirates: 'Pirates', autre: 'Autre danger' } as const;
export type GenreDanger = keyof typeof DANGERS;

export interface Repere {
  id: string;
  type: TypeRepere;
  /** Précision d'un appel ou d'un danger. */
  detail: BesoinAide | GenreDanger | null;
  nom: string;
  note: string;
  /** Qui l'a envoyé, tel qu'il s'est nommé. */
  de: string;
  ancre: Ancre;
  /** Seul le lieu nommé par la télémétrie est connu, pas l'endroit exact. Un tel repère ne se partage pas. */
  approximatif: boolean;
  creeLe: number;
  /** Un danger ou un appel s'éteint seul ; null : gardé jusqu'à ce qu'on l'efface. */
  finLe: number | null;
  recu: boolean;
}

export const MAX = { nom: 40, note: 140, de: 30, reperes: 200 };
const HEURE = 3_600_000;
/** Un danger ou un appel vieux d'une heure ne dit plus rien. */
export const DUREE_ALERTE_MS = HEURE;
export const ephemere = (t: TypeRepere) => t === 'danger' || t === 'secours';
export const encoreValable = (r: Repere, le: number) => r.finLe === null || r.finLe > le;

/** Une ligne, sans caractère invisible ou de contrôle, à la bonne longueur. */
export const nettoyer = (s: unknown, max: number) =>
  typeof s === 'string' ? [...s.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim() : '';

export const titreRepere = (r: Repere) =>
  r.nom || (r.type === 'secours' && r.detail ? BESOINS[r.detail as BesoinAide] : r.type === 'danger' && r.detail ? DANGERS[r.detail as GenreDanger] : TYPES[r.type]);

const PREFIXE = 'COPSC1.';
const somme = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36).padStart(7, '0');
};
const enBase64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deBase64 = (s: string) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function coder(r: Repere): string {
  const corps = enBase64(JSON.stringify([
    r.type, r.detail ?? '', r.nom, r.note, r.de, r.ancre.systeme, r.ancre.corps ?? '', ...r.ancre.pos.map(Math.round), Math.round(r.creeLe / 1000),
  ]));
  return `${PREFIXE}${corps}.${somme(corps)}`;
}

export type Lecture = { ok: true; repere: Repere } | { ok: false; raison: 'absent' | 'abime' | 'perime' };

/** Trouve et lit un code dans un texte collé (tout un message Discord convient). `corpsConnus` : les astres du paquet. */
export function decoder(texte: string, corpsConnus: Set<string>, id: string, le: number): Lecture {
  const m = /COPSC1\.([\w-]{1,1500})\.([0-9a-z]{7})(?![\w-])/.exec(texte);
  if (!m) return { ok: false, raison: texte.includes(PREFIXE) ? 'abime' : 'absent' };
  if (somme(m[1]) !== m[2]) return { ok: false, raison: 'abime' };
  let v: unknown;
  try { v = JSON.parse(deBase64(m[1])); } catch { return { ok: false, raison: 'abime' }; }
  if (!Array.isArray(v) || v.length < 11) return { ok: false, raison: 'abime' };
  const [type, detail, nom, note, de, systeme, corps, x, y, z, creeS] = v;
  const pos = [x, y, z];
  const possible = typeof type === 'string' && Object.hasOwn(TYPES, type) && SYSTEMES.includes(systeme as Systeme)
    && (corps === '' || (typeof corps === 'string' && corps.startsWith(`${systeme}-`) && corpsConnus.has(corps)))
    && pos.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e13)
    && typeof creeS === 'number' && Number.isFinite(creeS);
  if (!possible) return { ok: false, raison: 'abime' };
  const t = type as TypeRepere;
  const details: object = t === 'secours' ? BESOINS : t === 'danger' ? DANGERS : {};
  // Une horloge en avance ne doit pas faire durer une alerte.
  const creeLe = Math.min(creeS * 1000, le);
  const finLe = ephemere(t) ? creeLe + DUREE_ALERTE_MS : null;
  if (finLe !== null && finLe <= le) return { ok: false, raison: 'perime' };
  return {
    ok: true,
    repere: {
      id, type: t, detail: typeof detail === 'string' && Object.hasOwn(details, detail) ? (detail as BesoinAide) : null,
      nom: nettoyer(nom, MAX.nom), note: nettoyer(note, MAX.note), de: nettoyer(de, MAX.de),
      ancre: { systeme: systeme as Systeme, corps: corps || null, pos: pos as Vec3 },
      approximatif: false, creeLe, finLe, recu: true,
    },
  };
}

/** Le message à coller sur Discord : lisible sans l'app, avec le code pour ceux qui l'ont. `ou` : le lieu en toutes lettres. */
export function message(r: Repere, ou: string): string {
  const l = [`${titreRepere(r)}${r.de ? ` (${r.de})` : ''}`, ou];
  if (r.note) l.push(r.note);
  l.push(`Code à coller dans Copilote SC, Session › Entraide : ${coder(r)}`);
  return l.join('\n');
}

/** Le même repère reçu deux fois (même endroit, même heure, même nature) n'en fait qu'un. */
export const memeRepere = (a: Repere, b: Repere) =>
  a.type === b.type && a.ancre.systeme === b.ancre.systeme && a.ancre.corps === b.ancre.corps
  && Math.abs(a.creeLe - b.creeLe) < 2000 && a.ancre.pos.every((n, i) => Math.abs(n - b.ancre.pos[i]) < 2);
