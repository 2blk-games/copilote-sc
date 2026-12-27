import { describe, expect, it } from 'vitest';
import type { EtatDirect } from '@copilote/domaine';
import bord from '../../../donnees/patchs/5.0.0/ordinateur-de-bord.json';
import { ANNONCES, lireReglages, phraseDepart, REGLAGES_VOIX, doublonsVaisseau, seDit, TOUTES_ANNONCES, Veilleur, type Niveau } from '../src/index';

type Partie = Record<string, unknown>;
const etat = (p: Partie = {}) => ({ contexte: 'pilote', menuOuvert: false, contrats: [], ...p }) as unknown as EtatDirect;
const vaisseau = (p: Partie = {}) => ({ classe: 'X', coque: 1, boucliers: { niveau: 1, faces: [1] }, energie: { generateursBoucliers: true, emetteursBoucliers: true }, modeMaitre: 'scm', ...p });
const vol = (p: Partie = {}) => ({ atterri: false, train: 'rentre', decouple: false, hydrogene: 1, quantumCarburant: 1, croisiere: false, ...p });
const regle = (niveau: Niveau = 'bavard', p: Partie = {}) => ({ ...REGLAGES_VOIX, niveau, ...p });
const T = 1_000_000;

describe('annonces', () => {
  it('identifiants uniques et niveaux qui s\'emboîtent', () => {
    expect(new Set(TOUTES_ANNONCES.map((a) => a.id)).size).toBe(TOUTES_ANNONCES.length);
    const n = (x: Niveau) => TOUTES_ANNONCES.filter((a) => seDit(a, { niveau: x, choix: {}, laisserParlerVaisseau: true })).length;
    expect(n('discret')).toBeLessThan(n('normal'));
    expect(n('normal')).toBeLessThan(n('bavard'));
    expect(n('bavard')).toBe(TOUTES_ANNONCES.length);
  });

  it('un choix à la main passe avant le niveau', () => {
    const train = ANNONCES.find((a) => a.id === 'train')!;
    expect(seDit(train, { niveau: 'discret', choix: { train: true }, laisserParlerVaisseau: true })).toBe(true);
    expect(seDit(train, { niveau: 'bavard', choix: { train: false }, laisserParlerVaisseau: true })).toBe(false);
  });

  it('laisse au vaisseau ce qu\'il dit déjà, selon son réglage dans le jeu', () => {
    const connues = TOUTES_ANNONCES.map((a) => a.id);
    for (const id of [...bord.annonces.map((a) => a.copilote), ...Object.keys(bord.gardees).filter((x) => x !== 'poste')]) expect(connues).toContain(id);
    const tus = (verbosite: number | null, volume: number | null = 1) => [...doublonsVaisseau(bord, { verbosite, volume })];
    // Sans réglage lu, celui d'origine du jeu.
    expect([...doublonsVaisseau(bord, null)]).toEqual(tus(null));
    expect(tus(null)).toEqual(['boucliers', 'train', 'hydrogene', 'quantum_bas', 'pose']);
    expect(tus(2)).not.toContain('pose');
    expect(tus(1)).toEqual(['boucliers']);
    expect(tus(0)).toEqual([]);
    expect(tus(4, 0)).toEqual([]);

    const dit = (r: ReturnType<typeof regle>, d = doublonsVaisseau(bord, null)) => {
      const v = new Veilleur();
      v.relever(etat({ vaisseau: vaisseau(), vol: vol() }), T, r, [], d);
      return v.relever(etat({ vaisseau: vaisseau({ coque: 0.1 }), vol: vol({ train: 'sorti', hydrogene: 0.1 }) }), T + 100, r, [], d).map((x) => x.id);
    };
    expect(dit(regle())).toEqual(['coque']);
    expect(dit(regle('bavard', { choix: { train: true } }))).toEqual(['coque', 'train']);
    expect(dit(regle('bavard', { laisserParlerVaisseau: false }))).toEqual(['coque', 'hydrogene', 'train']);
    expect(dit(regle(), doublonsVaisseau(bord, { verbosite: 0, volume: 1 }))).toEqual(['coque', 'hydrogene', 'train']);
  });

  it('dit un changement une fois, et rien au premier état reçu', () => {
    const v = new Veilleur();
    expect(v.relever(etat({ vaisseau: vaisseau(), vol: vol() }), T, regle())).toEqual([]);
    expect(v.relever(etat({ vaisseau: vaisseau(), vol: vol({ train: 'sorti' }) }), T + 100, regle()).map((d) => d.phrase.court)).toEqual(['Train sorti.']);
    expect(v.relever(etat({ vaisseau: vaisseau(), vol: vol({ train: 'sorti' }) }), T + 200, regle())).toEqual([]);
  });

  it('dit le mode du poste, sans répéter « Combat » ni « Navigation »', () => {
    const e = (operateur: string | null, modeMaitre = 'scm', p: Partie = {}) => etat({ operateur, vaisseau: vaisseau({ modeMaitre }), vol: vol(), ...p });
    const dit = (a: EtatDirect, b: EtatDirect, r = regle()) => { const v = new Veilleur(); v.relever(a, T, r); return v.relever(b, T + 100, r).map((d) => d.phrase.court); };
    expect(dit(e('vol'), e('minage'))).toEqual(['Minage.']);
    expect(dit(e('minage'), e('vol'))).toEqual(['Vol.']);
    expect(dit(e('minage'), e('recuperation'))).toEqual(['Récupération.']);
    // L'annonce du mode du vaisseau parle déjà.
    expect(dit(e('minage'), e('vol', 'nav'))).toEqual(['Navigation.']);
    expect(dit(e('vol'), e('combat'))).toEqual([]);
    expect(dit(e('combat'), e('vol'))).toEqual([]);
    expect(dit(e('vol'), e('quantum', 'nav'))).toEqual(['Navigation.']);
    // S'asseoir n'est pas changer de mode, et le jeu peut ne rien dire.
    expect(dit(e(null), e('minage'))).toEqual([]);
    expect(dit(e('vol', 'scm', { contexte: 'equipage' }), e('minage'))).toEqual([]);
    expect(dit(e('vol'), e('minage'), regle('bavard', { choix: { poste: false } }))).toEqual([]);
    expect(dit(e('vol'), e('minage'), regle('discret', { choix: { poste: true } }))).toEqual(['Minage.']);
  });

  it('se tait quand le jeu ne donne pas l\'hydrogène, moteurs coupés', () => {
    const dit = (hydrogene: number | null) => new Veilleur().relever(etat({ vaisseau: vaisseau(), vol: vol({ hydrogene }) }), T, regle()).map((d) => d.id);
    expect(dit(null)).not.toContain('hydrogene');
    expect(dit(0)).toContain('hydrogene');
  });

  it('distingue des boucliers tombés de boucliers éteints', () => {
    const dit = (allumes: boolean) => new Veilleur().relever(etat({ vol: vol(), vaisseau: vaisseau({ boucliers: { niveau: 0, faces: [0] }, energie: { generateursBoucliers: allumes, emetteursBoucliers: allumes } }) }), T, regle()).map((d) => d.id);
    expect(dit(true)).toContain('boucliers');
    expect(dit(false)).not.toContain('boucliers');
    expect(dit(false)).toContain('boucliers_coupes');
  });

  it('le temps qu\'il reste se dit quand il est estimé, et une seule fois', () => {
    const auto = (p: Partie) => ({ oxygeneS: null, faimMin: null, soifMin: null, combinaison: null, ...p });
    const v = new Veilleur(), r = regle('discret');
    const dit = (oxygene: number, oxygeneS: number | null, t: number) => v.relever(etat({ contexte: 'pied', pied: { oxygene }, autonomie: auto({ oxygeneS }) }), t, r).map((d) => d.phrase.court);
    expect(dit(1, null, T)).toEqual([]);
    expect(dit(0.85, 40, T + 1000)).toEqual(["Plus d'air, quarante secondes."]);
    expect(dit(0.6, 30, T + 2000)).toEqual([]);
    const soif = ANNONCES.find((a) => a.id === 'soif')!;
    expect(soif.quand!(etat({ pied: { soif: 0.1 }, autonomie: auto({ soifMin: 12 }) }), T)?.complet).toBe('Tu as soif, pense à boire d\'ici douze minutes.');
    expect(soif.quand!(etat({ pied: { soif: 0.1 }, autonomie: null }), T)?.complet).toBe('Tu as soif, pense à boire.');
  });

  it('ne répète pas un danger qui hésite autour de son seuil', () => {
    const v = new Veilleur(), coque = (c: number, t: number) => v.relever(etat({ vaisseau: vaisseau({ coque: c }) }), t, regle('discret')).length;
    expect([coque(0.2, T), coque(0.3, T + 1000), coque(0.2, T + 2000), coque(0.3, T + 3000), coque(0.2, T + 30_000)]).toEqual([1, 0, 0, 0, 1]);
  });

  it('au combat, seuls les dangers se disent', () => {
    const v = new Veilleur(), combat = { alarmes: { misl: 'majeur' } };
    v.relever(etat({ vaisseau: vaisseau(), vol: vol(), ...combat }), T, regle());
    expect(v.relever(etat({ vaisseau: vaisseau(), vol: vol({ train: 'sorti' }), ...combat }), T + 100, regle())).toEqual([]);
    const w = new Veilleur();
    w.relever(etat({ vaisseau: vaisseau(), vol: vol(), ...combat }), T, regle('bavard', { calmeEnCombat: false }));
    expect(w.relever(etat({ vaisseau: vaisseau(), vol: vol({ train: 'sorti' }), ...combat }), T + 100, regle('bavard', { calmeEnCombat: false }))).toHaveLength(1);
  });

  it('respecte l\'écart demandé, sauf pour un danger', () => {
    const v = new Veilleur(), r = regle('bavard', { ecart: 30 });
    v.relever(etat({ vaisseau: vaisseau(), vol: vol() }), T, r);
    expect(v.relever(etat({ vaisseau: vaisseau(), vol: vol({ train: 'sorti' }) }), T + 1000, r)).toHaveLength(1);
    expect(v.relever(etat({ vaisseau: vaisseau(), vol: vol({ train: 'rentre' }) }), T + 2000, r)).toHaveLength(0);
    expect(v.relever(etat({ vaisseau: vaisseau({ coque: 0.1 }), vol: vol() }), T + 3000, r).map((d) => d.id)).toEqual(['coque']);
  });

  it('se tait sur ce que le joueur vient de demander', () => {
    const v = new Veilleur();
    v.relever(etat({ vaisseau: vaisseau(), vol: vol() }), T, regle());
    v.taire('train', T + 8000);
    expect(v.relever(etat({ vaisseau: vaisseau(), vol: vol({ train: 'sorti' }) }), T + 100, regle())).toEqual([]);
  });

  it('annonce une blessure nouvelle ou aggravée, pas un soin', () => {
    const b = (gravite: number) => etat({ blessures: [{ partie: 'bras_gauche', gravite, vueLe: T }] });
    const v = new Veilleur();
    v.relever(etat({ blessures: [] }), T, regle('normal'));
    expect(v.relever(b(2), T + 1, regle('normal')).map((d) => d.phrase.complet)).toEqual(['Blessure modérée, bras gauche. Il te faut un lit de classe deux.']);
    expect(v.relever(b(2), T + 2, regle('normal'))).toEqual([]);
    expect(v.relever(b(1), T + 3, regle('normal'))).toEqual([]);
    expect(v.relever(b(3), T + 60_003, regle('normal'))).toHaveLength(1);
  });

  it('se tait au menu et repart de zéro ensuite', () => {
    const v = new Veilleur();
    v.relever(etat({ vaisseau: vaisseau(), vol: vol() }), T, regle());
    expect(v.relever(etat({ menuOuvert: true, vaisseau: vaisseau({ coque: 0.1 }) }), T + 1, regle())).toEqual([]);
    expect(v.relever(etat({ vaisseau: vaisseau(), vol: vol({ train: 'sorti' }) }), T + 2, regle())).toEqual([]);
  });

  it('annonce le départ, l\'arrivée et un saut interrompu', () => {
    const q = (p: Partie) => etat({ vaisseau: vaisseau(), vol: vol(), quantum: { destination: 'Lorville', ...p } });
    const suite = (reste: number) => { const v = new Veilleur(); v.relever(q({ etat: 'pret' }), T, regle('normal'));
      return [...v.relever(q({ etat: 'voyage', etaS: 120 }), T + 1, regle('normal')), ...v.relever(q({ etat: 'voyage', etaS: reste }), T + 2, regle('normal')), ...v.relever(q({ etat: 'repos' }), T + 3, regle('normal'))].map((d) => d.phrase.complet); };
    expect(suite(1)).toEqual(['C\'est parti pour Lorville, arrivée dans deux minutes.', 'Arrivée : Lorville.']);
    expect(suite(60)[1]).toMatch(/interrompu/);
  });

  it('annonce ce que l\'app calcule elle-même', () => {
    const v = new Veilleur();
    expect(v.relever(etat(), T, regle('discret'), [{ id: 'tenue', vrai: true }]).map((d) => d.id)).toEqual(['tenue']);
    expect(v.relever(etat(), T + 1, regle('discret'), [{ id: 'tenue', vrai: true }])).toEqual([]);
  });

  const sol = (hauteurM: number, descenteMs = 3, v: Partie = {}, x: Partie = {}) =>
    etat({ vaisseau: vaisseau(), vol: vol({ train: 'sorti', vitesseMs: 10, ...v }), approche: { hauteurM, descenteMs, reposConnu: true }, ...x });
  it('compte les hauteurs en se posant, sans attendre la pause entre deux annonces', () => {
    const v = new Veilleur(), r = regle('normal', { ecart: 30 });
    const dit = [120, 95, 48, 19, 9].flatMap((h, i) => v.relever(sol(h), T + i * 1000, r));
    expect(dit.map((d) => d.phrase.court)).toEqual(['Cent.', 'Cinquante.', 'Vingt.', 'Dix.']);
    expect(dit.every((d) => d.direct && !d.danger)).toBe(true);
    expect(new Veilleur().relever(sol(120), T, regle('discret'))).toEqual([]);
  });
  it('un danger fait taire la hauteur du même instant', () => {
    const v = new Veilleur();
    v.relever(sol(60, 3), T, regle('normal'));
    expect(v.relever(sol(48, 14), T + 250, regle('normal')).map((d) => d.id)).toEqual(['trop_vite']);
  });
  it('rappelle le train avant le ventre, même en discret', () => {
    expect(new Veilleur().relever(sol(30, 3, { train: 'rentre' }), T, regle('discret')).map((d) => d.id)).toEqual(['train_oublie']);
  });
  it('dit la douceur d\'un nouveau posé, une fois', () => {
    const v = new Veilleur(), pose = { le: T, nom: 'X', classe: 'X', descenteMs: 1.2, deriveMs: 0, rebonds: 0, coquePerdue: 0, reposM: 4 };
    v.relever(sol(2), T, regle('normal'));
    const e = etat({ vaisseau: vaisseau(), vol: vol({ train: 'sorti', atterri: true }), dernierPose: pose });
    expect(v.relever(e, T + 2000, regle('normal')).find((d) => d.id === 'douceur')?.phrase).toEqual({ court: 'En douceur.', complet: 'En douceur. Un virgule deux mètre par seconde.' });
    expect(v.relever(e, T + 3000, regle('normal'))).toEqual([]);
  });
  it('dit ce qui manque avant de partir, sans tout réciter', () => {
    const s = (souci: string, part?: number) => ({ id: 'portes' as const, nom: '', bon: false, souci, part });
    expect(phraseDepart([s('portes ouvertes'), s('hydrogène', 0.3)])).toEqual({ court: 'Portes ouvertes et hydrogène à trente pour cent.', complet: 'Avant de partir : portes ouvertes et hydrogène à trente pour cent.' });
    expect(phraseDepart([s('a'), s('b'), s('c'), s('d'), s('e')]).court).toBe('A, b, c et deux autres points.');
  });
  it('relit les hauteurs choisies, sans garder une valeur inconnue', () => {
    expect(lireReglages({ paliers: [10, 7, 50] }).paliers).toEqual([50, 10]);
    expect(lireReglages({ paliers: [] }).paliers).toEqual([]);
    expect(lireReglages({}).paliers).toEqual([100, 50, 20, 10]);
  });
});
