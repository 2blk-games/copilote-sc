// La flotte du joueur : la liste de ses vaisseaux, tenue par lui (le jeu ne la donne pas),
// avec pour chacun un surnom, une note et l'équipement qu'il lui a monté.
import { Arsenal, bilan, nettoyerChoix, type Bilan, type Choix } from './loadout';
import { correspond, nomRole } from './noms';
import type { Vaisseau } from './types';

export interface VaisseauPossede {
  /** Identifiant propre à la ligne : on peut avoir deux fois le même modèle. */
  cle: string;
  /** Classe du jeu (ex. DRAK_Cutlass_Black). */
  id: string;
  surnom: string;
  note: string;
  choix: Choix;
  ajouteLe: number;
}

const objet = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const texte = (x: unknown) => (typeof x === 'string' ? x : '');

/**
 * La flotte gardée sur le PC, relue sans jamais lever d'erreur : une ligne abîmée est réparée si elle a encore
 * son modèle, écartée sinon ; deux lignes de même clé en reçoivent chacune une.
 */
export function lireFlotte(brut: string | null): VaisseauPossede[] {
  let lu: unknown;
  try { lu = JSON.parse(brut ?? 'null'); } catch { return []; }
  const lignes = Array.isArray(lu) ? lu : objet(lu) && Array.isArray(lu.flotte) ? lu.flotte : [];
  const cles = new Set<string>();
  return lignes.filter((l): l is Record<string, unknown> => objet(l) && !!texte(l.id)).map((l, rang) => {
    let cle = texte(l.cle) || `ligne-${rang}`;
    while (cles.has(cle)) cle += `-${rang}`;
    cles.add(cle);
    const choix: Choix = {};
    if (objet(l.choix)) for (const [r, id] of Object.entries(l.choix)) if (/^\d+$/.test(r) && texte(id)) choix[Number(r)] = texte(id);
    return { cle, id: texte(l.id), surnom: texte(l.surnom), note: texte(l.note), choix, ajouteLe: typeof l.ajouteLe === 'number' ? l.ajouteLe : 0 };
  });
}

/** Vaisseaux du paquet dont le nom, le constructeur ou le rôle contient tous les mots tapés. */
export function chercherVaisseaux(ars: Arsenal, recherche: string, limite = 12): Vaisseau[] {
  if (!recherche.trim()) return [];
  const trouves = ars.paquet.vaisseaux.filter((v) => correspond(`${v.nom} ${v.nom_fr ?? ''} ${v.id} ${v.role ?? ''} ${nomRole(v.role) ?? ''}`, recherche));
  return trouves.sort((a, b) => a.nom.length - b.nom.length || a.nom.localeCompare(b.nom)).slice(0, limite);
}

export function ajouter(flotte: VaisseauPossede[], v: Vaisseau, cle: string, maintenant: number): VaisseauPossede[] {
  return [...flotte, { cle, id: v.id, surnom: '', note: '', choix: {}, ajouteLe: maintenant }];
}

export interface LigneFlotte {
  possede: VaisseauPossede;
  /** undefined si le modèle n'est plus dans le paquet du patch. */
  vaisseau: Vaisseau | undefined;
  bilan: Bilan | null;
  modifie: boolean;
}

/** La flotte prête à afficher, triée par nom ; un modèle inconnu du patch reste listé, sans chiffres. */
export function lignesFlotte(ars: Arsenal, flotte: VaisseauPossede[]): LigneFlotte[] {
  return flotte.map((possede) => {
    const vaisseau = ars.vaisseau(possede.id);
    const choix = vaisseau ? nettoyerChoix(ars, vaisseau, possede.choix) : {};
    return { possede, vaisseau, bilan: vaisseau ? bilan(ars, vaisseau, choix) : null, modifie: Object.keys(choix).length > 0 };
  }).sort((a, b) => (a.vaisseau?.nom ?? a.possede.id).localeCompare(b.vaisseau?.nom ?? b.possede.id));
}

export interface TotalFlotte { vaisseaux: number; places: number; dps: number }

export function totalFlotte(lignes: LigneFlotte[]): TotalFlotte {
  return {
    vaisseaux: lignes.length,
    places: lignes.reduce((n, l) => n + (l.vaisseau?.equipage ?? 0), 0),
    dps: lignes.reduce((n, l) => n + (l.bilan?.dps ?? 0), 0),
  };
}
