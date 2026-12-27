import { describe, expect, it } from 'vitest';
import brut from '../../../donnees/patchs/5.0.0/carte.json';
import { Atlas, lireGuidage, nomEnJeu, planifierGuidage, trajetRestant, trouverDestination, trouverLieu, type PaquetCarte, type SignauxJeu } from '../src';

// Noms relevés le 23 décembre 2026 : télémétrie et global.ini d'un jeu 5.0.0 avec la traduction de Circuspes.
const TRADUCTION = { RR_MIC_L1: 'Station MIC-L1 Shallow Frontier', Stanton_Nyx_JPStation: 'Porte de Nyx', Nyx_Stanton_JPStation: 'Porte de Stanton', Stanton_JumpPoint_Magnus: 'Point de saut Stanton - Magnus' };
const traduit = new Atlas(brut as unknown as PaquetCarte);
traduit.nommer(TRADUCTION);
const atlas = new Atlas(brut as unknown as PaquetCarte);
const o = (id: string, a = traduit) => a.objets.get(id)!;
const jeu = (chemin: string[], quantum: SignauxJeu['quantum'] = null): SignauxJeu => ({ chemin, quantum });
const q = (destination: string | null, etat = 'pret') => ({ etat, destination });

describe('noms de la traduction installée', () => {
  it('connaît la clé du nom de chaque lieu qui a une fiche', () => {
    const cles = atlas.clesDesNoms();
    for (const c of Object.keys(TRADUCTION)) expect(cles).toContain(c);
  });
  it('reconnaît le lieu et la destination annoncés dans la langue du jeu', () => {
    const chemin = ['Stanton', 'Stanton', 'Station MIC-L1 Shallow Frontier'];
    expect(trouverLieu(traduit, chemin)).toBe(o('stanton-mic-l1-shallow-frontier-station'));
    expect(trouverLieu(atlas, chemin)?.genre).toBe('etoile'); // sans la traduction, le lieu est perdu
    expect(trouverDestination(traduit, 'Porte de Nyx', 'stanton')).toBe(o('stanton-nyx-gateway'));
  });
  it('donne à chercher le nom que le jeu affiche, l’anglais sans traduction', () => {
    expect(nomEnJeu(o('stanton-nyx-gateway'))).toBe('Porte de Nyx');
    expect(nomEnJeu(o('stanton-nyx-gateway', atlas))).toBe('Nyx Gateway');
  });
});

describe('guidage', () => {
  const plan = planifierGuidage(traduit, o('stanton-new-babbage'), o('nyx-levski'))!;
  it('vise d’abord la station du portail, puis l’arrivée', () => {
    expect(plan.etapes.map((e) => [e.nom, e.puis])).toEqual([['Porte de Nyx', 'Nyx'], [nomEnJeu(o('nyx-levski')), null]]);
    expect(plan.index).toBe(0);
  });
  it('dit quand le vaisseau vise l’étape, ou autre chose', () => {
    const dans = ['Stanton', 'Stanton', 'microTech', 'New Babbage'];
    expect(lireGuidage(plan, jeu(dans))).toMatchObject({ index: 0, phase: 'viser', autre: null });
    expect(lireGuidage(plan, jeu(dans, q('Porte de Nyx')))).toMatchObject({ phase: 'regle' });
    expect(lireGuidage(plan, jeu(dans, q('Nyx Gateway')))).toMatchObject({ phase: 'regle' });
    expect(lireGuidage(plan, jeu(dans, q('Point de saut Stanton - Magnus')))).toMatchObject({ phase: 'regle' });
    expect(lireGuidage(plan, jeu(dans, q('Port Tressler')))).toMatchObject({ phase: 'viser', autre: 'Port Tressler' });
    expect(lireGuidage(plan, jeu(['Stanton'], q('Porte de Nyx', 'voyage')))).toMatchObject({ phase: 'voyage' });
  });
  it('en saut vers une station, que le jeu ne nomme pas, ne demande plus de viser', () => {
    expect(lireGuidage(plan, jeu(['Stanton'], q(null, 'voyage')))).toMatchObject({ phase: 'voyage', autre: null });
    expect(lireGuidage(plan, jeu(['Stanton'], q('Port Tressler', 'voyage')))).toMatchObject({ phase: 'viser', autre: 'Port Tressler' });
  });
  it('avance quand on arrive au portail, puis dans l’autre système', () => {
    expect(lireGuidage(plan, jeu(['Stanton', 'Stanton', 'Porte de Nyx']))).toMatchObject({ index: 0, phase: 'portail' });
    expect(lireGuidage(plan, jeu(['Nyx', 'Porte de Stanton']))).toMatchObject({ index: 1, phase: 'viser' });
    expect(lireGuidage(plan, jeu(['Nyx System', 'Nyx', 'Levski']))).toMatchObject({ index: 1, phase: 'arrive' });
  });
  it('signale un système hors du trajet, et garde l’étape quand le jeu ne dit rien', () => {
    expect(lireGuidage(plan, jeu(['Pyro', 'Pyro']))).toMatchObject({ horsTrajet: true });
    expect(lireGuidage({ ...plan, index: 1 }, jeu([]))).toMatchObject({ index: 1, phase: 'viser', horsTrajet: false });
  });
  it('n’annonce pas l’arrivée à une planète dont on part', () => {
    const p = planifierGuidage(traduit, o('stanton-new-babbage'), o('stanton-microtech'))!;
    expect(lireGuidage(p, jeu(['Stanton', 'Stanton', 'microTech', 'New Babbage']))).toMatchObject({ phase: 'viser' });
  });
});

describe('ce qu’il reste du trajet', () => {
  const de = o('stanton-new-babbage'), vers = o('nyx-levski');
  it('ne repart pas de l’étoile quand le jeu ne nomme que le système', () => {
    const t = trajetRestant(traduit, de, vers, traduit.etoile('stanton'))!;
    expect(t.etapes[0]).toMatchObject({ type: 'vol', a: de });
    const apres = trajetRestant(traduit, de, vers, traduit.etoile('nyx'))!;
    expect(apres).toMatchObject({ sauts: 0, etapes: [{ type: 'vol', a: o('nyx-stanton-gateway'), b: vers }] });
  });
  it('repart du lieu exact quand il est connu', () => {
    expect(trajetRestant(traduit, de, vers, o('stanton-port-tressler'))!.etapes[0]).toMatchObject({ a: o('stanton-port-tressler') });
  });
});
