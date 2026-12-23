import { describe, expect, it } from 'vitest';
import { SOLR2 } from '@copilote/commandes';
import { ANCRES, colonneDe, pointDe, vueDe } from '../src/commandes/modele3d';

describe('repères du SOL-R 2 sur le modèle 3D', () => {
  it('chaque commande du stick a son repère, et aucun repère ne reste sans commande', () => {
    expect(Object.keys(ANCRES).sort()).toEqual(SOLR2.map((c) => c.id).sort());
  });
  it('tous les repères tiennent dans le modèle', () => {
    for (const [id, a] of Object.entries(ANCRES)) {
      expect(Math.abs(a.p[0]), id).toBeLessThanOrEqual(0.7);
      expect(Math.abs(a.p[1]), id).toBeLessThanOrEqual(0.95);
      expect(Math.abs(a.p[2]), id).toBeLessThanOrEqual(0.71);
    }
  });
  it('le socle et la tête gardent leur place sur le stick gauche, la poignée passe de l\'autre côté', () => {
    expect(pointDe('G', 'bouton5')).toEqual(pointDe('D', 'bouton5'));
    expect(pointDe('G', 'chapeau30')).toEqual(pointDe('D', 'chapeau30'));
    expect(pointDe('G', 'petitdoigt')![0]).toBeCloseTo(-pointDe('D', 'petitdoigt')![0]);
    expect(colonneDe('D', 'petitdoigt')).toBe('g');
    expect(colonneDe('G', 'petitdoigt')).toBe('d');
    expect(vueDe('G', 'gachette')).toBeCloseTo(-vueDe('D', 'gachette')!);
    expect(vueDe('D', 'bouton5')).toBeNull();
  });
  it('les étiquettes se partagent à peu près également entre les deux colonnes', () => {
    for (const cote of ['G', 'D'] as const) {
      const gauche = SOLR2.filter((c) => colonneDe(cote, c.id) === 'g').length;
      expect(Math.abs(SOLR2.length - 2 * gauche), cote).toBeLessThanOrEqual(2);
    }
  });
  it('un bouton du pavé gauche a son étiquette à gauche, son jumeau à droite', () => {
    expect(colonneDe('D', 'bouton5')).toBe('g');
    expect(colonneDe('D', 'bouton16')).toBe('d');
    expect(colonneDe('G', 'selecteur')).toBe('d');
  });
});
