// Comparaison de vaisseaux sur le paquet du patch.
import { describe, expect, it } from 'vitest';
import { Arsenal, MESURES, comparer, victoires, type PaquetEquipement } from '../src';
import paquet from '../../../donnees/patchs/5.0.0/equipement.json';

const ars = new Arsenal(paquet as unknown as PaquetEquipement);
const cutlass = ars.vaisseau('DRAK_Cutlass_Black')!;
const gladius = ars.vaisseau('AEGS_Gladius')!;
const ligne = (ls: ReturnType<typeof comparer>, id: string) => ls.find((l) => l.mesure.id === id)!;

describe('comparer des vaisseaux', () => {
  it('le paquet porte vitesses, soute, blindage et hydrogène', () => {
    expect(cutlass.soute_scu).toBe(46);
    expect(cutlass.vol?.scm_m_s).toBe(217);
    expect(cutlass.blindage?.points).toBeGreaterThan(1000);
    expect(cutlass.hydrogene_scu).toBeGreaterThan(0);
    expect(ars.vaisseau('DRAK_Caterpillar')?.soute_scu).toBe(576);
    const avecVol = ars.paquet.vaisseaux.filter((v) => v.vol?.scm_m_s).length;
    expect(avecVol / ars.paquet.vaisseaux.length).toBeGreaterThan(0.95);
  });
  it('Cutlass Black contre Gladius : la soute au Cutlass, la vitesse au Gladius', () => {
    const ls = comparer(ars, [cutlass, gladius]);
    expect(ligne(ls, 'soute').valeurs).toEqual([46, null]);
    expect(ligne(ls, 'soute').meilleurs).toEqual([]); // un seul a une soute : rien à départager
    expect(ligne(ls, 'scm').meilleurs).toEqual([1]);
    expect(ligne(ls, 'blindage').meilleurs).toEqual([0]);
    const v = victoires(ls, 2);
    expect(v[0] + v[1]).toBeGreaterThan(5);
  });
  it('une mesure où « moins » est mieux désigne la plus basse', () => {
    const ls = comparer(ars, [ars.vaisseau('DRAK_Caterpillar')!, gladius]);
    const l = ligne(ls, 'recu_energie');
    expect(l.valeurs[0]).toBeLessThan(l.valeurs[1]!);
    expect(l.meilleurs).toEqual([0]);
  });
  it('pas de gagnant à égalité, ni pour une mesure sans sens du mieux', () => {
    const ls = comparer(ars, [cutlass, cutlass]);
    expect(ls.every((l) => l.meilleurs.length === 0)).toBe(true);
    expect(ligne(comparer(ars, [cutlass, gladius]), 'equipage').meilleurs).toEqual([]);
  });
  it('un vaisseau seul : toutes ses mesures connues, aucune vide', () => {
    const ls = comparer(ars, [cutlass]);
    expect(ls.length).toBeGreaterThan(14);
    expect(ls.length).toBeLessThanOrEqual(MESURES.length);
    expect(ls.every((l) => l.valeurs[0] !== null)).toBe(true);
  });
});
