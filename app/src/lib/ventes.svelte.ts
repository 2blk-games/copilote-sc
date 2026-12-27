// Où acheter ce que montre un écran, et à quel prix : le lien entre un objet désigné par son nom de fichier dans
// le jeu (paquets équipement et armurerie) et les relevés UEX rangés dans l'index de l'encyclopédie.
import { fichesDeClasse, ventes, type Vente } from '@copilote/encyclopedie';
import { lIndex, prix } from './encyclopedie.svelte';

/** Ce qu'on cherche à acheter : un nom de fichier du jeu, et pour un modèle décliné en couleurs, son genre au catalogue. */
export interface Article { classe: string; habillages?: 'arme' | 'armure' }

/** Au-delà, un relevé est signalé comme vieux : le prix a pu changer depuis. */
export const VIEUX_JOURS = 30;
export const estVieux = (lu_le: string | undefined, maintenant = Date.now()) =>
  !lu_le || maintenant - new Date(lu_le).getTime() > VIEUX_JOURS * 86_400_000;

// Un tableau demande des centaines de prix à la fois : on ne les recalcule que quand de nouveaux relevés arrivent.
let garde = new Map<string, Vente[]>();
let gardeRevision = -1;

/** Les boutiques (ou les loueurs) d'un article, le moins cher d'abord. Se recalcule quand les prix arrivent. */
export function ventesDe(a: Article, quoi: 'achat' | 'location' = 'achat'): Vente[] {
  const revision = prix.revision, index = lIndex();
  if (!index) return [];
  if (revision !== gardeRevision) { garde = new Map(); gardeRevision = revision; }
  const cle = `${quoi}|${a.habillages ?? ''}|${a.classe}`;
  let v = garde.get(cle);
  if (!v) garde.set(cle, (v = ventes(index, fichesDeClasse(index, a.classe, a.habillages), quoi)));
  return v;
}

/** Le prix le plus bas ; null si aucune boutique connue ne le vend. */
export const prixMini = (a: Article): number | null => ventesDe(a)[0]?.prix ?? null;

export const aUEC = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} aUEC`;

/** Où en sont les prix, en une phrase pour un tableau vide. */
export const sansPrix = (): string | null =>
  prix.etat === 'pret' ? null : prix.etat === 'erreur' ? 'Les prix viennent de UEX, qui ne répond pas pour l’instant.' : 'Demande des prix à UEX…';
