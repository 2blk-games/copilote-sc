import { describe, expect, it } from 'vitest';
import { descendTropVite, ETAT_VIDE, noterPose, PALIERS, sePose, SuiviPaliers, trainOublie, type EtatDirect, type Vol } from '../src';

const VOL: Vol = {
  vitesseMs: 12, altitudeM: 400, altitudeRadarM: 80, vitesseVerticaleMs: -3, cap: 90, g: 1, gMax: 9, hydrogene: 0.8, quantumCarburant: 0.7,
  boostReserves: 1, boostEngage: false, boostCritique: false, atterri: false, train: 'sorti', decouple: false, croisiere: false,
};
const a = (hauteurM: number, descenteMs = 3, vol: Partial<Vol> = {}, x: Partial<EtatDirect> = {}): EtatDirect =>
  ({ ...ETAT_VIDE, contexte: 'pilote', operateur: 'vol', vol: { ...VOL, ...vol }, approche: { hauteurM, descenteMs, reposConnu: true }, ...x });
const dits = (hauteurs: number[], paliers: number[] = PALIERS) => { const s = new SuiviPaliers(); return hauteurs.map((h) => s.relever(a(h), paliers)).filter((p) => p !== null); };

describe('hauteurs annoncées', () => {
  it('chaque palier une fois, en descendant', () => {
    expect(dits([140, 101, 99, 60, 48, 47, 21, 19, 11, 9, 4])).toEqual([100, 50, 20, 10]);
  });
  it('deux paliers d\'un coup : seulement le plus bas, encore vrai', () => {
    expect(dits([120, 45])).toEqual([50]);
  });
  it('ne radote pas quand le vaisseau hésite autour d\'un palier, mais reprend après une remise de gaz', () => {
    expect(dits([60, 49, 51, 49, 52, 48])).toEqual([50]);
    expect(dits([60, 49, 90, 49])).toEqual([50, 50]);
  });
  it('rien au premier relevé, ni train rentré, ni en minage, ni sans palier choisi', () => {
    expect(dits([45])).toEqual([]);
    expect(dits([60, 45], [])).toEqual([]);
    const s = new SuiviPaliers();
    expect([60, 45].map((h) => s.relever(a(h, 3, { train: 'rentre' }), PALIERS))).toEqual([null, null]);
    expect([60, 45].map((h) => s.relever(a(h, 3, {}, { operateur: 'minage' }), PALIERS))).toEqual([null, null]);
  });
});

describe('alertes près du sol', () => {
  it('trop vite : moins de quatre secondes avant le sol, train sorti', () => {
    expect(descendTropVite(a(30, 8))).toBe(true);
    expect(descendTropVite(a(60, 8))).toBe(false);
    expect(descendTropVite(a(5, 2))).toBe(false);
    expect(descendTropVite(a(30, 8, { train: 'rentre' }))).toBe(false);
  });
  it('train oublié : bas, lent et en descente seulement', () => {
    expect(trainOublie(a(30, 3, { train: 'rentre' }))).toBe(true);
    expect(trainOublie(a(30, 3))).toBe(false);
    expect(trainOublie(a(30, 3, { train: 'rentre', vitesseMs: 180 }))).toBe(false);
    expect(trainOublie(a(30, -2, { train: 'rentre' }))).toBe(false);
    expect(trainOublie(a(30, 3, { train: 'rentre' }, { operateur: 'combat' }))).toBe(false);
  });
  it('un vaisseau dont le jeu ne donne pas le train compte dès qu\'il descend lentement', () => {
    expect(sePose(a(30, 3, { train: null }))).toBe(true);
    expect(sePose(a(120, 3, { train: null }))).toBe(false);
  });
});

describe('douceur du posé', () => {
  const p = (descenteMs: number, x = {}) => noterPose({ descenteMs, deriveMs: 0, rebonds: 0, coquePerdue: 0, ...x });
  it('la vitesse au contact d\'abord', () => {
    expect([0.4, 1.2, 2.5, 5, 9].map((v) => p(v))).toEqual(['plume', 'douceur', 'correct', 'ferme', 'dur']);
  });
  it('un rebond ou une glissade coûtent un cran, de la coque perdue mène au pire', () => {
    expect(p(0.4, { rebonds: 3 })).toBe('douceur');
    expect(p(0.4, { rebonds: 1, deriveMs: 5 })).toBe('correct');
    expect(p(9, { rebonds: 1 })).toBe('dur');
    expect(p(0.4, { coquePerdue: 0.02 })).toBe('dur');
  });
});
