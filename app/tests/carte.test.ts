import { describe, expect, it } from 'vitest';
import paquet from '../../donnees/patchs/5.0.0/carte.json';
import { graduation, km, ressource, service } from '../src/carte/libelles';

const sansInsecables = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('libellés de la carte', () => {
  it('traduit tous les services du jeu, sauf les panneaux de contrats', () => {
    const connus = new Set(paquet.lieux.flatMap((l) => ('services' in l ? (l.services as string[]) : [])));
    const bruts = [...connus].filter((s) => service(s).nom === s && !/^(Hangar|Garage)/.test(s));
    expect(bruts.filter((s) => !/Career Board|Special Event/.test(s))).toEqual([]);
    expect(service('Landing Pad XL').nom).toBe("Aire d'atterrissage XL");
  });
  it('écrit les distances en français', () => {
    expect(sansInsecables(km(38_412_000))).toBe('38,4 M km');
    expect(sansInsecables(km(52_400))).toBe('52 000 km');
    expect(sansInsecables(km(812.4))).toBe('812 km');
    expect(ressource('Janalite (Caves only)')).toBe('Janalite, en grotte');
  });
  it('choisit une graduation ronde qui tient à l’écran', () => {
    for (const k of [0.3, 7, 4100, 88_000]) {
      const g = graduation(k);
      expect(g.px).toBeLessThanOrEqual(130);
      expect(g.px).toBeGreaterThan(45);
    }
  });
});
