// Les lieux de la carte du patch, chargés à la demande : noms proposés à la saisie et distances.
import { Atlas, trajet, trouverDestination, trouverLieu, trouverNom, titre, type IdSysteme, type PaquetCarte } from '@copilote/carte';
import { appliquerNoms } from './noms-jeu';

let atlas = $state.raw<Atlas | null>(null);
/** Ce que la carte dit d'un astre : son nom, son genre et, pour une lune, la planète autour de laquelle elle tourne. */
export interface FicheAstre { nom: string; genre: string; systeme: string; autour: string | null }
let astres = $state.raw(new Map<string, FicheAstre>());
let demande: Promise<void> | null = null;

export function chargerLieux() {
  demande ??= import('../../../donnees/patchs/5.0.0/carte.json').then(async (c) => {
    const a = new Atlas(c.default as unknown as PaquetCarte);
    await appliquerNoms(a);
    atlas = a;
    const liste = c.default.astres as { id: string; fiche?: string; nom: string; genre: string; systeme: string; autour_de?: string }[];
    const parId = new Map(liste.map((a) => [a.id, a.nom]));
    astres = new Map(liste.filter((a) => a.fiche).map((a) => [a.fiche as string, { nom: a.nom, genre: a.genre, systeme: a.systeme, autour: (a.autour_de && parId.get(a.autour_de)) || null }]));
  });
  return demande;
}

/** Noms des lieux où l'on charge et livre : stations, villes, avant-postes… sans les astres. */
export function nomsDeLieux(): string[] {
  if (!atlas) return [];
  const noms = new Set<string>();
  for (const o of atlas.objets.values()) if (!o.astre && o.genre !== 'portail') noms.add(titre(o));
  return [...noms].sort((a, b) => a.localeCompare(b, 'fr'));
}

/** De quoi recalculer un trajet : le lieu que le jeu annonce et l'arrivée ; null si la carte ne les connaît pas. */
export function departEtArrivee(chemin: string[], idArrivee: string) {
  const de = atlas && trouverLieu(atlas, chemin), vers = atlas?.objets.get(idArrivee);
  return atlas && de && vers ? { atlas, de, vers } : null;
}

/** Distance en km entre deux lieux nommés, par les portails s'il le faut ; null si la carte n'en connaît pas un. */
export function distanceLieux(de: string, vers: string): number | null {
  if (!atlas) return null;
  const a = trouverNom(atlas, de), b = trouverNom(atlas, vers);
  if (!a || !b) return null;
  return a === b ? 0 : trajet(atlas, a, b)?.km ?? null;
}

/** Le lieu du joueur, depuis le chemin donné par le jeu ; null tant que la carte n'est pas lue ou si elle ne le connaît pas. */
export const lieuDuJoueur = (chemin: string[]) => atlas && trouverLieu(atlas, chemin);
/** Une destination quantique, cherchée d'abord dans le système du joueur. */
export const lieuVise = (nom: string, systeme?: IdSysteme) => atlas && trouverDestination(atlas, nom, systeme);
export const lieuConnu = (nom: string) => !!atlas && !!trouverNom(atlas, nom);
export const lieuxPrets = () => atlas !== null;
/** La carte elle-même ; null tant qu'elle n'est pas lue (`chargerLieux`). */
export const atlasDesLieux = () => atlas;

/** Nom d'un astre d'après son code dans le jeu (« Stanton1a » → « Arial ») ; undefined tant que la carte n'est pas lue ou si elle ne le connaît pas. */
export const nomAstre = (code: string) => astres.get(code)?.nom;
/** La fiche d'un astre d'après son code dans le jeu ; undefined tant que la carte n'est pas lue. */
export const ficheAstre = (code: string) => astres.get(code);


/** Trajet entre deux lieux nommés : distance en km et nombre de vols quantiques (un par système traversé). */
export function trajetLieux(de: string, vers: string): { km: number; vols: number } | null {
  if (!atlas) return null;
  const a = trouverNom(atlas, de), b = trouverNom(atlas, vers);
  if (!a || !b) return null;
  if (a === b) return { km: 0, vols: 0 };
  const t = trajet(atlas, a, b);
  return t ? { km: t.km, vols: t.etapes.filter((e) => e.type === 'vol').length } : null;
}

/** Distance de vol en km depuis l'endroit que le jeu annonce ; null si la carte ne connaît pas l'un des deux. */
export function distanceDepuis(chemin: string[], vers: string): number | null {
  const a = atlas && trouverLieu(atlas, chemin), b = atlas && trouverNom(atlas, vers);
  if (!atlas || !a || !b) return null;
  return a === b ? 0 : trajet(atlas, a, b)?.km ?? null;
}

/** L'identifiant d'un lieu nommé, pour l'ouvrir sur la Carte. */
export const idLieu = (nom: string): string | null => (atlas && trouverNom(atlas, nom)?.id) ?? null;

/**
 * Les lieux que désignent des repères du jeu (mètres). Seules les stations se retrouvent : leur repère
 * est dans le système. Celui d'un lieu au sol est dans l'astre, bien plus près de zéro, et le jeu ne dit pas lequel.
 */
export function lieuxDesReperes(positions: [number, number, number][]): string[] {
  if (!atlas) return [];
  const noms = new Set<string>();
  for (const p of positions) {
    const km = p.map((x) => x / 1000);
    if (Math.hypot(...km) < 1e6) continue;
    const ici = [...atlas.objets.values()].filter((o) => !o.astre && Math.hypot(...o.pos.map((x, i) => x - km[i])) < 50);
    if (ici.length === 1) noms.add(titre(ici[0]));
  }
  return [...noms];
}
