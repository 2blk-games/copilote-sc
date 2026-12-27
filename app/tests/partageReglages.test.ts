import { describe, expect, it } from 'vitest';
import { DEFAUT_BOUTONS } from '../src/lib/boutons';
import { appliquer, CHAMPS, comparer, enMots, exporter, lireFichier, nettoyerTextes, toucheSure, type Photo } from '../src/lib/partage-reglages';
import { RACCOURCIS_JEU } from '../src/lib/raccourcis';

const photo = (): Photo => ({
  reglages: { ongletAuto: true, masques: {}, hud: { actif: false, ancre: 'haut-droite', marge: 32, forme: 'complet', confirmeLe: 5 }, raccourcis: {}, boutons: structuredClone(DEFAUT_BOUTONS), outils: { sticks: true, webcam: false, voix: true }, horsMenu: [], auto: { maj: true, controle: true, raccourcis: true, outils: true }, versionsTest: true, couleur: 'glacier', depart: { coupes: [], carburantMin: 0.5, decocher: true } },
  voix: { active: true, niveau: 'normal', choix: {}, phrases: 'courtes', moteur: 'windows', voixWindows: 'SECRET-voix', timbre: 0, vitesse: 1, volume: 0.8, ecart: 10, calmeEnCombat: true, paliers: [], sortie: 'SECRET-sortie', commandes: { actives: false, touche: '', certitude: 'normale', reponse: 'courte', bip: true, choix: {}, phrases: { x: ['ouvre pour SECRET-nom'] }, micro: 'SECRET-micro' } } as unknown as Photo['voix'],
  lancement: { auto: false, lanceur: true, ignores: ['SECRET-chemin'], sautees: [] },
  config: { modelesSurDemande: false, sansBoiteNoire: false, sansAutonomie: false, masquerCaptures: false, dossierJeu: 'SECRET-dossier' },
  favoris: ['v_toggle_landing'],
  trading: { cap: 288, maxbox: 32, budget: 0, zone: 1, auto: true, gate: false, hidelow: false, riskcap: 100000, jeton: 'SECRET-jeton' } as unknown as Photo['trading'],
  minage: { vaisseau: '', equipements: {}, lectureAuto: false }, sol: 'roc',
  ia: { modele: 'econome', plafondUsd: 5, web: true, cle: 'SECRET-cle' } as unknown as Photo['ia'],
  flotte: [{ cle: 'a', id: 'RSI_Hermes', surnom: 'SECRET-surnom', note: '', choix: {}, ajouteLe: 1 }] as unknown as Photo['flotte'],
  plans: { rangs: {}, manuels: {}, chasse: [], coches: {} },
  bugs: { actif: true, prevenir: true, enLigne: true, masques: ['route-etoile'] },
});
const relire = (f: unknown) => lireFichier(JSON.stringify(f));
const fichier = (choix: Record<string, unknown>) => `{"copilote":"reglages","format":1,"choix":${JSON.stringify(choix)}}`;

describe('exporter', () => {
  it('ne laisse sortir que ce qui est décrit : ni clé, ni dossier, ni micro', () => {
    const t = JSON.stringify(exporter(photo(), 'moi', '0.13.0', '2026-12-27'));
    expect(t.match(/SECRET-\w+/g)!.sort()).toEqual(['SECRET-nom', 'SECRET-surnom']); // les textes du joueur, nettoyés ensuite
    expect(t).not.toContain('versionsTest');
  });
  it('pour quelqu\'un d\'autre, rien de personnel', () => {
    const f = exporter(photo(), 'autre', '0.13.0', '2026-12-27');
    expect(JSON.stringify(f)).not.toContain('SECRET');
    expect(Object.keys(f.choix).some((c) => /^(reglages\.(outils|boutons)|lancement|ia|flotte|plans)/.test(c))).toBe(false);
  });
  it('nettoie les textes écrits par le joueur', async () => {
    const f = await nettoyerTextes(exporter(photo(), 'moi', '', ''), async (t) => t.replace(/SECRET-\w+/g, '<pseudo>'));
    expect(JSON.stringify(f)).not.toContain('SECRET');
  });
  it('un fichier exporté se relit en entier et ne change rien chez soi', () => {
    const f = relire(exporter(photo(), 'moi', '0.13.0', '2026-12-27'));
    expect(f.ecartes).toBe(0);
    expect(comparer(photo(), f.fichier)).toEqual([]);
    expect(Object.keys(f.fichier.choix).length).toBeGreaterThan(CHAMPS.length - 5);
  });
});

describe('importer', () => {
  it('refuse ce qui n\'est pas un fichier de réglages, avec une phrase claire', () => {
    expect(() => lireFichier('bonjour')).toThrow('ne se lit pas');
    expect(() => lireFichier('{"a":1}')).toThrow('pas un fichier de réglages');
    expect(() => lireFichier('{"copilote":"reglages","format":2,"choix":{}}')).toThrow('plus récente');
  });
  it('laisse de côté l\'inconnu et le faux, et les compte', () => {
    const r = lireFichier(fichier({ 'reglages.hud.actif': 'oui', 'reglages.hud.marge': 1e9, 'config.dossierJeu': 'C:\\', 'voix.volume': 0.5, 'reglages.horsMenu': ['parametres'], 'reglages.hud.ancre': 'toString' }));
    expect(r.fichier.choix).toEqual({ 'voix.volume': 0.5 });
    expect(r.ecartes).toBe(5);
  });
  it('ne se laisse pas glisser un prototype', () => {
    const r = lireFichier('{"copilote":"reglages","format":1,"choix":{"reglages.masques":{"__proto__":["x"]},"__proto__":{"y":1}}}');
    expect(r.fichier.choix).toEqual({});
  });
  it('refuse une touche qui volerait l\'écriture, accepte toutes celles d\'origine', () => {
    for (const t of ['A', 'Ctrl+C', 'Alt+F4', 'Ctrl+Alt+Delete', 'F12', 'Space', '<b>']) expect(toucheSure(t), t).toBe(false);
    for (const r of RACCOURCIS_JEU) expect(toucheSure(r.origine), r.origine).toBe(true);
  });
  it('montre avant et après, puis n\'applique que les groupes choisis', () => {
    const f = lireFichier(fichier({ 'reglages.hud.actif': true, 'voix.volume': 0.5, 'reglages.outils.sticks': false })).fichier;
    const c = comparer(photo(), f);
    expect(c.map((g) => [g.id, g.changements.map((x) => [x.avant, x.apres])])).toEqual([['affichage', [['non', 'oui']]], ['voix', [['80 %', '50 %']]], ['materiel', [['oui', 'non']]]]);
    const avant = photo(), apres = appliquer(avant, f, ['affichage']);
    expect(apres.reglages.hud.actif).toBe(true);
    expect(apres.voix.volume).toBe(0.8);
    expect(avant.reglages.hud.actif).toBe(false);
    expect((apres.config as Record<string, unknown>).dossierJeu).toBe('SECRET-dossier');
  });
  it('deux valeurs différentes ne se disent jamais pareil', () => {
    const p = photo();
    p.favoris = ['a'];
    const [g] = comparer(p, lireFichier(fichier({ favoris: ['b'] })).fichier);
    expect(g.changements[0].avant).not.toBe(g.changements[0].apres);
  });
});

it('le rapport de souci dit les réglages sans budget, flotte ni texte libre', () => {
  const t = JSON.stringify(enMots(photo()));
  expect(t).toContain('HUD sur le jeu');
  expect(t).not.toMatch(/SECRET|Budget|flotte/);
});
