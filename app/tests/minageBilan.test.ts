import { beforeAll, describe, expect, it, vi } from 'vitest';

// L'état du calculateur vit dans le stockage de la fenêtre : on en pose un faux.
vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>;
  g.localStorage ??= { getItem: () => null, setItem: () => {} };
  g.window ??= { addEventListener: () => {} };
  g.$state ??= (x: unknown) => x;
});

describe('bilanRoche', () => {
  let bilan: typeof import('../src/lib/minage-bilan').bilanRoche;
  let minage: typeof import('../src/lib/minage.svelte').minage;
  beforeAll(async () => {
    ({ bilanRoche: bilan } = await import('../src/lib/minage-bilan'));
    ({ minage } = await import('../src/lib/minage.svelte'));
  });
  it('sans roche, ne donne ni gaz ni laser', () => {
    expect(bilan('MISC Prospector')).toMatchObject({ verdict: 'vide', gaz: null, lasers: [] });
  });
  it('avec une roche, donne le verdict en mots et des valeurs qui passent en JSON', () => {
    Object.assign(minage, { masse: 3000, resistance: 10 });
    const b = bilan('MISC Prospector');
    expect(b.verdict).not.toBe('vide');
    expect(b.titre).toBeTruthy();
    expect(b.vaisseau).toMatch(/Prospector/);
    expect(b.lasers.length).toBeGreaterThan(0);
    expect(JSON.parse(JSON.stringify(b))).toEqual(b);
  });
});
