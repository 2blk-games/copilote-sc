import { describe, expect, it } from 'vitest';
import {
  avancer, DELAI_FIN_COMBAT_MS, DELAI_MS, DELAI_TOUCHER_MS, ETAT_VIDE, pagePour, situation, SUIVI_VIDE,
  type EtatDirect, type Situation, type Suivi,
} from '../src';

const T = 1_800_000_000_000;
const vaisseau = { nom: 'x' } as EtatDirect['vaisseau'];
const pied = { sante: 1 } as EtatDirect['pied'];
const alarmes = (misl: string) => ({ misl }) as EtatDirect['alarmes'];
const vol = (atterri = false) => ({ atterri }) as EtatDirect['vol'];
const e = (x: Partial<EtatDirect>): EtatDirect => ({ ...ETAT_VIDE, contexte: 'pilote', operateur: 'vol', vaisseau, pied, vol: vol(), ...x });

describe('situation', () => {
  it('reconnaît chaque situation', () => {
    expect(situation(e({}), T)).toBe('vol');
    expect(situation(e({ vol: vol(true) }), T)).toBe('pose');
    expect(situation(e({ operateur: 'combat' }), T)).toBe('combat');
    expect(situation(e({ operateur: 'minage' }), T)).toBe('minage');
    expect(situation(e({ contexte: 'eva', vaisseau: null }), T)).toBe('pied');
    expect(situation(e({ quantum: { etat: 'voyage' } as EtatDirect['quantum'] }), T)).toBe('saut');
    expect(situation(ETAT_VIDE, T)).toBe('attente');
  });
  it('un missile passe avant le minage et le saut', () => {
    expect(situation(e({ operateur: 'minage', alarmes: alarmes('majeur') }), T)).toBe('combat');
  });
  it('le chargement ne compte que posé, et peu après l\'achat', () => {
    const commerce = { scuABord: 96, dernier: 'achat' as const, dernierLe: T - 60_000 };
    expect(situation(e({ commerce, vol: vol(true) }), T)).toBe('cargaison');
    expect(situation(e({ commerce }), T)).toBe('vol');
    expect(situation(e({ commerce, vol: vol(true) }), T + 3_600_000)).toBe('pose');
  });
  it('ne dit rien dans un menu', () => expect(situation(e({ menuOuvert: true }), T)).toBeNull());
});

describe('avancer', () => {
  const en = (s: Situation): Suivi => ({ situation: s, candidate: null, depuis: T });
  it('ouvre tout de suite au premier état, puis en combat', () => {
    expect(avancer(SUIVI_VIDE, 'vol', T, T).situation).toBe('vol');
    expect(avancer(en('vol'), 'combat', T, 0).situation).toBe('combat');
  });
  it('attend que la situation tienne', () => {
    let s = avancer(en('vol'), 'minage', T, 0);
    expect(s.situation).toBe('vol');
    s = avancer(s, 'vol', T + 300, 0);
    s = avancer(s, 'minage', T + 600, 0);
    expect(avancer(s, 'minage', T + 700, 0).situation).toBe('vol');
    expect(avancer(s, 'minage', T + 600 + DELAI_MS, 0).situation).toBe('minage');
  });
  it('garde la page de combat entre deux missiles', () => {
    let s = avancer(en('combat'), 'vol', T, 0);
    s = avancer(s, 'combat', T + 5_000, 0);
    s = avancer(s, 'vol', T + 6_000, 0);
    expect(avancer(s, 'vol', T + 6_000 + DELAI_FIN_COMBAT_MS - 1, 0).situation).toBe('combat');
    expect(avancer(s, 'vol', T + 6_000 + DELAI_FIN_COMBAT_MS, 0).situation).toBe('vol');
  });
  it('ne change pas de page sous le doigt', () => {
    const s = avancer(en('vol'), 'combat', T, T - 200);
    expect(s.situation).toBe('vol');
    expect(avancer(s, 'combat', T - 200 + DELAI_TOUCHER_MS, T - 200).situation).toBe('combat');
  });
  it('un menu ouvert puis refermé ne rouvre pas la page', () => {
    const s = avancer(en('vol'), null, T, 0);
    expect(avancer(s, 'vol', T + 5_000, 0).situation).toBe('vol');
    expect(s).toEqual(en('vol'));
  });
});

describe('pagePour', () => {
  it('suit le choix du joueur, sinon la page d\'origine', () => {
    expect(pagePour('pose', {})).toBe('vol');
    expect(pagePour('pose', { pose: 'mission' })).toBe('mission');
    expect(pagePour('saut', { saut: 'rester' })).toBeNull();
    expect(pagePour('attente', {})).toBeNull();
  });
});
