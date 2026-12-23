// Le voyage quantique de bout en bout : distance de la carte du patch, moteur et réservoir des fiches du patch.
import { describe, expect, it } from 'vitest';
import { Atlas, trajet, trouverNom, type PaquetCarte } from '@copilote/carte';
import { Arsenal, bilanTrajet, moteurDorigine, type PaquetEquipement } from '@copilote/equipement';
import carte from '../../donnees/patchs/5.0.0/carte.json';
import equipement from '../../donnees/patchs/5.0.0/equipement.json';

const atlas = new Atlas(carte as unknown as PaquetCarte);
const ars = new Arsenal(equipement as unknown as PaquetEquipement);

describe('trajet quantique sur les données du patch', () => {
  it('Lorville → New Babbage en Cutlass Black : quelques minutes, une fraction du plein', () => {
    const t = trajet(atlas, trouverNom(atlas, 'Lorville')!, trouverNom(atlas, 'New Babbage')!)!;
    const v = ars.vaisseau('DRAK_Cutlass_Black')!;
    const b = bilanTrajet(moteurDorigine(ars, v)!, t.km * 1000, v.reservoir_quantique_scu);
    expect(t.km).toBeGreaterThan(1e6);
    expect(b.duree).toBeGreaterThan(60);
    expect(b.duree).toBeLessThan(20 * 60);
    expect(b.part!).toBeGreaterThan(0);
    expect(b.part!).toBeLessThan(1);
  });
});
