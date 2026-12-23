// Chercher un lieu : par nom, par besoin (ravitailler, se soigner, sortir un vaisseau…), par ressource,
// ou retrouver sur la carte le lieu que le jeu annonce.
import type { Atlas, Genre, IdSysteme, Objet } from './modele';

/** Minuscules, sans accents ni ponctuation. */
export const aplatir = (s: string | undefined) =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, ' ').trim().toLowerCase();

export type TailleHangar = 'S' | 'M' | 'L' | 'XL';
export const TAILLES: TailleHangar[] = ['S', 'M', 'L', 'XL'];

export interface Besoin {
  id: string;
  nom: string;
  /** Titre de la liste de résultats. */
  titre: string;
  /** Services du jeu (noms de la carte stellaire) : un seul suffit. */
  services: string[];
  /** Ce que la donnée du jeu ne dit pas. */
  note?: string;
}

const tailles = (prefixe: string, min: TailleHangar) => TAILLES.slice(TAILLES.indexOf(min)).map((t) => `${prefixe} ${t}`);

export const BESOINS: Besoin[] = [
  {
    // « Vehicle Services » regroupe les trois : support RSI, article 360007981814, lu le 2026-12-21.
    id: 'entretien', nom: 'Plein et réparation', titre: 'Ravitailler, réparer, réarmer', services: ['Vehicle Services'],
    note: 'Le jeu regroupe carburant, réparation et munitions en un seul service.',
  },
  { id: 'soins', nom: 'Soins', titre: 'Hôpitaux et cliniques', services: ['Hospital', 'Clinic'] },
  { id: 'raffinerie', nom: 'Raffinerie', titre: 'Raffineries', services: ['Refinery'] },
  {
    id: 'commerce', nom: 'Commerce', titre: 'Vendre et acheter des marchandises',
    services: ['Commodity Trading - Freight Elevator', 'Commodity Trading - Loading Dock'],
  },
  { id: 'armes', nom: 'Armes, armures', titre: 'Armes et armures', services: ['Buy Weapons', 'Buy Armor'] },
  { id: 'pieces', nom: 'Pièces vaisseau', titre: 'Équipement de vaisseau', services: ['Buy Ship Items and Weapons'] },
  { id: 'achat', nom: 'Acheter, louer', titre: 'Acheter ou louer un vaisseau', services: ['Buy Vehicles', 'Rent Vehicles', 'Buy and Rent Vehicles'] },
  { id: 'repas', nom: 'Manger, boire', titre: 'Restauration', services: ['Food Court'] },
];

/** Où sortir un vaisseau : un hangar accepte sa taille et toutes les plus petites. */
export const sortirVaisseau = (t: TailleHangar): Besoin => ({
  id: `sortir-${t}`, nom: t, titre: `Sortir un vaisseau de taille ${t}`, services: tailles('Hangar', t),
});

export const SORTIR_VEHICULE: Besoin = {
  id: 'sortir-sol', nom: 'Au sol', titre: 'Garages pour véhicules au sol', services: ['Garage'],
  note: 'Le jeu signale ces garages, mais pas si leur terminal est en service.',
};

export const lieuxPour = (atlas: Atlas, b: Besoin): Objet[] =>
  [...atlas.objets.values()].filter((o) => o.services?.some((s) => b.services.includes(s)));

export const astresAvec = (atlas: Atlas, ressource: string): Objet[] =>
  [...atlas.objets.values()].filter((o) => Object.values(o.ressources ?? {}).some((l) => l.includes(ressource)));

const POIDS: Partial<Record<Genre, number>> = { etoile: 30, planete: 30, lune: 30, ville: 25, station: 20, portail: 15 };

export function chercherNom(atlas: Atlas, texte: string, max = 30): Objet[] {
  const q = aplatir(texte);
  if (!q) return [];
  const mots = q.split(' ');
  const note = (o: Objet) => {
    const n = aplatir(o.nom), f = aplatir(o.nom_fr), j = aplatir(o.nom_jeu);
    if (!mots.every((m) => n.includes(m) || f.includes(m) || j.includes(m))) return 0;
    const base = n.startsWith(q) || f.startsWith(q) || j.startsWith(q) ? 100 : ` ${n}`.includes(` ${q}`) ? 50 : 10;
    return base + (POIDS[o.genre] ?? 0);
  };
  return [...atlas.objets.values()].map((o) => [o, note(o)] as const).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, max).map((x) => x[0]);
}

/** Tous les noms sous lesquels le jeu peut annoncer ce lieu, aplatis : anglais, français, traduction installée, code interne. */
export const nomsConnus = (o: Objet) => [...new Set([o.nom, o.nom_fr, o.nom_jeu, o.fiche].map(aplatir))].filter(Boolean);
const memeNom = (o: Objet, cle: string) => nomsConnus(o).includes(cle);
const importance = (o: Objet) => (o.services?.length ?? 0) + (POIDS[o.genre] ?? 0);

/** Un nom donné par le jeu (lieu, destination quantum) vers la carte ; null si on ne le reconnaît pas. */
export function trouverNom(atlas: Atlas, nom: string, parmi: Iterable<Objet> = atlas.objets.values()): Objet | null {
  const cle = aplatir(nom);
  if (!cle) return null;
  return [...parmi].filter((o) => memeNom(o, cle)).sort((a, b) => importance(b) - importance(a))[0] ?? null;
}

/**
 * Le lieu du joueur, depuis le chemin du jeu (du système au lieu précis). On garde le plus précis que la
 * carte connaît : dans une boutique inconnue de Lorville, on est à Lorville.
 */
export function trouverLieu(atlas: Atlas, chemin: string[]): Objet | null {
  const systeme = chemin.map((n) => trouverNom(atlas, n, Object.values(atlas.parSysteme).flat().filter((o) => o.genre === 'etoile'))).find(Boolean);
  const parmi = systeme ? atlas.parSysteme[systeme.systeme] : [...atlas.objets.values()];
  for (const nom of [...chemin].reverse()) {
    const o = trouverNom(atlas, nom, parmi);
    if (o) return o;
  }
  return null;
}

/** Une destination quantum : le jeu ne donne que le nom, et les stations des portails ont des homonymes d'un système à l'autre. */
export function trouverDestination(atlas: Atlas, nom: string, systeme?: IdSysteme): Objet | null {
  return (systeme && trouverNom(atlas, nom, atlas.parSysteme[systeme])) || trouverNom(atlas, nom);
}

/** Le lieu nommé dans le texte d'une mission (le nom le plus long l'emporte) ; null si aucun. */
export function lieuDansTexte(atlas: Atlas, texte: string): Objet | null {
  const t = ` ${aplatir(texte)} `;
  let mieux: Objet | null = null, longueur = 4;
  for (const o of atlas.objets.values()) {
    if (o.genre === 'etoile') continue;
    for (const n of [aplatir(o.nom), aplatir(o.nom_fr), aplatir(o.nom_jeu)])
      if (n.length > longueur && t.includes(` ${n} `)) { mieux = o; longueur = n.length; }
  }
  return mieux;
}
