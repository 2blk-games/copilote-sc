import { describe, expect, it } from 'vitest';
import paquet from '../../../donnees/patchs/5.0.0/gisements.json';
import { chercherMateriau, contenuZone, materiaux, ouTrouver, type PaquetGisements } from '../src/gisements';

const p = paquet as unknown as PaquetGisements;

describe('paquet gisements 5.0.0', () => {
  it('couvre les trois systèmes et les quatre modes', () => {
    expect(new Set(p.zones.map((z) => z.systeme))).toEqual(new Set(['stanton', 'pyro', 'nyx']));
    expect(p.zones).toHaveLength(47);
    const modes = new Set(p.gisements.map((g) => g.mode));
    expect(modes).toEqual(new Set(['vaisseau', 'roc', 'main', 'cueillette']));
  });
  it('donne des parts qui font 100 % dans chaque mode de chaque zone', () => {
    for (const z of p.zones) {
      for (const m of Object.values(z.modes)) {
        const total = m!.parts.reduce((s, x) => s + x.part_pct, 0);
        expect(total).toBeGreaterThan(99.8);
        expect(total).toBeLessThan(100.2);
      }
    }
  });
  it('rattache chaque part à un gisement connu', () => {
    const ids = new Set(p.gisements.map((g) => g.id));
    for (const z of p.zones) for (const m of Object.values(z.modes)) for (const x of m!.parts) expect(ids.has(x.gisement)).toBe(true);
  });
});

describe('recherche de matériau', () => {
  it('trouve en français, en anglais et sans accent', () => {
    expect(chercherMateriau(p, 'ourat')[0].id).toBe('ouratite');
    expect(chercherMateriau(p, 'beryl')[0].id).toBe('beryl');
    expect(chercherMateriau(p, 'Béryl')[0].id).toBe('beryl');
    expect(chercherMateriau(p, 'tungstène')[0].id).toBe('tungsten');
    expect(chercherMateriau(p, '')).toEqual([]);
  });
  it('réunit surface et astéroïde sous un même matériau', () => {
    const ouratite = materiaux(p).filter((m) => m.id === 'ouratite');
    expect(ouratite).toHaveLength(1);
    expect(ouratite[0].modes).toEqual(['vaisseau']);
  });
});

describe('où trouver', () => {
  it('place l’ouratite sur Hurston, Arial, Aberdeen et la ceinture de Yela', () => {
    const zones = ouTrouver(p, 'ouratite').map((t) => t.zone.id).sort();
    expect(zones).toEqual(['hpp_stanton1', 'hpp_stanton1a', 'hpp_stanton1b', 'hpp_stanton2c_belt']);
  });
  it('classe par part, puis par distance', () => {
    const loin: Record<string, number> = { hpp_stanton1: 300, hpp_stanton1a: 100, hpp_stanton1b: 200, hpp_stanton2c_belt: 50 };
    const r = ouTrouver(p, 'ouratite', { distanceKm: (z) => loin[z.id] ?? null });
    expect(r.map((t) => t.part_pct)).toEqual([10, 10, 10, 10]);
    expect(r.map((t) => t.zone.id)).toEqual(['hpp_stanton2c_belt', 'hpp_stanton1a', 'hpp_stanton1b', 'hpp_stanton1']);
  });
  it('filtre par mode et par système', () => {
    const hadanite = ouTrouver(p, 'hadanite', { mode: 'main', systemes: ['stanton'] });
    expect(hadanite.length).toBeGreaterThan(0);
    expect(hadanite.every((t) => t.zone.systeme === 'stanton' && t.mode === 'main')).toBe(true);
    expect(ouTrouver(p, 'hadanite', { mode: 'vaisseau' })).toEqual([]);
  });
  it('liste les gemmes au ROC de Daymar', () => {
    const roc = contenuZone(p, 'hpp_stanton2b', 'roc');
    expect(roc.map((x) => [x.gisement.materiau, x.part_pct])).toEqual([['beradom', 48], ['feynmaline', 40], ['glacosite', 12]]);
  });
});
