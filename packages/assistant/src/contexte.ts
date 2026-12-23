// Ce dont l'assistant a besoin pour répondre : les paquets du patch déjà chargés par l'app,
// et où se trouve le joueur. La position, les touches et les rangs servent sur ce PC
// seulement : l'IA reçoit un contexte qui en est vidé (`contextePourIa`).
import { type Atlas, type Objet, trajet } from '@copilote/carte';
import type { Liaison, PaquetCommandes } from '@copilote/commandes';
import type { PaquetGisements, ZoneGisements } from '@copilote/minage';
import type { Catalogue, MesRangs } from '@copilote/missions';
import type { Source } from './fiches';

export interface Contexte {
  versionJeu: string;
  atlas: Atlas;
  gisements: PaquetGisements;
  catalogue: Catalogue;
  commandes: PaquetCommandes;
  /** Les touches du joueur (actionmaps.xml) ; vide si le fichier n'a pas été lu. */
  liaisons: Liaison[];
  mesRangs: MesRangs;
  /** Le lieu du joueur sur la carte, null s'il est inconnu. */
  ici: Objet | null;
  /** Sources en plus des paquets ci-dessus (l'encyclopédie : objets, boutiques, vaisseaux). */
  sources?: Source[];
}

export const NOMS_SYSTEMES: Record<string, string> = { stanton: 'Stanton', pyro: 'Pyro', nyx: 'Nyx' };

/** L'astre d'une zone de gisements, quand elle en a un (les champs d'astéroïdes n'en ont pas). */
export function astreDeZone(atlas: Atlas, zone: ZoneGisements): Objet | null {
  if (!zone.fiche) return null;
  const code = zone.fiche.toLowerCase();
  for (const o of atlas.objets.values()) if (o.astre && o.fiche?.toLowerCase() === code) return o;
  return null;
}

/** Nom lisible d'une zone : celui de l'astre, sinon son identifiant du jeu remis en mots. */
export function nomZone(atlas: Atlas, zone: ZoneGisements): string {
  const astre = astreDeZone(atlas, zone);
  if (astre) return astre.nom;
  const brut = zone.id.replace(/^hpp_/, '').replace(new RegExp(`^${zone.systeme}_`), '');
  const lagrange = /^lagrange_([a-z])$/.exec(brut);
  if (lagrange) return `Champs d'astéroïdes de Lagrange, type ${lagrange[1].toUpperCase()}`;
  const mots = brut.replace(/_/g, ' ').replace(/([a-z])(\d)/g, '$1 $2');
  return `${mots.charAt(0).toUpperCase()}${mots.slice(1)} (${NOMS_SYSTEMES[zone.systeme] ?? zone.systeme})`;
}

/** Distance de trajet depuis le joueur, portails compris ; null si la position ou la cible est inconnue. */
export function distanceDepuisIci(c: Pick<Contexte, 'atlas' | 'ici'>, vers: Objet | null): number | null {
  if (!c.ici || !vers) return null;
  if (c.ici === vers) return 0;
  return trajet(c.atlas, c.ici, vers)?.km ?? null;
}

/** « 1,2 Gm », « 850 Mm », « 320 km » : les unités de la carte du jeu. */
export function distanceLisible(km: number | null): string | null {
  if (km === null || !Number.isFinite(km)) return null;
  if (km < 1) return 'sur place';
  const fr = (n: number, d: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
  if (km >= 1e6) return `${fr(km / 1e6, km >= 1e7 ? 0 : 1)} Gm`;
  if (km >= 1e3) return `${fr(km / 1e3, km >= 1e4 ? 0 : 1)} Mm`;
  return `${fr(km, 0)} km`;
}

/** Du système au lieu : « Stanton › Hurston › Lorville ». */
export function filAriane(o: Objet): string {
  const noms: string[] = [];
  for (let x: Objet | null = o.parent; x; x = x.parent) noms.unshift(x.genre === 'etoile' ? NOMS_SYSTEMES[x.systeme] ?? x.nom : x.nom);
  return noms.join(' › ');
}
