// Les lieux de la carte du patch, chargés à la demande : noms proposés à la saisie et distances.
import { Atlas, trajet, trouverDestination, trouverLieu, trouverNom, titre, type IdSysteme, type PaquetCarte } from '@copilote/carte';

let atlas = $state.raw<Atlas | null>(null);
/** Ce que la carte dit d'un astre : son nom, son genre et, pour une lune, la planète autour de laquelle elle tourne. */
export interface FicheAstre { nom: string; genre: string; systeme: string; autour: string | null }
let astres = $state.raw(new Map<string, FicheAstre>());
let demande: Promise<void> | null = null;

export function chargerLieux() {
  demande ??= import('../../../donnees/patchs/5.0.0/carte.json').then((c) => {
    atlas = new Atlas(c.default as unknown as PaquetCarte);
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
