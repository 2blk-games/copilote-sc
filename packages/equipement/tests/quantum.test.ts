import { describe, expect, it } from 'vitest';
import paquetBrut from '../../../donnees/patchs/5.0.0/equipement.json';
import {
  Arsenal, autonomieQuantique, bilanTrajet, carburantSaut, dureeSaut, moteur, moteurDorigine, moteursCompatibles,
  type MoteurQuantique, type PaquetEquipement,
} from '../src/index';

const ars = new Arsenal(paquetBrut as unknown as PaquetEquipement);
const q: MoteurQuantique = { id: 'Q', nom: 'Q', taille: 1, source: 'essai', vitesse_m_s: 100e6, acceleration_2_m_s2: 10e6, mise_en_route_s: 5, carburant_scu_par_gm: 0.01 };

describe('saut quantique', () => {
  it('trajet long : croisière plus une rampe', () => {
    // rampe = v²/a = 1 Gm ; 10 Gm → 100 s de croisière + 10 s
    expect(dureeSaut(q, 10e9)).toBeCloseTo(110);
  });
  it('trajet court : jamais à la vitesse de croisière', () => {
    expect(dureeSaut(q, 0.25e9)).toBeCloseTo(2 * Math.sqrt(0.25e9 / 10e6));
    expect(dureeSaut(q, 0)).toBe(0);
  });
  it('la durée ne fait pas de saut à la frontière entre les deux cas', () => {
    expect(dureeSaut(q, 1e9 - 1)).toBeCloseTo(dureeSaut(q, 1e9 + 1), 3);
  });
  it('carburant proportionnel à la distance, autonomie d\'après le réservoir', () => {
    expect(carburantSaut(q, 50e9)).toBeCloseTo(0.5);
    expect(autonomieQuantique(q, 2)).toBeCloseTo(200e9);
    expect(autonomieQuantique(q, undefined)).toBeNull();
  });
  it('bilan : mise en route par saut, part du plein, plein suffisant ou non', () => {
    const b = bilanTrajet(q, 50e9, 2, 2);
    expect(b.duree).toBeCloseTo(510 + 10);
    expect(b.part).toBeCloseTo(0.25);
    expect(b.suffisant).toBe(true);
    expect(b.fois).toBe(4);
    expect(bilanTrajet(q, 300e9, 2).suffisant).toBe(false);
    expect(bilanTrajet(q, 300e9).suffisant).toBeNull();
  });
});

describe('moteurs du patch', () => {
  it('chaque moteur a une vitesse, un carburant et une source', () => {
    const liste = ars.paquet.quantiques ?? [];
    expect(liste.length).toBeGreaterThan(30);
    for (const m of liste) {
      expect(m.vitesse_m_s, m.id).toBeGreaterThan(0);
      expect(m.carburant_scu_par_gm, m.id).toBeGreaterThan(0);
      expect(m.source, m.id).toMatch(/quantumdrive/);
    }
  });
  it('Cutlass Black : moteur d\'origine, réservoir, remplaçants de la même taille', () => {
    const v = ars.vaisseau('DRAK_Cutlass_Black')!;
    const origine = moteurDorigine(ars, v)!;
    expect(origine.nom).toBe('Odyssey');
    expect(v.reservoir_quantique_scu).toBeGreaterThan(0);
    const autres = moteursCompatibles(ars, v);
    expect(autres.length).toBeGreaterThan(5);
    expect(autres.every((m) => m.taille === origine.taille)).toBe(true);
    expect(autres[0].vitesse_m_s).toBeGreaterThanOrEqual(autres[1].vitesse_m_s);
    expect(moteur(ars, origine.id.toUpperCase())).toBe(origine);
    expect(autonomieQuantique(origine, v.reservoir_quantique_scu)!).toBeGreaterThan(50e9);
  });
});
