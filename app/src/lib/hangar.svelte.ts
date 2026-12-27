// Le hangar : l'arsenal du patch (armes, boucliers, vaisseaux), chargé à la demande, et la flotte du joueur.
// La flotte est tenue par le joueur et gardée dans le stockage local de la vue web, sur ce PC seulement.
import { Arsenal, lireFlotte, type PaquetArmurerie, type PaquetSoins, type PaquetVivres, type PaquetEquipement, type VaisseauPossede } from '@copilote/equipement';
import { nav } from './navigation.svelte';

const CLE = 'copilote.hangar.v1';

export const hangar: { arsenal: Arsenal | null; erreur: string } = $state({ arsenal: null, erreur: '' });
let demande: Promise<void> | null = null;

export function chargerArsenal() {
  demande ??= import('../../../donnees/patchs/5.0.0/equipement.json')
    .then((p) => { hangar.arsenal = new Arsenal(p.default as unknown as PaquetEquipement); })
    .catch((e) => { hangar.erreur = String(e); demande = null; });
  return demande;
}

/** L'équipement à pied du patch (armes, armures), chargé quand on ouvre une de ses vues. */
export const armurerie: { paquet: PaquetArmurerie | null; erreur: string } = $state({ paquet: null, erreur: '' });
let demandeArmurerie: Promise<void> | null = null;

export function chargerArmurerie() {
  demandeArmurerie ??= import('../../../donnees/patchs/5.0.0/armurerie.json')
    .then((p) => { armurerie.paquet = p.default as unknown as PaquetArmurerie; })
    .catch((e) => { armurerie.erreur = String(e); demandeArmurerie = null; });
  return demandeArmurerie;
}

/** Les stylos médicaux du patch, chargés quand on ouvre la vue Soins. */
export const soins: { paquet: PaquetSoins | null; erreur: string } = $state({ paquet: null, erreur: '' });
let demandeSoins: Promise<void> | null = null;

export function chargerSoins() {
  demandeSoins ??= import('../../../donnees/patchs/5.0.0/soins.json')
    .then((p) => { soins.paquet = p.default as unknown as PaquetSoins; })
    .catch((e) => { soins.erreur = String(e); demandeSoins = null; });
  return demandeSoins;
}

function lire(): VaisseauPossede[] {
  try {
    return lireFlotte(localStorage.getItem(CLE));
  } catch {
    return []; // stockage local refusé
  }
}

export const maFlotte: { liste: VaisseauPossede[]; erreur: string } = $state({ liste: lire(), erreur: '' });

export function enregistrerFlotte() {
  try {
    localStorage.setItem(CLE, JSON.stringify({ flotte: maFlotte.liste }));
    maFlotte.erreur = '';
  } catch (e) {
    maFlotte.erreur = `Ta flotte n'a pas pu être gardée sur ce PC : ${e instanceof Error ? e.message : e}`;
  }
}

globalThis.addEventListener?.('storage', (e) => { // absent des tests, sans fenêtre
  if (e.key === CLE) maFlotte.liste = lire();
});

/** Ce que l'écran Hangar regarde : un modèle du patch, et s'il vient de la flotte, la ligne à tenir à jour. */
export const regard: { id: string | null; cle: string | null; choix: Record<number, string>; vue: string } =
  $state({ id: null, cle: null, choix: {}, vue: nav.vues.hangar ?? 'equipement' });

export function regarder(id: string, cle: string | null = null) {
  regard.id = id;
  regard.cle = cle;
  regard.choix = cle ? { ...(maFlotte.liste.find((p) => p.cle === cle)?.choix ?? {}) } : {};
  regard.vue = 'equipement';
  nav.vues.hangar = 'equipement';
}

export const nouvelleCle = () => Math.random().toString(36).slice(2, 10);

// --- Comparateur : les vaisseaux mis côte à côte, gardés sur ce PC. ---
const CLE_COMPARER = 'copilote.comparer.v1';
export const MAX_COMPARES = 4;

function lireCompares(): string[] {
  try {
    const x = JSON.parse(localStorage.getItem(CLE_COMPARER) ?? '[]');
    return Array.isArray(x) ? x.filter((i) => typeof i === 'string').slice(0, MAX_COMPARES) : [];
  } catch {
    return [];
  }
}

export const compares: { ids: string[] } = $state({ ids: lireCompares() });

function garderCompares() {
  try { localStorage.setItem(CLE_COMPARER, JSON.stringify(compares.ids)); } catch { /* stockage local refusé : la liste vit le temps de la session */ }
}

export function ajouterCompare(id: string) {
  if (compares.ids.includes(id) || compares.ids.length >= MAX_COMPARES) return;
  compares.ids = [...compares.ids, id];
  garderCompares();
}

export function retirerCompare(id: string) {
  compares.ids = compares.ids.filter((i) => i !== id);
  garderCompares();
}

/** Ce qui se mange et se boit dans le patch, chargé quand on ouvre la vue Vivres. */
export const vivres: { paquet: PaquetVivres | null; erreur: string } = $state({ paquet: null, erreur: '' });
let demandeVivres: Promise<void> | null = null;

export function chargerVivres() {
  demandeVivres ??= import('../../../donnees/patchs/5.0.0/vivres.json')
    .then((p) => { vivres.paquet = p.default as unknown as PaquetVivres; })
    .catch((e) => { vivres.erreur = String(e); demandeVivres = null; });
  return demandeVivres;
}
