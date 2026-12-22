// Historique du pouls : un relevé par seconde, gardé deux minutes, pour tracer sa courbe à l'écran À pied.
// Rien n'est écrit sur le disque : la courbe repart de zéro à chaque lancement.
import { etat } from './etat.svelte';

const DUREE_S = 120;
export const pouls = $state<{ releves: number[] }>({ releves: [] });
let minuteur: ReturnType<typeof setInterval> | undefined;

/** Démarre le suivi (une seule fois, quel que soit le nombre de panneaux ouverts). */
export function suivrePouls() {
  if (minuteur) return;
  minuteur = setInterval(() => {
    const bpm = etat.pied?.poulsBpm;
    if (!bpm || bpm <= 0) return;
    pouls.releves.push(bpm);
    if (pouls.releves.length > DUREE_S) pouls.releves.shift();
  }, 1000);
}

/** Bornes de l'échelle : au moins 55 à 110 battements, élargies seulement si le pouls en sort. */
export function echellePouls(releves: number[]): [number, number] {
  if (!releves.length) return [55, 110];
  return [Math.min(55, Math.min(...releves) - 5), Math.max(110, Math.max(...releves) + 5)];
}

/** Tracé SVG de la courbe dans un cadre `largeur` × `hauteur` : le dernier relevé est collé à droite. */
export function tracePouls(releves: number[], largeur: number, hauteur: number): { ligne: string; fin: [number, number] } | null {
  if (!releves.length) return null;
  const [bas, haut] = echellePouls(releves);
  const pas = largeur / (DUREE_S - 1);
  const x = (i: number) => largeur - (releves.length - 1 - i) * pas;
  const y = (v: number) => hauteur - 3 - ((v - bas) / (haut - bas)) * (hauteur - 6);
  const ligne = releves.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  return { ligne, fin: [largeur, y(releves[releves.length - 1])] };
}
