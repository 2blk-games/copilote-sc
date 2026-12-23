// Où se trouve chaque commande du SOL-R 2 sur le modèle 3D de l'écran Commandes (ADR 0015).
//
// Le modèle est celui de l'app HOTAS Uplink (DeltaWerks) : l'app ne le contient pas, elle le télécharge
// sur un clic du joueur (voir modele.svelte.ts). Ce fichier ne contient que nos propres relevés : pour
// chaque commande, le point de sa surface, mesuré le 23/12/2026 en lançant un rayon sur le modèle.
// Repère du modèle : y vers le haut, z vers le pilote, x vers sa droite ; 1 unité ≈ 19 cm.
//
// Le fichier décrit le stick de la main droite. Le stick gauche a le même socle et la même tête, avec
// les mêmes numéros (notice Thrustmaster du Sol-R : seuls le repose-pouce, le repose-main et le bouton
// amovible changent de côté). On l'obtient donc en retournant la poignée seule, comme dans un miroir.

import type { Cote } from '@copilote/commandes';

export interface Ancre {
  /** Point de la commande, stick droit. */
  p: [number, number, number];
  /** Sur la poignée : le point passe de l'autre côté sur le stick gauche. */
  poignee?: true;
  /** Angle de vue (radians autour de l'axe vertical, stick droit) d'où la commande se voit bien ; absent : de face. */
  vue?: number;
  /** Colonne d'étiquettes imposée, pour les commandes posées sur l'axe du manche. */
  colonne?: 'g' | 'd';
}

/** Les deux gâchettes sont sous le capot, du côté opposé au pilote : on les regarde de trois quarts arrière. */
const ARRIERE = -Math.PI * 0.64;

export const ANCRES: Record<string, Ancre> = {
  // Tête du manche, face au pilote
  ministick: { p: [0, 0.847, 0.066], colonne: 'd' },
  // Bouton 29 : supposé être l'appui sur le mini-stick, d'après les schémas de la notice. Pas vérifié sur un stick.
  bouton29: { p: [0, 0.737, 0.046], colonne: 'g' },
  chapeau30: { p: [-0.163, 0.829, 0.065] },
  chapeau40: { p: [0.163, 0.829, 0.061] },
  bouton35: { p: [-0.114, 0.687, 0.111] },
  bouton39: { p: [0.113, 0.687, 0.112] },
  molette: { p: [0, 0.616, 0.162], colonne: 'g' },
  // Sous le capot : la lame noire (qu'on pousse ou qu'on tire) et la gâchette orange à deux crans
  rapide: { p: [0, 0.581, -0.472], vue: ARRIERE, colonne: 'd' },
  gachette: { p: [0, 0.4, -0.251], vue: ARRIERE, colonne: 'd' },
  // Poignée
  manche: { p: [0, 0.164, 0.217], colonne: 'g' },
  petitdoigt: { p: [-0.101, -0.041, -0.041], poignee: true, vue: -Math.PI * 0.45 },
  // Socle : deux rangées d'interrupteurs, deux pavés de quatre boutons, puis molette, gaz et sélecteur
  inter1: { p: [-0.547, -0.535, -0.295] },
  inter2: { p: [-0.395, -0.536, -0.295] },
  inter3: { p: [0.387, -0.536, -0.302] },
  inter4: { p: [0.547, -0.537, -0.302] },
  bouton5: { p: [-0.544, -0.544, -0.112] },
  bouton6: { p: [-0.392, -0.544, -0.112] },
  bouton7: { p: [-0.544, -0.544, 0.082] },
  bouton8: { p: [-0.392, -0.544, 0.082] },
  bouton17: { p: [0.392, -0.544, -0.112] },
  bouton16: { p: [0.547, -0.544, -0.112] },
  bouton19: { p: [0.392, -0.544, 0.082] },
  bouton18: { p: [0.547, -0.544, 0.082] },
  encodeur: { p: [-0.461, -0.481, 0.29] },
  // Axes 7 et 8 : pas de commande à eux, ce sont les axes virtuels de la molette crantée et de la
  // molette SCROLL (panneau Thrustmaster). Le repère est posé sur la graduation de la molette crantée.
  reglages: { p: [-0.581, -0.611, 0.306] },
  gaz: { p: [0, -0.564, 0.404], colonne: 'd' },
  selecteur: { p: [0.456, -0.48, 0.29] },
};

/** Le point d'une commande sur le stick demandé. */
export function pointDe(cote: Cote, id: string): [number, number, number] | null {
  const a = ANCRES[id];
  if (!a) return null;
  return a.poignee && cote === 'G' ? [-a.p[0], a.p[1], a.p[2]] : a.p;
}

/** L'angle d'où regarder une commande cachée de face ; le stick gauche se tourne dans l'autre sens. */
export function vueDe(cote: Cote, id: string): number | null {
  const v = ANCRES[id]?.vue;
  return v == null ? null : cote === 'G' ? -v : v;
}

/** Colonne d'étiquettes d'une commande : celle du côté où elle se trouve sur le stick, vu par le pilote. */
export function colonneDe(cote: Cote, id: string): 'g' | 'd' {
  const a = ANCRES[id];
  if (!a) return 'g';
  if (a.colonne) return a.colonne;
  return (pointDe(cote, id) as [number, number, number])[0] < 0 ? 'g' : 'd';
}
