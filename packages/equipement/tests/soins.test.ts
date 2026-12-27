// Les stylos médicaux sur le paquet du patch.
import { describe, expect, it } from 'vitest';
import { attente, bdlApres, palier, pourSymptome, resteAvantSurdose, soulage, symptomes, type PaquetSoins } from '../src/soins';
import paquetJson from '../../../donnees/patchs/5.0.0/soins.json';

const paquet = paquetJson as unknown as PaquetSoins;
const stylo = (id: string) => paquet.injecteurs.find((i) => i.id === id)!;

describe('soins du patch 5.0.0', () => {
  it('lit les stylos avec leur vrai nom', () => {
    expect(paquet.injecteurs.length).toBeGreaterThanOrEqual(12);
    expect(stylo('crlf_consumable_healing_01').nom).toBe('MedPen (Hemozal)');
    expect(stylo('crlf_consumable_gopill_01').nom).toBe('BoostPen (Modamphetamine)');
    expect(new Set(paquet.injecteurs.map((i) => i.nom)).size).toBe(paquet.injecteurs.length);
  });

  it('dit ce que chaque stylo soulage', () => {
    expect(soulage(stylo('crlf_consumable_healing_01'))).toEqual(['Points de vie, saignement']);
    expect(soulage(stylo('crlf_consumable_painkiller_01'))).toContain('Jambe blessée (boiterie)');
    expect(soulage(stylo('crlf_consumable_radiation_01'))).toEqual(['Radiations']);
    expect(symptomes(paquet)).toContain('Surdose');
  });

  it('propose pour un symptôme le stylo qui charge le moins le sang', () => {
    const l = pourSymptome(paquet, 'Radiations');
    expect(l.length).toBeGreaterThanOrEqual(2);
    expect(l[0].bdl).toBeLessThanOrEqual(l[l.length - 1].bdl);
    expect(pourSymptome(paquet, 'Surdose').map((i) => i.id)).toEqual(['crlf_consumable_overdoserevival_01']);
  });

  it('compte le taux de drogue et son palier', () => {
    const bdl = bdlApres(paquet, { crlf_consumable_healing_01: 2 });
    expect(bdl).toBe(60);
    expect(palier(paquet, bdl)?.type).toBe('MildlyIntoxicated');
    expect(palier(paquet, 20)).toBeNull();
    expect(palier(paquet, 120)?.type).toBe('Overdosed');
    expect(bdlApres(paquet, { crlf_consumable_healing_01: 50 })).toBe(paquet.bdl!.maximum);
  });

  it("donne l'attente et ce qu'on peut encore prendre", () => {
    expect(attente(paquet, 40, 50)).toBe(0);
    expect(attente(paquet, 60, 50)).toBeCloseTo(10 / paquet.bdl!.baisse_par_s, 5);
    expect(resteAvantSurdose(paquet, 60, stylo('crlf_consumable_healing_01'))).toBe(1);
    expect(resteAvantSurdose(paquet, 0, stylo('crlf_consumable_overdoserevival_01'))).toBeNull();
  });
});
