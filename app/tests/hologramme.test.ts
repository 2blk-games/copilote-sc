import { describe, expect, it } from 'vitest';
import { trouverVaisseau } from '../src/lib/hologramme';

const index = {
  rsi_hermes: { nom: 'RSI Hermes', fichier: 'rsi_hermes.glb' },
  drak_cutlass_black: { nom: 'Drake Cutlass Black', fichier: 'drak_cutlass_black.glb' },
  drak_cutlass_black_exec_military: { nom: 'Drake Cutlass Black' },
  aegs_gladius: { nom: 'Aegis Gladius' },
};

describe('hologramme : quel modèle pour quel vaisseau', () => {
  it('par nom complet, nom court ou classe', () => {
    expect(trouverVaisseau(index, 'RSI Hermes')?.classe).toBe('rsi_hermes');
    expect(trouverVaisseau(index, 'Hermes')?.classe).toBe('rsi_hermes');
    expect(trouverVaisseau(index, 'DRAK_Cutlass_Black')?.classe).toBe('drak_cutlass_black');
  });
  it('préfère la variante qui a un modèle', () => {
    expect(trouverVaisseau(index, 'Cutlass Black')?.fichier).toBe('drak_cutlass_black.glb');
  });
  it('rien pour un inconnu', () => {
    expect(trouverVaisseau(index, 'Zeus')).toBeNull();
    expect(trouverVaisseau(index, null)).toBeNull();
  });
});
