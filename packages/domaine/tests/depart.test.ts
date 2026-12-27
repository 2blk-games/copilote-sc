import { describe, expect, it } from 'vitest';
import { DEMARRAGE_MS, direSouci, soucisDepart, SuiviDepart, verifierDepart, type EtatDirect } from '../src';

const ENERGIE = { centrales: true, moteurs: true, armes: true, refroidissement: true, supportVie: true, gravite: true, capteurs: true, generateursBoucliers: true, emetteursBoucliers: true };
const etat = (energie = {}, vol = {}, vaisseau = {}, x = {}) => ({
  contexte: 'pilote', pied: null, blessures: [], vol: { atterri: true, hydrogene: 0.9, quantumCarburant: 0.8, ...vol },
  vaisseau: { classe: 'X', coque: 1, modeMaitre: 'scm', portes: { ouvertes: false, verrouillees: true }, energie: { ...ENERGIE, ...energie }, ...vaisseau }, ...x,
}) as unknown as EtatDirect;
const lire = (e: EtatDirect, r?: Parameters<typeof verifierDepart>[1]) => Object.fromEntries(verifierDepart(e, r).map((p) => [p.id, p.bon]));

describe('liste de départ', () => {
  it('coche ce que le jeu confirme et nomme ce qui cloche', () => {
    expect(soucisDepart(verifierDepart(etat()))).toEqual([]);
    const s = soucisDepart(verifierDepart(etat({}, { hydrogene: 0.3 }, { portes: { ouvertes: true, verrouillees: false } })));
    expect(s.map((p) => direSouci(p))).toEqual(['portes ouvertes', 'hydrogène à 30\u00a0%']);
  });
  it('sans la donnée, le point reste inconnu et dit pourquoi', () => {
    const p = verifierDepart(etat({ moteurs: false }, { hydrogene: null }));
    expect(p.find((x) => x.id === 'hydrogene')).toMatchObject({ bon: null, attente: 'se lit moteurs allumés' });
    expect(lire(etat({}, { quantumCarburant: null })).quantique).toBeNull();
    expect(lire(etat()).pilote).toBeNull();
  });
  it('des boucliers baissés en mode navigation ne sont pas un oubli', () => {
    expect(lire(etat({ emetteursBoucliers: false })).boucliers).toBe(false);
    expect(lire(etat({ emetteursBoucliers: false }, {}, { modeMaitre: 'nav' })).boucliers).toBeNull();
  });
  it('suit les réglages du joueur', () => {
    expect(lire(etat({}, { hydrogene: 0.3 }), { coupes: ['portes'], carburantMin: 0.2 })).toMatchObject({ hydrogene: true });
    expect(lire(etat(), { coupes: ['portes'], carburantMin: 0.5 })).not.toHaveProperty('portes');
  });
  it('regarde aussi le pilote', () => {
    const p = verifierDepart(etat({}, {}, {}, { pied: { soif: 0.2, faim: 0.8 } })).find((x) => x.id === 'pilote')!;
    expect([p.bon, direSouci(p)]).toEqual([false, 'soif']);
  });
});

describe('préparation du départ', () => {
  const eteint = etat({ moteurs: false }), allume = etat(), enVol = etat({}, { atterri: false });
  it('commence en s\'installant, se confirme moteurs allumés depuis un moment, finit au décollage', () => {
    const s = new SuiviDepart();
    expect(s.relever(eteint, 0)).toEqual({ prepare: true, demarre: false });
    expect(s.relever(allume, 1000)).toEqual({ prepare: true, demarre: false });
    expect(s.relever(allume, 1000 + DEMARRAGE_MS)).toEqual({ prepare: true, demarre: true });
    expect(s.relever(enVol, 20_000)).toEqual({ prepare: false, demarre: false });
  });
  it('se poser moteurs allumés n\'est pas préparer un départ, les rallumer si', () => {
    const s = new SuiviDepart();
    s.relever(enVol, 0);
    expect(s.relever(allume, 60_000).prepare).toBe(false);
    expect(s.relever(eteint, 70_000).prepare).toBe(false);
    expect(s.relever(allume, 80_000).prepare).toBe(true);
  });
});
