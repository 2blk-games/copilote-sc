import { describe, expect, it } from 'vitest';
import { formatChrono, formatDistance, formatDuree, formatEcart, formatJour, formatNombre, part } from './format';

const f = '\u202f';

describe('formatNombre', () => {
  it('groupe par milliers avec une espace fine', () => {
    expect(formatNombre(1284500)).toBe(`1${f}284${f}500`);
    expect(formatNombre(999)).toBe('999');
    expect(formatNombre(-43200)).toBe(`−43${f}200`);
  });
  it('arrondit', () => expect(formatNombre(1999.6)).toBe(`2${f}000`));
});

describe('formatEcart', () => {
  it('met le signe plus seulement au-dessus de zéro', () => {
    expect(formatEcart(186400)).toBe(`+186${f}400`);
    expect(formatEcart(-500)).toBe('−500');
    expect(formatEcart(0)).toBe('0');
  });
});

describe('durées', () => {
  it('formatDuree', () => {
    expect(formatDuree(42)).toBe('42 s');
    expect(formatDuree(108)).toBe('1 min 48');
    expect(formatDuree(3700)).toBe('1 h 01');
    expect(formatDuree(-5)).toBe('0 s');
  });
  it('formatChrono', () => {
    expect(formatChrono(108)).toBe('1:48');
    expect(formatChrono(5)).toBe('0:05');
    expect(formatChrono(3700)).toBe('1:01:40');
  });
});

describe('formatDistance', () => {
  it('choisit l’unité', () => {
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(41_800_000)).toBe(`41${f}800 km`);
    expect(formatDistance(2.5e9)).toBe('2,5 Gm');
  });
});

describe('part', () => {
  it('borne entre 0 et 1', () => {
    expect(part(2, 3)).toBeCloseTo(0.667, 3);
    expect(part(5, 3)).toBe(1);
    expect(part(1, 0)).toBe(0);
  });
});

describe('formatJour', () => {
  const ici = new Date('2026-12-23T12:00:00');
  it("écrit le jour et le mois en court, sans l'année en cours", () => {
    expect(formatJour('2026-12-22T12:00:00', ici)).toBe('22 déc.');
    expect(formatJour(new Date('2026-07-01T12:00:00').getTime(), ici)).toBe('1 juil.');
  });
  it("ajoute l'année quand elle diffère", () => expect(formatJour('2025-01-03T12:00:00', ici)).toBe('3 janv. 2025'));
  it('rend une chaîne vide pour une date illisible', () => expect(formatJour('pas une date', ici)).toBe(''));
});
