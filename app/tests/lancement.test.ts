import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { AppareilHid, EtatGremlin, EtatHidHide, Manette } from '../src/lib/api';
import { constatCommandes, constatEssai, constatGremlin, constatHidHide, constatJeu, constatSticks, memeChemin, Mouvements, sticksACacher, suitDansHidHide } from '../src/lancement/constats';
import { derouler, preparerEtape, type Constat, type Etape } from '../src/lancement/sequence';

const EXE = 'D:\\Jeux\\Joystick\\joystick_gremlin.exe', A = 'D:\\p\\a.xml', B = 'D:\\p\\b.xml';
const profil = (chemin: string) => ({ nom: 'x', chemin, modifieMs: 0, sticks: ['Stick [L]', 'Stick [R]'], modes: ['SCM'] });
const gremlin = (p: Partial<EtatGremlin> = {}): EtatGremlin => ({ exe: EXE, version: '15.0.0', lance: true, charge: A, choisi: A, profils: [profil(A), profil(B)], ...p });
const app = (cle: string, nom: string, p: Partial<AppareilHid> = {}): AppareilHid => ({ cle, nom, vjoy: false, cache: true, visible: false, ...p });
const VJOY = app('VID_1234&PID_BEAD', 'vJoy', { vjoy: true, cache: false, visible: true });
const hidhide = (p: Partial<EtatHidHide> = {}): EtatHidHide => ({ installe: true, version: '1.5.230.0', actif: true, inverse: false, applis: [EXE.toUpperCase()], erreur: null, appareils: [app('G', 'Stick [L]'), app('D', 'Stick [R]'), VJOY], ...p });

describe('séquence de lancement', () => {
  /** Une étape factice qui passe à « prêt » après `apres` relectures suivant sa préparation. */
  function etape(id: string, ordre: number, debut: Constat['statut'], p: Partial<Etape> & { apres?: number } = {}): Etape {
    let faite = false, lectures = 0;
    return {
      id, nom: id, pourquoi: '', ordre, bloquante: false,
      verifier: async () => ({ statut: faite && lectures++ >= (p.apres ?? 0) ? 'pret' : debut, resume: '' }),
      preparer: vi.fn(async () => { faite = true; }), ...p,
    };
  }
  const attendre = async () => {};

  it('suit l\'ordre, prépare ce qui est à faire et va au bout', async () => {
    const vus: string[] = [];
    const etapes = [etape('c', 30, 'attention'), etape('a', 10, 'pret'), etape('b', 20, 'a_faire')];
    const arret = await derouler(etapes, { attendre, suivre: (id, c) => { if (c) vus.push(`${id}:${c.statut}`); } });
    expect(arret).toBeNull();
    expect(vus).toEqual(['a:pret', 'b:pret', 'c:attention']);
    expect(etapes[1].preparer).not.toHaveBeenCalled();
  });
  it('s\'arrête à une étape bloquante en échec, pas à une autre', async () => {
    const jeu = etape('jeu', 100, 'a_faire');
    expect(await derouler([etape('x', 1, 'probleme'), jeu], { attendre, suivre: () => {} })).toBeNull();
    const suite = etape('jeu', 100, 'a_faire');
    const gremlin = etape('g', 30, 'probleme', { bloquante: true });
    expect((await derouler([suite, gremlin], { attendre, suivre: () => {} }))?.id).toBe('g');
    expect(suite.preparer).not.toHaveBeenCalled();
  });
  it('laisse le temps à un programme de s\'ouvrir, puis abandonne', async () => {
    expect((await preparerEtape(etape('g', 1, 'a_faire', { delaiMs: 5000, apres: 3 }), { attendre })).statut).toBe('pret');
    expect((await preparerEtape(etape('g', 1, 'a_faire', { delaiMs: 1000, apres: 99 }), { attendre })).statut).toBe('a_faire');
  });
  it('dit pourquoi une préparation a raté', async () => {
    const e = etape('h', 1, 'a_faire', { preparer: async () => { throw 'HidHide a refusé'; } });
    expect(await preparerEtape(e, { attendre })).toMatchObject({ statut: 'probleme', resume: 'HidHide a refusé' });
  });
  it('sur un clic, remet devant le lanceur déjà ouvert', async () => {
    const e = etape('jeu', 100, 'pret', { memePrete: true });
    await derouler([e], { attendre, auto: true, suivre: () => {} });
    expect(e.preparer).not.toHaveBeenCalled();
    await derouler([etape('a', 1, 'pret'), e], { attendre, suivre: () => {} });
    expect(e.preparer).toHaveBeenCalledOnce();
  });
  it('n\'écrit jamais dans les fichiers du jeu en préparant', async () => {
    // Une étape qui règle le jeu l'offre en correction, jamais dans `preparer` : sinon chaque lancement déferait
    // ce que le joueur a coupé dans le jeu (la FOIP le 26/12, puis la télémétrie).
    const source = readFileSync(new URL('../src/lancement/etapes.ts', import.meta.url), 'utf8');
    const prepare = [...source.matchAll(/preparer: (.*)/g)].map((m) => m[1]);
    expect(prepare).toEqual(['() => l.masquer(true),', '() => l.ouvrirGremlin(),', '() => api.lancementOuvrirLanceur(),']);
  });
});

describe('constats', () => {
  it('compare les chemins comme Windows', () => {
    expect(memeChemin('D:/Jeux/A.xml', 'd:\\jeux\\a.xml')).toBe(true);
    expect(memeChemin(null, null)).toBe(false);
  });
  it('choisit les sticks du profil, sinon les Thrustmaster, jamais vJoy', () => {
    const h = hidhide({ appareils: [app('G', 'stick [l]'), app('VID_044F&PID_1', 'Autre'), app('M', 'Manette'), VJOY] });
    expect(sticksACacher(h, profil(A), null)).toEqual(['G']);
    expect(sticksACacher(h, null, null)).toEqual(['VID_044F&PID_1']);
    expect(sticksACacher(h, profil(A), [])).toEqual([]);
  });
  it('HidHide : prêt seulement si tout est caché et Gremlin autorisé', () => {
    const c = (h: Partial<EtatHidHide>, g = gremlin(), cles = ['G', 'D']) => constatHidHide(hidhide(h), g, cles).statut;
    expect(c({})).toBe('pret');
    expect(c({ actif: false })).toBe('a_faire');
    expect(c({ applis: [] })).toBe('a_faire');
    // Nouvelle version dans un autre dossier : l'ancienne seule est autorisée.
    const ancien = { applis: ['D:\\Jeux\\R15\\joystick_gremlin.exe'] };
    expect(constatHidHide(hidhide(ancien), gremlin(), ['G', 'D'])).toMatchObject({ statut: 'a_faire', resume: 'Nouveau Joystick Gremlin à autoriser' });
    expect(suitDansHidHide(hidhide(ancien), gremlin(), ['G', 'D'])).toBe(true);
    // Rien ne suit tout seul si le joueur ne cachait pas ses sticks, ou n'avait autorisé aucun Gremlin.
    for (const h of [{ ...ancien, actif: false }, { ...ancien, inverse: true }, { applis: [] }, {}]) expect(suitDansHidHide(hidhide(h), gremlin(), ['G', 'D'])).toBe(false);
    expect(c({ appareils: [app('G', 'a'), app('D', 'b', { cache: false })] })).toBe('a_faire');
    expect(c({ appareils: [app('G', 'a', { visible: true }), app('D', 'b')] })).toBe('attention');
    expect(c({ inverse: true })).toBe('attention');
    expect(c({ installe: false })).toBe('absent');
    // Sans Gremlin, cacher rendrait les sticks muets : l'app ne le propose pas.
    expect(c({ actif: false }, gremlin({ exe: null }))).toBe('attention');
  });
  it('Gremlin : le bon profil, et une réouverture quand il le faut', () => {
    expect(constatGremlin(gremlin(), false).statut).toBe('pret');
    expect(constatGremlin(gremlin(), true).statut).toBe('a_faire');
    expect(constatGremlin(gremlin({ charge: B }), false)).toMatchObject({ statut: 'a_faire', resume: 'Ouvert avec « b » au lieu de « a »' });
    expect(constatGremlin(gremlin({ lance: false }), false).statut).toBe('a_faire');
    expect(constatGremlin(gremlin({ exe: null }), false).statut).toBe('probleme');
    expect(constatGremlin(gremlin({ exe: null, profils: [] }), false).statut).toBe('absent');
  });
  it('sticks, commandes et jeu', () => {
    const deux = ['Stick [L]', 'Stick [R]'];
    expect(constatSticks([], deux).statut).toBe('probleme');
    expect(constatSticks(deux, deux).statut).toBe('pret');
    expect(constatSticks([], []).statut).toBe('absent');
    // Un stick en trop dans le profil (cas de Nate, 23/12) : signalé par son nom, sans rien bloquer.
    const c = constatSticks(['stick [l] ', 'Stick [R]'], [...deux, 'Palonnier']);
    expect(c).toMatchObject({ statut: 'attention', resume: '2 sticks branchés, ton profil en utilise 3' });
    expect(c.detail).toContain('Palonnier');
    expect(c.detail).not.toContain('Stick [L]');
    // Des noms différents entre HidHide et Gremlin ne font pas une alerte.
    expect(constatSticks(['SOL-R G', 'SOL-R D'], deux).statut).toBe('pret');
    expect(constatCommandes(true, 1, 2, 0).statut).toBe('attention');
    expect(constatCommandes(true, 2, 2, 3).resume).toBe('3 points à voir dans tes commandes');
    expect(constatCommandes(true, 2, 2, 0).statut).toBe('pret');
    expect(constatJeu({ lance: true, lanceur: null, lanceurOuvert: false, lanceurVisible: false }, true).statut).toBe('attention');
    const ferme = { lance: false, lanceur: 'x', lanceurOuvert: false, lanceurVisible: false };
    expect(constatJeu(ferme, false).statut).toBe('a_faire');
    // Le lanceur reste souvent près de l'horloge, sans fenêtre : il faut le rouvrir (Nate, 24/12).
    expect(constatJeu({ ...ferme, lanceurOuvert: true }, false).statut).toBe('a_faire');
    expect(constatJeu({ ...ferme, lanceurOuvert: true, lanceurVisible: true }, false).statut).toBe('pret');
  });
  it('un vrai geste confirme le stick, pas le saut d\'activation de Gremlin', () => {
    const m = (index: number, x: number, vjoy = true): Manette => ({ index, vjoy, axes: [x, 0, 0, 0, 0, 0], boutons: 0, chapeau: 65535 });
    const essai = new Mouvements();
    for (const x of [0, 32767, 32767, 32780, 32767, 32760]) essai.lire([m(0, x), m(1, x)]);
    expect(essai.bouges.size).toBe(0);
    for (const x of [36000, 42000, 50000, 60000]) essai.lire([m(0, x), m(1, 32767), m(2, x, false)]);
    expect([...essai.bouges]).toEqual([0]);
    expect(constatEssai([m(0, 0), m(1, 0)], 2, 2).resume).toBe('Les 2 sticks répondent');
    expect(constatEssai([m(0, 0)], 2, 0).statut).toBe('attention');
    // Des vJoy visibles ne prouvent rien : il faut un geste, et Gremlin ouvert.
    expect(constatEssai([m(0, 0), m(1, 0)], 2, 0)).toMatchObject({ statut: 'attention', resume: 'Bouge tes sticks pour confirmer' });
    expect(constatEssai([m(0, 0), m(1, 0)], 2, 1).resume).toBe('1 stick sur 2 répond : bouge l\'autre');
    expect(constatEssai([m(0, 0), m(1, 0)], 2, 2, true)).toMatchObject({ statut: 'attention', resume: expect.stringContaining('fermé') });
  });
});
