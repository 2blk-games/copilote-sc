import { describe, expect, it } from 'vitest';
import { ECHELLE_MIN, echellePour } from '../src/lib/echelle';

describe("échelle de l'interface", () => {
  it('vaut 1 sur la fenêtre de référence', () => {
    expect(echellePour(1600, 900)).toBe(1);
  });
  it('rétrécit dans une petite fenêtre, sans passer sous le plancher', () => {
    expect(echellePour(1366, 768)).toBeCloseTo(0.853, 3);
    expect(echellePour(1280, 720)).toBeCloseTo(0.8, 5);
    expect(echellePour(420, 300)).toBe(ECHELLE_MIN);
  });
  it('garde un panneau détaché à sa taille', () => {
    expect(echellePour(440, 340, 1)).toBe(1);
    expect(echellePour(2560, 1440, 1)).toBeCloseTo(1.6, 5);
  });
  it('grandit avec un écran 1440p', () => {
    expect(echellePour(2560, 1440)).toBeCloseTo(1.6, 5);
  });
  it('suit le côté le plus serré', () => {
    expect(echellePour(3440, 1440)).toBeCloseTo(1.6, 5);
    expect(echellePour(2560, 900)).toBe(1);
  });
  it('ne dépasse pas 2,5', () => {
    expect(echellePour(7680, 4320)).toBe(2.5);
  });
  it('ne casse pas sur une fenêtre sans taille', () => {
    expect(echellePour(0, 0)).toBe(1);
    expect(echellePour(Number.NaN, 900)).toBe(1);
  });
});
