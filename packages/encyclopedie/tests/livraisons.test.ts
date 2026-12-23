// Tests sur le vrai paquet 5.0.0 des contrats de transport.
import { describe, expect, it } from 'vitest';
import paquetBrut from '../../../donnees/patchs/5.0.0/livraisons.json';
import { enCommun, filtrer, frequentation, nomMarchandise, replier, tournees, RANGS_TRANSPORT, type PaquetLivraisons } from '../src/index';

const p = paquetBrut as unknown as PaquetLivraisons;
const lieu = (nom: string) => p.lieux.findIndex((l) => l.nom === nom);

describe('paquet des livraisons', () => {
  it('porte sa source, sa date, sa version et sa confiance', () => {
    expect(p.version_jeu).toBe('5.0.0');
    expect(p.source).toBe('datacore-local');
    expect(p.confiance).toBe('moyenne');
    expect(p.lu_le).toMatch(/^2026-/);
  });
  it('ne renvoie que vers des lieux nommés qui existent', () => {
    expect(p.contrats.length).toBeGreaterThan(500);
    for (const c of p.contrats) {
      expect(c.departs.length).toBeGreaterThan(0);
      expect(c.arrivees.length).toBeGreaterThan(0);
      for (const g of [...c.departs, ...c.arrivees]) {
        expect(g.length).toBeGreaterThan(0);
        for (const i of g) expect(p.lieux[i]?.nom).toBeTruthy();
      }
    }
  });
  it('n’emploie que des rangs connus', () => {
    for (const c of p.contrats) if (c.rang) expect(RANGS_TRANSPORT).toContain(c.rang);
  });
});

describe('tournées', () => {
  it('regroupe les contrats qui partent d’Everus Harbor par destination possible', () => {
    const everus = lieu('Everus Harbor');
    expect(everus).toBeGreaterThanOrEqual(0);
    const t = tournees(p, everus, 'depart');
    expect(t.length).toBeGreaterThan(1);
    const total = t.reduce((s, g) => s + g.contrats.length, 0);
    expect(total).toBe(frequentation(p)[everus].departs);
    for (const g of t) for (const c of g.contrats) expect(c.departs.some((d) => d.includes(everus))).toBe(true);
    // Un même contrat n'apparaît que dans un groupe.
    expect(new Set(t.flatMap((g) => g.contrats.map((c) => c.id))).size).toBe(total);
    // Les groupes sûrs des deux côtés viennent d'abord.
    const rang = (g: (typeof t)[number]) => (g.sur ? 2 : 0) + (g.autre_sur ? 1 : 0);
    for (let i = 1; i < t.length; i++) expect(rang(t[i - 1])).toBeGreaterThanOrEqual(rang(t[i]));
  });
  it('marche aussi par lieu d’arrivée', () => {
    const cassillo = lieu('HDPC-Cassillo');
    const t = tournees(p, cassillo, 'arrivee');
    expect(t.length).toBeGreaterThan(0);
    for (const g of t) for (const c of g.contrats) expect(c.arrivees.some((d) => d.includes(cassillo))).toBe(true);
  });
  it('filtre par rang, donneur et taille de caisse', () => {
    const debut = filtrer(p, { rang_max: 'Rookie' });
    expect(debut.length).toBeGreaterThan(0);
    expect(debut.length).toBeLessThan(p.contrats.length);
    expect(debut.every((c) => !c.rang || ['Trainee', 'Rookie'].includes(c.rang))).toBe(true);
    expect(filtrer(p, { caisse_max: 4 }).every((c) => (c.scu_max_caisse ?? 0) <= 4)).toBe(true);
    expect(filtrer(p, { donneur: 'Red Wind Linehaul' }).every((c) => c.donneur === 'Red Wind Linehaul')).toBe(true);
    expect(filtrer(p).length).toBe(p.contrats.length);
  });
  it('replie les contrats qui ne diffèrent que par la marchandise', () => {
    const lignes = replier(p.contrats);
    expect(lignes.length).toBeLessThan(p.contrats.length);
    expect(lignes.reduce((s, l) => s + l.ids.length, 0)).toBe(p.contrats.length);
  });
  it('dit ce que deux contrats ont en commun', () => {
    const [a, b] = tournees(p, lieu('Everus Harbor'), 'depart')[0].contrats;
    expect(enCommun(a, b).depart).toContain(lieu('Everus Harbor'));
    expect(nomMarchandise('Iron_Ore')).toBe('Iron Ore');
    expect(nomMarchandise('AgriculturalSupplies')).toBe('Agricultural Supplies');
  });
});
