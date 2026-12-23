// Voyage quantique : temps et carburant d'un trajet pour un moteur donné, et autonomie d'un vaisseau.
// Ce sont des estimations à partir des fiches du jeu : l'unité du carburant est déduite, et la courbe
// d'accélération réelle du jeu est plus douce que le modèle simple retenu ici.
import type { Arsenal } from './loadout';
import type { MoteurQuantique, Vaisseau } from './types';

const GM = 1e9;

/** Moteur quantique par identifiant, sans tenir compte de la casse. */
export function moteur(ars: Arsenal, id: string | undefined | null): MoteurQuantique | undefined {
  if (!id) return undefined;
  const cle = id.toLowerCase();
  return (ars.paquet.quantiques ?? []).find((q) => q.id.toLowerCase() === cle);
}

/** Le moteur d'origine du vaisseau, s'il est dans le paquet. */
export const moteurDorigine = (ars: Arsenal, v: Vaisseau) => moteur(ars, v.quantum[0]);

/** Les moteurs de la même taille que celui d'origine, du plus rapide au plus lent. */
export function moteursCompatibles(ars: Arsenal, v: Vaisseau): MoteurQuantique[] {
  const origine = moteurDorigine(ars, v);
  if (!origine) return [];
  return (ars.paquet.quantiques ?? []).filter((q) => q.taille === origine.taille).sort((a, b) => b.vitesse_m_s - a.vitesse_m_s);
}

/**
 * Durée d'un saut en secondes, mise en route non comprise : on accélère jusqu'à la vitesse de croisière,
 * on la tient, puis on freine de la même façon. Sur un trajet trop court pour atteindre la croisière,
 * on accélère jusqu'à mi-chemin puis on freine.
 */
export function dureeSaut(q: MoteurQuantique, metres: number): number {
  if (metres <= 0) return 0;
  const a = q.acceleration_2_m_s2 || q.acceleration_1_m_s2;
  if (!a) return metres / q.vitesse_m_s;
  const rampe = (q.vitesse_m_s * q.vitesse_m_s) / a; // distance d'accélération + de freinage
  return metres >= rampe ? metres / q.vitesse_m_s + q.vitesse_m_s / a : 2 * Math.sqrt(metres / a);
}

/** Carburant quantique brûlé sur la distance, en SCU. */
export const carburantSaut = (q: MoteurQuantique, metres: number) => (Math.max(0, metres) / GM) * q.carburant_scu_par_gm;

/** Distance franchissable avec un plein, en mètres ; null si le réservoir n'est pas connu. */
export function autonomieQuantique(q: MoteurQuantique, reservoirScu: number | undefined | null): number | null {
  return reservoirScu && q.carburant_scu_par_gm > 0 ? (reservoirScu / q.carburant_scu_par_gm) * GM : null;
}

export interface BilanTrajet {
  metres: number;
  /** Secondes de saut, mise en route comprise. */
  duree: number;
  carburant: number;
  /** Part du réservoir plein que ce trajet consomme (0 à 1 et plus) ; null si le réservoir n'est pas connu. */
  part: number | null;
  /** Le plein suffit-il ? null si le réservoir n'est pas connu. */
  suffisant: boolean | null;
  /** Nombre de fois que le plein permet de faire ce trajet. */
  fois: number | null;
}

/** Bilan d'un trajet fait en `sauts` sauts quantiques (chaque saut ajoute une mise en route). */
export function bilanTrajet(q: MoteurQuantique, metres: number, reservoirScu?: number | null, sauts = 1): BilanTrajet {
  const carburant = carburantSaut(q, metres);
  const part = reservoirScu ? carburant / reservoirScu : null;
  return {
    metres,
    duree: dureeSaut(q, metres) + Math.max(1, sauts) * (q.mise_en_route_s ?? 0),
    carburant,
    part,
    suffisant: part === null ? null : part <= 1,
    fois: part === null || part <= 0 ? null : Math.floor(1 / part),
  };
}
