import { describe, expect, it } from 'vitest';
import type { EtatDirect } from '@copilote/domaine';
import { bascules } from '../src/lib/bascules';

type Entree = Pick<EtatDirect, 'vaisseau' | 'vol'>;
const lire = (e: unknown) => Object.fromEntries(bascules(e as Entree).map((b) => [b.id, b]));

describe('bascules du vaisseau (PC et téléphone)', () => {
  it('n\'invente aucun état quand le jeu ne transmet rien', () => {
    for (const b of Object.values(lire({ vaisseau: null, vol: null }))) {
      expect(b.allume).toBeNull();
      expect(b.mot).toBe('État non transmis');
      expect(b.alerte ?? false).toBe(false);
    }
  });
  it('dit l\'état lu dans le jeu', () => {
    const b = lire({
      vaisseau: { lumieres: true, portes: { ouvertes: false, verrouillees: true }, energie: { centrales: true, moteurs: false } },
      vol: { train: 'sortie', decouple: false, atterri: false },
    });
    expect([b.feux.mot, b.train.mot, b.couple.mot, b.portes.mot, b.pret.mot]).toEqual(['Allumés', 'En sortie', 'Couplé', 'Verrouillées', 'En veille']);
    expect([b.feux.allume, b.train.allume, b.pret.allume]).toEqual([true, true, false]);
  });
  it('alerte pour une porte ouverte en vol, pas au sol', () => {
    const portes = { ouvertes: true, verrouillees: false };
    const vaisseau = { lumieres: false, portes, energie: null };
    expect(lire({ vaisseau, vol: { train: 'rentre', decouple: false, atterri: false } }).portes.alerte).toBe(true);
    expect(lire({ vaisseau, vol: { train: 'sorti', decouple: false, atterri: true } }).portes.alerte).toBe(false);
  });
});
