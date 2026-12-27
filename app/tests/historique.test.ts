import { describe, expect, it } from 'vitest';
import { Historique } from '../src/lib/historique';

describe('fil des écrans visités', () => {
  it('recule puis avance d\'une visite', () => {
    const fil = new Historique({ module: 'tableau' });
    fil.noter({ module: 'trading', vue: 'routes' });
    fil.noter({ module: 'trading', vue: 'loi' });
    expect(fil.aller(-1)).toEqual({ module: 'trading', vue: 'routes' });
    fil.noter({ module: 'trading', vue: 'routes' });
    expect(fil.aller(-1)).toEqual({ module: 'tableau' });
    fil.noter({ module: 'tableau' });
    expect(fil.aller(-1)).toBeNull();
    expect(fil.aller(1)).toEqual({ module: 'trading', vue: 'routes' });
    fil.noter({ module: 'trading', vue: 'routes' });
    expect(fil.aller(1)).toEqual({ module: 'trading', vue: 'loi' });
  });

  it('une nouvelle visite après un retour efface ce qui suivait', () => {
    const fil = new Historique({ module: 'tableau' });
    fil.noter({ module: 'hangar', vue: 'flotte' });
    fil.aller(-1);
    fil.noter({ module: 'tableau' });
    fil.noter({ module: 'carte' });
    expect(fil.aller(1)).toBeNull();
    expect(fil.aller(-1)).toEqual({ module: 'tableau' });
  });

  it('ne compte pas deux fois le même écran', () => {
    const fil = new Historique({ module: 'tableau' });
    fil.noter({ module: 'tableau' });
    fil.noter({ module: 'session', vue: 'bilan' });
    fil.noter({ module: 'session', vue: 'bilan' });
    expect(fil.aller(-1)).toEqual({ module: 'tableau' });
    fil.noter({ module: 'tableau' });
    expect(fil.aller(-1)).toBeNull();
  });

  it('enchaîne deux retours sans attendre l\'affichage du premier', () => {
    const fil = new Historique({ module: 'a' });
    fil.noter({ module: 'b' });
    fil.noter({ module: 'c' });
    expect(fil.aller(-1)).toEqual({ module: 'b' });
    expect(fil.aller(-1)).toEqual({ module: 'a' });
    fil.noter({ module: 'a' });
    expect(fil.aller(1)).toEqual({ module: 'b' });
  });

  it('oublie les plus vieilles visites au-delà de sa longueur', () => {
    const fil = new Historique({ module: 'm0' }, 3);
    for (let i = 1; i <= 5; i++) fil.noter({ module: `m${i}` });
    expect([fil.aller(-1), fil.aller(-1), fil.aller(-1), fil.aller(-1)].map((l) => l?.module ?? null)).toEqual(['m4', 'm3', 'm2', null]);
  });
});
