import { describe, expect, it } from 'vitest';
import { fragment, STYLES } from '../src/carte/globes';

// Sous Windows, une boucle à bornes fixes dans ce programme a figé l'app 33 s (v0.5.0). Aucun test Linux ne le voit.
describe('programme des globes', () => {
  const types = [...new Set(Object.values(STYLES).map((s) => s.type))];
  it.each(types)('type %i : aucune boucle que Direct3D puisse dérouler', (t) => {
    const boucles = fragment(t).match(/for\([^)]*\)/g)!;
    expect(boucles.length).toBeGreaterThan(0);
    for (const b of boucles) expect(b).toContain('uN');
    expect(fragment(t)).toMatch(/const float uType=\d\.0;/);
    expect(fragment(t).match(/relief\(/g)).toHaveLength(2); // la définition et un seul appel
  });
});
