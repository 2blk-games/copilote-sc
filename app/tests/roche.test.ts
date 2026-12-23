// La roche du cadran de minage : sa taille suit la masse, sa forme est répétable.
import { describe, expect, it } from 'vitest';
import { construireRoche, echellePourMasse } from '../src/lib/roche';

describe('echellePourMasse', () => {
  it('garde une taille lisible sans masse', () => {
    expect(echellePourMasse(null)).toBeCloseTo(0.7);
    expect(echellePourMasse(0)).toBeCloseTo(0.7);
  });
  it('grandit avec la masse, sans sortir du cadran', () => {
    const tailles = [200, 1000, 5000, 20000, 90000].map(echellePourMasse);
    for (let i = 1; i < tailles.length; i++) expect(tailles[i]).toBeGreaterThanOrEqual(tailles[i - 1]);
    expect(tailles[0]).toBeCloseTo(0.55);
    expect(tailles.at(-1)).toBeCloseTo(1);
  });
});

describe('construireRoche', () => {
  it('rend toujours la même roche, centrée et de taille bornée', () => {
    const a = construireRoche().geometry.attributes.position;
    const b = construireRoche().geometry.attributes.position;
    expect(Array.from(a.array)).toEqual(Array.from(b.array));
    let max = 0;
    for (let i = 0; i < a.count; i++) max = Math.max(max, Math.hypot(a.getX(i), a.getY(i), a.getZ(i)));
    expect(max).toBeGreaterThan(0.6);
    expect(max).toBeLessThan(1.5);
  });
});
