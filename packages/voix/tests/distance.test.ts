import { describe as decrireDistance, expect as attendre, it as cas } from 'vitest';
import { distanceDite } from '../src/nombres';

decrireDistance('distanceDite', () => {
  cas('garde deux chiffres et accorde', () => {
    attendre(distanceDite(430)).toBe('quatre cent trente mètres');
    attendre(distanceDite(1000)).toBe('un kilomètre');
    attendre(distanceDite(12_400)).toBe('douze kilomètres');
    attendre(distanceDite(1_234_000)).toBe('mille deux cents kilomètres');
    attendre(distanceDite(22_000_000_000)).toBe('vingt-deux millions de kilomètres');
  });
});
