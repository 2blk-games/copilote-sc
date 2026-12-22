import { describe, expect, it } from 'vitest';
import { echellePour } from '../src/lib/echelle';

describe("échelle de l'interface", () => {
  it('reste à 1 sur la fenêtre de référence et en dessous', () => {
    expect(echellePour(1600, 900)).toBe(1);
    expect(echellePour(1280, 720)).toBe(1);
    expect(echellePour(420, 300)).toBe(1);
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
