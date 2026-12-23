import { describe, expect, it, vi } from 'vitest';
import type { EtatDirect } from '@copilote/domaine';

vi.mock('../src/lib/etat.svelte', () => ({ etat: {} }));
vi.mock('../src/lib/reglages.svelte', () => ({ reglages: {} }));
const { ALERTES } = await import('../src/lib/voix.svelte');

describe('alertes vocales', () => {
  const tombes = (niveau: number, allumes: boolean) => ALERTES.find((a) => a.id === 'boucliers')!
    .condition({ vaisseau: { boucliers: { niveau, faces: [niveau] }, energie: { generateursBoucliers: allumes, emetteursBoucliers: allumes } } } as unknown as EtatDirect);
  it('annonce des boucliers vidés, pas des boucliers éteints', () => {
    expect(tombes(0, true)).toBe(true);
    expect(tombes(0, false)).toBe(false);
    expect(tombes(1, true)).toBe(false);
  });
});
