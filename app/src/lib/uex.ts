// Prix et boutiques : les fichiers du jeu n'en contiennent pas, on les demande à UEX (uexcorp.space),
// une base tenue par les joueurs. Lecture seule, sans compte ni jeton : rien du joueur n'est envoyé.
// Les relevés sont gardés sur le PC (IndexedDB) et redemandés au bout d'une heure.
import type { Releve } from '@copilote/encyclopedie';

const API = 'https://api.uexcorp.uk/2.0';
const BASE = 'copilote-uex';
const CLE = 'prix-v2';
/** L'ancienne forme, sans le genre du relevé : effacée à la première écriture. */
const ANCIENNE_CLE = 'prix-v1';
/** Au-delà, on redemande. */
export const DUREE_MS = 3600 * 1000;

type Ligne = Record<string, unknown>;
const texte = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const nombre = (v: unknown) => (typeof v === 'number' && v > 0 ? v : typeof v === 'string' && Number(v) > 0 ? Number(v) : undefined);
const date = (v: unknown) => {
  const n = nombre(v);
  return n ? new Date(n * 1000).toISOString() : undefined;
};

/** « Stanton · Hurston · Lorville » à partir de la fiche d'un terminal. */
export function lieuTerminal(t: Ligne): string {
  const parts = [t.star_system_name, t.planet_name, t.moon_name, t.space_station_name ?? t.city_name ?? t.outpost_name ?? t.orbit_name].map(texte);
  return [...new Set(parts.filter(Boolean))].join(' · ');
}

export interface Reponses {
  objets: Ligne[];
  achats: Ligne[];
  locations: Ligne[];
  terminaux: Ligne[];
  vehicules: Ligne[];
}

/** Met les réponses d'UEX à la forme des relevés de l'encyclopédie. */
export function versReleves(r: Reponses): Releve[] {
  const terminaux = new Map(r.terminaux.map((t) => [t.id, t]));
  const uuidVehicule = new Map(r.vehicules.map((v) => [v.id, texte(v.uuid)]));
  const lieu = (l: Ligne) => {
    const t = terminaux.get(l.id_terminal);
    return t ? lieuTerminal(t) : undefined;
  };
  const sortie: Releve[] = [];
  for (const l of r.objets) {
    const nom = texte(l.item_name);
    const terminal = texte(l.terminal_name);
    const prix_achat = nombre(l.price_buy);
    if (!nom || !terminal || !prix_achat) continue;
    sortie.push({ uuid: texte(l.item_uuid), nom, terminal, lieu: lieu(l), prix_achat, lu_le: date(l.date_modified ?? l.date_added), source: 'UEX' });
  }
  for (const [lignes, champ] of [[r.achats, 'prix_achat'], [r.locations, 'prix_location']] as const)
    for (const l of lignes) {
      const nom = texte(l.vehicle_name);
      const terminal = texte(l.terminal_name);
      const prix = nombre(champ === 'prix_achat' ? l.price_buy : l.price_rent);
      if (!nom || !terminal || !prix) continue;
      sortie.push({ uuid: uuidVehicule.get(l.id_vehicle) ?? null, nom, terminal, lieu: lieu(l), [champ]: prix, lu_le: date(l.date_modified ?? l.date_added), source: 'UEX', vehicule: true });
    }
  return sortie;
}

/** Au-delà, on arrête d'attendre UEX (téléchargement compris). */
export const DELAI_MS = 20_000;

async function demander(chemin: string): Promise<Ligne[]> {
  let corps: { data?: Ligne[] };
  try {
    const r = await fetch(`${API}/${chemin}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(DELAI_MS) });
    if (!r.ok) throw new Error(`UEX a répondu ${r.status}`);
    corps = (await r.json()) as { data?: Ligne[] };
  } catch (e) {
    if (e instanceof DOMException && e.name === 'TimeoutError') throw new Error(`UEX n'a pas répondu en ${DELAI_MS / 1000} secondes, réessaie plus tard`);
    throw e;
  }
  if (!Array.isArray(corps.data)) throw new Error('réponse inattendue de UEX');
  return corps.data;
}

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((ok, non) => {
    const d = indexedDB.open(BASE, 1);
    d.onupgradeneeded = () => d.result.createObjectStore('cache');
    d.onsuccess = () => ok(d.result);
    d.onerror = () => non(d.error);
  });
}
async function lireCache(): Promise<Prix | null> {
  try {
    const base = await ouvrir();
    return await new Promise((ok) => {
      const q = base.transaction('cache').objectStore('cache').get(CLE);
      q.onsuccess = () => ok((q.result as Prix | undefined) ?? null);
      q.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}
async function ecrireCache(p: Prix) {
  try {
    const base = await ouvrir();
    const rayon = base.transaction('cache', 'readwrite').objectStore('cache');
    rayon.delete(ANCIENNE_CLE);
    rayon.put(p, CLE);
  } catch {
    /* sans cache, on redemandera la prochaine fois */
  }
}

export interface Prix {
  releves: Releve[];
  /** Quand l'app les a demandés (ms). */
  demande_le: number;
}

/** Les relevés gardés sur le PC, même vieux ; null s'il n'y en a pas. */
export const prixGardes = lireCache;

/** Demande les prix à UEX et les garde. */
export async function demanderPrix(): Promise<Prix> {
  const [objets, achats, locations, terminaux, vehicules] = await Promise.all([
    demander('items_prices_all'),
    demander('vehicles_purchases_prices_all'),
    demander('vehicles_rentals_prices_all'),
    demander('terminals'),
    demander('vehicles'),
  ]);
  const prix = { releves: versReleves({ objets, achats, locations, terminaux, vehicules }), demande_le: Date.now() };
  await ecrireCache(prix);
  return prix;
}
