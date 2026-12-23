// Mise en forme propre au Trading : montants arrondis, âges de relevé, durées de trajet.
import { formatNombre } from '@copilote/ui';

const fr = (n: number, decimales: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: decimales }).replace(/\s/g, '\u202f');

/** Montant court : 998 400 → « 998 k », 1 284 500 → « 1,28 M », 640 → « 640 ». */
export function court(n: number): string {
  const a = Math.abs(n), signe = n < 0 ? '-' : '';
  return signe + (a >= 1e6 ? `${fr(a / 1e6, 2)} M` : a >= 1e3 ? `${fr(Math.round(a / 1e3), 0)} k` : formatNombre(a));
}
/** Montant court avec son signe : « +40 k », « -2 k ». */
export const ecartCourt = (n: number) => (n >= 0 ? '+' : '') + court(n);
/** Âge d'un relevé, en heures : « moins d'1 h », « 7 h », « 3 j ». */
export const age = (h: number) => (h < 1 ? "moins d'1 h" : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} j`);
/** Durée en minutes : « 22 min », « 1 h 06 ». */
export const duree = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}` : `${Math.round(m)} min`);
/** Part de 0 à 1 en pourcentage entier. */
export const pc = (x: number) => `${Math.round(x * 100)} %`;
/** Ton d'une chance (0 à 1) : sûr, à surveiller, risqué. */
export const tonChance = (c: number): 'ok' | 'attention' | 'danger' => (c >= 0.7 ? 'ok' : c >= 0.4 ? 'attention' : 'danger');
