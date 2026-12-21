import { describe, expect, it } from 'vitest';
import paquet from '../../../donnees/patchs/5.0.0/minage.json';
import { calculer, equipementOrigine, masseMax, vaisseauDepuisNom, type PaquetMinage } from '../src/index';

const p = paquet as unknown as PaquetMinage;

describe('paquet 5.0.0', () => {
  it('a les lasers et vaisseaux attendus', () => {
    expect(p.lasers.find((l) => l.id === 'Mining_Laser_GRIN_Arbor_S1')?.puissance).toBe(2340);
    expect(equipementOrigine(p, 'argo_mole')).toHaveLength(3);
    expect(p.modele_casse.puissance_par_masse).toBeGreaterThan(0);
  });
  it('reconnaît le vaisseau à partir du nom de la télémétrie', () => {
    expect(vaisseauDepuisNom(p, 'MISC Prospector')).toBe('misc_prospector');
    expect(vaisseauDepuisNom(p, 'Argo MOLE')).toBe('argo_mole');
    expect(vaisseauDepuisNom(p, 'RSI Hermes')).toBeNull();
  });
});

describe('calcul de casse', () => {
  const prospector = equipementOrigine(p, 'misc_prospector');
  it('casse une petite roche peu résistante avec un Prospector', () => {
    const r = calculer(p, prospector, { masse: 4000, resistance: 20 });
    expect(['cassable', 'juste']).toContain(r.verdict);
    expect(r.gaz).toBeGreaterThan(0);
    expect(r.gaz).toBeLessThanOrEqual(1);
  });
  it('refuse une roche énorme', () => {
    expect(calculer(p, prospector, { masse: 200000, resistance: 60 }).verdict).toBe('impossible');
  });
  it('plus de résistance = masse cassable plus faible', () => {
    expect(masseMax(p, prospector, 10)).toBeGreaterThan(masseMax(p, prospector, 60));
  });
  it('les trois lasers du MOLE ensemble cassent plus lourd qu’un seul', () => {
    const mole = equipementOrigine(p, 'argo_mole');
    const seul = mole.map((t, i) => ({ ...t, eteinte: i > 0 }));
    expect(masseMax(p, mole, 30)).toBeGreaterThan(masseMax(p, seul, 30));
  });
  it('un gadget qui baisse la résistance peut être conseillé', () => {
    const max = masseMax(p, prospector, 70);
    const r = calculer(p, prospector, { masse: max * 1.1, resistance: 70 });
    expect(r.verdict).toBe('impossible');
    expect(r.gadgetConseille).not.toBeNull();
  });
  it('pas de roche, pas de verdict', () => {
    expect(calculer(p, prospector, { masse: 0, resistance: 0 }).verdict).toBe('vide');
  });
});
