// « Où sont mes affaires » : les vaisseaux d'après le journal, les dépôts d'après le joueur.
// Fonctions pures. Le jeu ne donne ni l'inventaire ni la liste des vaisseaux : on sait seulement
// où le joueur a lâché les commandes d'un vaisseau pour la dernière fois, et ce qu'il note lui-même.
import type { Ev } from './comptes';

export interface VaisseauVu {
  /** Classe interne du jeu, ex. `DRAK_Clipper`. */
  classe: string;
  /** Modèle lisible (« Clipper ») et code du constructeur (« DRAK »). */
  modele: string;
  constructeur: string;
  /** Dernière fois que le joueur en a quitté les commandes. */
  quitteLe: number;
  /** Lieu connu à ce moment-là ; null si le journal ne le dit pas. */
  lieu: string | null;
}

/** `DRAK_Clipper` → Clipper / DRAK ; `MISC_Prospector` → Prospector / MISC. */
export function nomVaisseau(classe: string): { modele: string; constructeur: string } {
  const i = classe.indexOf('_');
  if (i <= 0) return { modele: classe.replace(/_/g, ' '), constructeur: '' };
  return { modele: classe.slice(i + 1).replace(/_/g, ' '), constructeur: classe.slice(0, i) };
}

/** Écart toléré entre l'instant où l'on quitte le vaisseau et le lieu noté juste après. */
const APRES_MS = 5_000;

/** Les vaisseaux pilotés d'après le journal, le plus récemment quitté en tête. */
export function vaisseauxVus(evenements: Ev[]): VaisseauVu[] {
  const tries = [...evenements].sort((a, b) => a.ts_ms - b.ts_ms || a.id - b.id);
  const vus = new Map<string, VaisseauVu>();
  let lieu: { nom: string; ts: number } | null = null;
  const quittes: { classe: string; ts: number }[] = [];
  const lieux: { nom: string; ts: number }[] = [];
  for (const e of tries) {
    if (e.genre === 'lieu' && Array.isArray(e.donnees.chemin) && e.donnees.chemin.length) {
      lieux.push({ nom: String(e.donnees.chemin[e.donnees.chemin.length - 1]), ts: e.ts_ms });
    } else if (e.genre === 'vaisseau_quitte' && typeof e.donnees.vaisseau === 'string' && e.donnees.vaisseau) {
      quittes.push({ classe: e.donnees.vaisseau, ts: e.ts_ms });
    }
  }
  let i = 0;
  for (const q of quittes) {
    // Le dernier lieu noté avant (ou juste après) avoir quitté les commandes.
    while (i < lieux.length && lieux[i].ts <= q.ts + APRES_MS) lieu = lieux[i++];
    vus.set(q.classe, { classe: q.classe, ...nomVaisseau(q.classe), quitteLe: q.ts, lieu: lieu?.nom ?? null });
  }
  return [...vus.values()].sort((a, b) => b.quitteLe - a.quitteLe);
}

/** Ce que le joueur a noté avoir laissé quelque part. */
export interface Depot {
  id: string;
  quoi: string;
  quantite: string;
  lieu: string;
  /** ms depuis l'époque Unix : quand la ligne a été notée ou changée. */
  noteLe: number;
}

const plat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Recherche dans les dépôts (tous les mots doivent se retrouver), puis regroupement par lieu. */
export function depotsParLieu(depots: Depot[], recherche = ''): { lieu: string; depots: Depot[] }[] {
  const mots = plat(recherche).split(/\s+/).filter(Boolean);
  const groupes = new Map<string, { lieu: string; depots: Depot[] }>();
  for (const d of depots) {
    const texte = plat(`${d.quoi} ${d.lieu} ${d.quantite}`);
    if (!mots.every((m) => texte.includes(m))) continue;
    const cle = plat(d.lieu).replace(/\s+/g, ' ').trim();
    const g = groupes.get(cle) ?? { lieu: d.lieu.trim() || 'Lieu non précisé', depots: [] };
    g.depots.push(d);
    groupes.set(cle, g);
  }
  return [...groupes.values()].sort((a, b) => a.lieu.localeCompare(b.lieu, 'fr'));
}

/** Un objectif d'épargne (un vaisseau, une armure…) : ce qu'il manque et le temps au rythme de la session. */
export function avancementObjectif(montant: number, solde: number | null, parHeure: number | null) {
  const part = montant > 0 && solde !== null ? Math.min(1, Math.max(0, solde / montant)) : 0;
  const manque = solde === null ? null : Math.max(0, Math.round(montant - solde));
  const heures = manque !== null && manque > 0 && parHeure !== null && parHeure > 0 ? manque / parHeure : null;
  return { part, manque, heures, atteint: manque === 0 };
}
