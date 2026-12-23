import { describe, expect, it } from 'vitest';
import { ecranAuto, raisonEcranAuto, ETAT_VIDE, FENETRE_COMMERCE_MS, type EtatDirect } from '../src';

const base = (x: Partial<EtatDirect>): EtatDirect => ({ ...ETAT_VIDE, ...x });
const T = 1_800_000_000_000;

describe('écran automatique', () => {
  it('rien au menu ou hors jeu', () => {
    expect(ecranAuto(base({ contexte: null }), T)).toBeNull();
    expect(ecranAuto(base({ contexte: 'pilote', menuOuvert: true }), T)).toBeNull();
  });
  it('à pied → À pied, aux commandes → Vol', () => {
    expect(ecranAuto(base({ contexte: 'pied' }), T)).toBe('pied');
    expect(ecranAuto(base({ contexte: 'pilote', operateur: 'vol' }), T)).toBe('vol');
  });
  it('mode minage → Minage, avant tout le reste', () => {
    const commerce = { scuABord: 32, dernier: 'achat' as const, dernierLe: T };
    expect(ecranAuto(base({ contexte: 'pilote', operateur: 'minage', commerce }), T)).toBe('minage');
  });
  it('combat ou missile → Vol', () => {
    expect(ecranAuto(base({ contexte: 'pilote', operateur: 'combat' }), T)).toBe('vol');
  });
  it('cargaison achetée récemment et aux commandes → Trading', () => {
    const commerce = { scuABord: 96, dernier: 'achat' as const, dernierLe: T - 60_000 };
    expect(ecranAuto(base({ contexte: 'pilote', operateur: 'vol', commerce }), T)).toBe('trading');
    expect(ecranAuto(base({ contexte: 'pilote', operateur: 'vol', commerce }), T + FENETRE_COMMERCE_MS)).toBe('vol');
    expect(ecranAuto(base({ contexte: 'pied', commerce }), T)).toBe('pied');
  });
  it('soute vidée → plus de Trading', () => {
    const commerce = { scuABord: 0, dernier: 'vente' as const, dernierLe: T };
    expect(ecranAuto(base({ contexte: 'pilote', commerce }), T)).toBe('vol');
  });
  it('donne la raison du changement', () => {
    expect(raisonEcranAuto(base({ contexte: 'pilote', operateur: 'minage' }), T)).toBe('mode minage activé');
    expect(raisonEcranAuto(base({ contexte: 'pilote', operateur: 'vol' }), T)).toBe('aux commandes');
    expect(raisonEcranAuto(base({ contexte: null }), T)).toBeNull();
  });
});
