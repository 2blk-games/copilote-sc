import { describe, expect, it } from 'vitest';
import { dureeCourte, ecranAuto, ETAT_VIDE, oxygeneTombe, pagePour, phraseEtat, raisonEcranAuto, raisonSituation, reserveAir, resteCourt, resteJauge, situation, type Autonomie, type EtatDirect, type VehiculeSol } from '../src';

const a = (x: Partial<Autonomie> = {}): Autonomie => ({ oxygeneS: null, faimMin: null, soifMin: null, combinaison: null, ...x });
const pied = { sante: 1, oxygene: 1, faim: 0.8, soif: 0.8, temperatureC: 37, poulsBpm: 70, intoxication: 0, graviteG: 1, exterieurC: 10, radiation: 0, respirable: false } as EtatDirect['pied'];
const ROC: VehiculeSol = { nom: 'Greycat ROC', classe: 'GRIN_ROC', role: null, minage: true, conduite: true, siege: 'GRIN_ROC_Seat_Driver' };
const URSA: VehiculeSol = { ...ROC, nom: 'RSI Ursa', classe: null, minage: false };
const e = (x: Partial<EtatDirect>): EtatDirect => ({ ...ETAT_VIDE, contexte: 'pilote', pied, ...x });

describe('le temps qu\'il reste', () => {
  it('s\'écrit court et toujours « environ »', () => {
    expect([3, 40, 90, 720, 3600, 6000].map(dureeCourte)).toEqual(['quelques secondes', '40 s', '1 min 30', '12 min', '1 h', '1 h 40']);
    expect(resteJauge(a({ oxygeneS: 40 }), 'oxygene')).toBe('environ 40 s');
    expect(resteJauge(a({ soifMin: 0 }), 'soif')).toBe('moins d\'une minute');
    expect(resteCourt('environ 1 h 40')).toBe('≈ 1 h 40');
    expect(resteJauge(a(), 'faim')).toBeNull();
    expect(resteJauge(null, 'oxygene')).toBeNull();
  });
  it('la réserve de la combinaison dit d\'où vient son chiffre', () => {
    expect(reserveAir(a())).toBeNull();
    expect(reserveAir(a({ combinaison: { depuisMin: 7, resteMin: null } }))).toMatchObject({ nom: 'Casque depuis', valeur: '7 min', bas: false });
    expect(reserveAir(a({ combinaison: { depuisMin: 7, resteMin: 5 } }))).toMatchObject({ nom: 'Réserve d\'air', valeur: 'environ 5 min', bas: false });
    expect(reserveAir(a({ combinaison: { depuisMin: 7, resteMin: 1 } }))?.bas).toBe(true);
  });
  it('un essoufflement n\'est pas une alerte, une vraie baisse si', () => {
    expect(oxygeneTombe({ pied: { ...pied!, oxygene: 0.95 }, autonomie: a({ oxygeneS: 60 }) })).toBe(false);
    const x = e({ contexte: 'pied', pied: { ...pied!, oxygene: 0.62 }, autonomie: a({ oxygeneS: 40 }) });
    expect(phraseEtat(x)).toMatchObject({ ton: 'danger', texte: 'oxygène en baisse, environ 40 s' });
    expect(phraseEtat({ ...x, autonomie: null }).texte).toBe('vitaux stables');
  });
});

describe('au volant d\'un véhicule que le jeu ne transmet pas', () => {
  it('le ROC reste sur Minage, même hors du mode minage', () => {
    const x = e({ vehiculeSol: ROC, operateur: 'vol' });
    expect(situation(x, 0)).toBe('minage');
    expect(raisonSituation('minage', x)).toBe('au volant, Greycat ROC');
    expect(ecranAuto(x, 0)).toBe('minage');
    expect(raisonEcranAuto(x, 0)).toBe('au volant, Greycat ROC');
  });
  it('un autre véhicule ouvre Vol, et sa page se règle', () => {
    const x = e({ vehiculeSol: URSA });
    expect(situation(x, 0)).toBe('sol');
    expect(pagePour('sol', {})).toBe('vol');
    expect(pagePour('sol', { sol: 'pied' })).toBe('pied');
    expect(ecranAuto(x, 0)).toBe('vol');
    expect(phraseEtat(x).texte).toBe('à bord, RSI Ursa');
    expect(situation(e({ vehiculeSol: URSA, operateur: 'combat' }), 0)).toBe('combat');
  });
  it('descendre ramène à pied', () => expect(situation(e({ contexte: 'pied' }), 0)).toBe('pied'));
});
