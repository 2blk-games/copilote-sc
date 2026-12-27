import { describe, expect, it } from 'vitest';
import { BoiteNoire, dire, DUREE_MS } from '../src/lib/boite-noire';
import { adresseSignalement, nomWindows, PARTIES, rediger, type Matiere } from '../src/lib/rapport';

describe('boîte noire', () => {
  it('ne garde que les quinze dernières minutes et regroupe ce qui se répète', () => {
    const b = new BoiteNoire();
    b.noter('ecran', 'Trading › routes', 1000);
    for (let i = 0; i < 3; i++) b.noter('erreur', 'UEX  ne répond\npas', DUREE_MS + i);
    expect(b.extraire(DUREE_MS + 2000)).toEqual([{ t: DUREE_MS + 2, sorte: 'erreur', texte: 'UEX ne répond pas', fois: 3 }]);
  });
  it('a une taille fixe', () => {
    const b = new BoiteNoire();
    for (let i = 0; i < 1000; i++) b.noter('avis', `n° ${i}`, 1000 + i);
    const l = b.extraire(3000);
    expect(l.length).toBe(250);
    expect(l.at(-1)!.texte).toBe('n° 999');
  });
  it('rend une copie : un moment gardé ne bouge plus', () => {
    const b = new BoiteNoire();
    b.noter('erreur', 'a', 10);
    const garde = b.extraire(20);
    b.noter('erreur', 'a', 15);
    expect(garde[0].fois).toBeUndefined();
  });
  it('n\'écrit jamais le contenu d\'un objet : il peut porter un relevé du jeu', () => {
    expect(dire({ solde: 1234567 })).toBe('[objet]');
    expect(dire([1, 2])).toBe('[objet]');
    expect(dire(new Error('coupé'))).toMatch(/^Error : coupé/);
    expect(dire(null)).toBe('null');
  });
});

const matiere: Matiere = {
  recit: '  La carte reste noire.  ', moment: { id: 'maintenant', le: Date.UTC(2026, 11, 27, 20, 14, 3), ecran: 'Carte', faits: [{ t: Date.UTC(2026, 11, 27, 20, 13), sorte: 'erreur', texte: 'WebGL perdu', fois: 4 }] },
  prepareLe: Date.UTC(2026, 11, 27, 20, 20), version: '0.13.0', systeme: 'Windows 11', fenetre: '1600 × 900', liens: [['Télémétrie', 'connectée']],
  contexte: { jeu: '5.0.205.51942', dossierJeu: true, journal: true, starbreaker: false, vueWeb: '143.0', messages: [{ le: 0, texte: 'modèle non écrit' }], panne: { le: 0, version: '0.12.0', texte: 'index hors limites' } },
  materiel: null, reglages: [['HUD sur le jeu', 'oui']],
};

describe('rapport', () => {
  it('dit le récit, l\'écran, les versions et les erreurs', () => {
    const t = rediger(matiere, PARTIES.map((p) => p.id));
    for (const x of ['La carte reste noire.', 'Écran : Carte', 'Star Citizen 5.0.205.51942', 'WebGL perdu (4 fois)', 'modèle non écrit', 'version 0.12.0 : index hors limites', 'HUD sur le jeu : oui', 'StarBreaker prêt : non']) expect(t).toContain(x);
    expect(t).not.toMatch(/undefined|null|NaN/);
  });
  it('retire ce que le joueur décoche', () => {
    const t = rediger(matiere, []);
    for (const x of ['WebGL perdu', 'modèle non écrit', 'HUD sur le jeu', 'Windows 11']) expect(t).not.toContain(x);
    expect(t).toContain('La carte reste noire.');
  });
  it('sort même quand le moteur ne répond pas', () => {
    expect(rediger({ ...matiere, contexte: null, reglages: [] }, PARTIES.map((p) => p.id))).toContain('Star Citizen pas trouvé');
  });
  it('reconnaît Windows 11', () => {
    expect(nomWindows('Windows', '15.0.0')).toBe('Windows 11');
    expect(nomWindows('Windows', '10.0.0')).toBe('Windows 10');
    expect(nomWindows('Windows', '')).toBe('Windows');
  });
  it('n\'écrit d\'avance sur GitHub que le récit et la version', () => {
    const u = new URL(adresseSignalement('0.13.0', 'Carte noire\ndepuis hier'));
    expect(u.origin + u.pathname).toBe('https://github.com/2blk-games/copilote-sc/issues/new');
    expect(u.searchParams.get('title')).toBe('Carte noire');
    expect(u.searchParams.get('body')).not.toContain('WebGL');
  });
});
