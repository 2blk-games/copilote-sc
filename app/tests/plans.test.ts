import { describe, expect, it } from 'vitest';
import { Atlas, type PaquetCarte } from '@copilote/carte';
import { creerCatalogue, effetsQualite, originesTriees, type Contrat, type PaquetMissions } from '@copilote/missions';
import missions from '../../donnees/patchs/5.0.0/missions.json';
import carte from '../../donnees/patchs/5.0.0/carte.json';
import { bonusLisible, chanceLisible, dureeLisible, exigences, exigenceLisible, genreDe, indexGisements, lignesOrigines, ouTrouver, proprieteDe, reputationsUtiles } from '../src/lib/plans';

const p = missions as unknown as PaquetMissions;
const cat = creerCatalogue(p);
const gisements = indexGisements(new Atlas(carte as unknown as PaquetCarte));
const F = 'factionreputation_lawful_foxwellenforcement';
const E = 'factionreputationscope';
const R = (n: number) => `reputationstanding_factionrep_rank${n}`;
const contrat = (rang: Contrat['rang']): Contrat => ({ titre: 'x', rang, ids: ['x'], source: 't' });

describe('écran Plans et récompenses', () => {
  it('fond les conditions répétées sur une même réputation', () => {
    expect(exigences(p, contrat([[F, E, R(1), R(4)], [F, E, R(2), R(6)]]))).toEqual([[F, E, R(2), R(4)]]);
  });
  it('ne modifie pas les données en les fondant', () => {
    const c = contrat([[F, E, R(1), R(4)], [F, E, R(2), R(3)]]);
    exigences(p, c);
    expect(c.rang![0]).toEqual([F, E, R(1), R(4)]);
  });
  it('écrit la condition en clair, sans citer le rang le plus haut comme une limite', () => {
    expect(exigenceLisible(p, [F, E, R(1), R(6)])).toBe('Foxwell Enforcement : Jr. Contractor ou plus');
    expect(exigenceLisible(p, [F, E, R(1), R(2)])).toBe('Foxwell Enforcement : de Jr. Contractor à Contractor');
  });
  it('regroupe les contrats identiques à l\'écran sans en perdre', () => {
    for (const plan of p.plans) {
      const liste = originesTriees(cat, plan.id, {});
      const lignes = lignesOrigines(p, liste);
      expect(lignes.reduce((n, l) => n + l.variantes, 0)).toBe(liste.length);
    }
  });
  it('sait dire ce qu\'est chaque plan et nomme en français tous les effets de qualité', () => {
    for (const plan of p.plans) {
      expect(genreDe(plan)).not.toMatch(/undefined|_/);
      for (const b of effetsQualite(plan, 500)) expect(proprieteDe(p, b.propriete)).not.toBe(p.proprietes[b.propriete].nom);
    }
  });
  it('trouve où miner une matière malgré les écritures différentes de la carte', () => {
    expect(ouTrouver(gisements('Tungsten'))).toMatch(/^En vaisseau : /);
    expect(gisements('Savrilium').length).toBeGreaterThan(0);
    expect(gisements('Janalite').length).toBeGreaterThan(10);
    expect(ouTrouver(gisements('Wikelo Favor'))).toBeNull();
  });
  it('met en forme les chances, durées et bonus', () => {
    expect([chanceLisible(0.004), chanceLisible(0.077), chanceLisible(1)]).toEqual(['< 1 %', '8 %', '100 %']);
    expect([dureeLisible(10), dureeLisible(780), dureeLisible(3900)]).toEqual(['10 s', '13 min', '1 h 5 min']);
    expect(bonusLisible({ propriete: 'x', mode: 'x', valeur: 0.9 })).toBe('−10 %');
  });
  it('classe les réputations par nombre de contrats', () => {
    const r = reputationsUtiles(p);
    expect(r[0].contrats).toBeGreaterThan(r.at(-1)!.contrats);
  });
});
