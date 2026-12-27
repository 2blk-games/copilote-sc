import { describe, expect, it } from 'vitest';
import brut from '../../../donnees/patchs/5.0.0/graphismes.json';
import { aRemesurer, changements, comparer, completer, conseil, diagnostiquer, ecartsVoulus, faireEssai, limite, lireChoix, nomNiveau, objectifConseille, objectifEnPlace, outilsPour, paliersVsync, palier, plafondConseille, regrouper, type Bilan, type Materiel, type Mesure, type Minute, type PaquetGraphismes } from '../src/index';

const paquet = brut as unknown as PaquetGraphismes;
const objectif = (id: string) => paquet.objectifs.liste.find((o) => o.id === id)!;

// Le PC et le bilan réels du 24 décembre 2026 (fixtures/gamelog/5.0.0-graphismes.log).
const pc: Materiel = { processeur: 'Intel(R) Core(TM) i9-9900K CPU @ 3.60GHz', coeursLogiques: 16, memoireMo: 32684, carte: 'NVIDIA GeForce RTX 5070', vramMo: 11943, pilote: '621.47', vulkan: true, largeur: 2560, hauteur: 1440, hz: 144.001, modeFenetre: 'Borderless', rendu: [1707, 960], hdr: false, dlssDisponible: true, dlssDemarre: false };
const bilan: Bilan = { tsMs: 1, version: '5.0.205.51942', images: 327734, dureeS: 5210, imagesS: 62.9, imageMs: 15.9, principalMs: 10.1, carteMs: 7.4, tranches: [72.2, 0.4, 27, 0.2, 0.1, 0.1, 0, 0, 0], memoireMaxMo: 30476 };

describe('paquet', () => {
  it('ne conseille que des réglages et des niveaux que le jeu a', () => {
    for (const o of paquet.objectifs.liste) for (const p of paquet.paliers.liste) {
      const c = conseil(paquet, o, p.vram_min_mo);
      for (const [id, v] of Object.entries(c)) expect(paquet.reglages.find((r) => r.id === id)?.niveaux, id).toContain(v);
      // Chaque niveau a un conseil, et rien d'autre n'est touché.
      expect(Object.keys(c).sort()).toEqual(paquet.reglages.filter((r) => r.type === 'niveau').map((r) => r.id).sort());
    }
  });
  it('n\'écrit jamais les réglages dont le sens n\'est pas établi', () => {
    for (const id of ['Upscaling', 'UpscalingTechnique', 'UpscalingModel', 'WindowMode']) expect(paquet.reglages.some((r) => r.id === id)).toBe(false);
  });
});

describe('conseil', () => {
  it('suit la mémoire de la carte', () => {
    expect(palier(paquet, 11943).textures).toBe(3);
    expect(palier(paquet, null)).toBe(paquet.paliers.liste[0]);
    expect(conseil(paquet, objectif('beau'), 8000).SysSpec_PlanetVolumetricClouds).toBe(3);
    expect(conseil(paquet, objectif('fluide'), 6000).SysSpec_Fog).toBe(1);
  });
  it('part du plus léger pour une carte qui a peu de mémoire', () => {
    expect(objectifConseille(paquet, 'inconnu', 6144)).toBe('fluide');
    expect(objectifConseille(paquet, 'inconnu', 8188)).toBe('equilibre');
    expect(objectifConseille(paquet, 'carte', 16000)).toBe('fluide');
  });
  it('reconnaît le profil en place', () => {
    const v = { ...completer(paquet, {}), ...conseil(paquet, objectif('equilibre'), 11943) };
    expect(objectifEnPlace(paquet, v, 11943)?.id).toBe('equilibre');
    expect(objectifEnPlace(paquet, { ...v, SysSpec_Fog: 5 }, 11943)).toBeNull();
    expect(changements(v, { ...v, SysSpec_Fog: 5 })).toEqual({ SysSpec_Fog: 5 });
  });
  it('nomme les niveaux comme le jeu', () => {
    const r = (id: string) => paquet.reglages.find((x) => x.id === id)!;
    expect(nomNiveau(paquet, r('SysSpec_TextureGround'), 4)).toBe('High');
    expect(nomNiveau(paquet, r('SysSpec_Fog'), 4)).toBe('Very High');
    expect(nomNiveau(paquet, r('VSync'), 0)).toBe('Coupé');
  });
});

describe('ce qui limite', () => {
  it('voit les paliers de VSync à 144 Hz, pas une répartition continue', () => {
    expect(paliersVsync(bilan.tranches, 144)).toBe(true);
    expect(paliersVsync([50, 25, 15, 6, 4, 0, 0, 0, 0], 144)).toBe(false);
    // Écran trop rapide : toutes les tranches contiennent un multiple.
    expect(paliersVsync(bilan.tranches, 240)).toBeNull();
  });
  it('distingue processeur, carte et mémoire', () => {
    const o = { hz: 144, vsync: false };
    expect(limite({ imageMs: 15.9, principalMs: 15.2, carteMs: 7 }, o)).toBe('processeur');
    expect(limite({ imageMs: 20, principalMs: 10, carteMs: 19.5 }, o)).toBe('carte');
    expect(limite({ ...bilan }, o)).toBe('inconnu');
    expect(limite({ ...bilan }, { ...o, vramMo: 11000, vramBudgetMo: 11100 })).toBe('memoire');
  });
  it('explique le PC réel : VSync, limite à 90, DLSS', () => {
    const v = completer(paquet, { VSync: 1, SysSpec_TextureQuality: 3, GameTelemetryDebugInfo: 1 });
    const d = diagnostiquer(paquet, v, pc, [bilan]);
    expect(d.limite).toBe('vsync');
    expect(d.plafond).toBe(90);
    expect(d.constats.map((c) => c.id)).toEqual(['vsync', 'dlss']);
    expect(d.constats[0].correction?.valeurs).toEqual({ VSync: 0 });
    expect(d.constats[0].texte).toContain('144, 72 ou 48');
    // Une fois VSync coupée, plus rien ne l'accuse.
    expect(diagnostiquer(paquet, { ...v, VSync: 0 }, pc, [bilan]).constats.map((c) => c.id)).toEqual(['dlss']);
  });
  it('sans rien savoir du PC, ne conclut rien', () => {
    const d = diagnostiquer(paquet, completer(paquet, {}), null, []);
    expect(d).toMatchObject({ limite: 'inconnu', plafond: null, bilan: null });
    expect(d.constats.map((c) => c.id)).toEqual(['mesures']);
  });
  it('ne conseille jamais plus que l\'écran', () => {
    expect(plafondConseille({ principalMs: 4, carteMs: 5 }, 60)).toBe(57);
  });
  it('sur un écran à cadence fixe, vise un diviseur de sa fréquence', () => {
    expect(plafondConseille(bilan, 144, false)).toBe(72);
    expect(plafondConseille(bilan, 60, false)).toBe(60);
    // 50 images possibles à 60 Hz : le palier du dessous serait 30, mieux vaut ne rien limiter.
    expect(plafondConseille({ principalMs: 20, carteMs: 12 }, 60, false)).toBeNull();
    const v = completer(paquet, { VSync: 1, GameTelemetryDebugInfo: 1 });
    const d = diagnostiquer(paquet, v, pc, [bilan], null, { ecranVariable: false, masques: ['dlss'], voulus: {} });
    expect(d.constats.map((c) => c.id)).toEqual(['vsync']);
    expect(d.constats[0].correction).toBeUndefined();
    expect(d.constats[0].texte).toContain('72 images');
    expect(d.masques).toBe(1);
  });
  it('voit un portable qui joue sur sa petite puce', () => {
    const d = diagnostiquer(paquet, completer(paquet, { GameTelemetryDebugInfo: 1 }), { ...pc, carte: 'Intel(R) UHD Graphics', vramMo: 128, meilleureCarte: 'NVIDIA GeForce RTX 4060 Laptop GPU', dlssDisponible: false }, []);
    // Pas de conseil sur les textures d'une puce qui n'est pas la bonne.
    expect(d.constats.map((c) => c.id)).toEqual(['petite-puce']);
  });
});

describe('aides selon la carte', () => {
  const ids = (carte: string | null) => outilsPour(paquet, carte).map((o) => o.id);
  it('ne montre que ce que la carte sait faire', () => {
    expect(ids('NVIDIA GeForce RTX 5070')).toEqual(['cadence', 'dlss', 'modele-dlss', 'smooth-motion']);
    expect(ids('NVIDIA GeForce RTX 4060 Laptop GPU')).toContain('smooth-motion');
    expect(ids('NVIDIA GeForce RTX 3060')).toEqual(['cadence', 'dlss', 'modele-dlss']);
    expect(ids('NVIDIA GeForce GTX 1660 SUPER')).toEqual(['cadence', 'agrandissement']);
    expect(ids('AMD Radeon RX 9070 XT')).toEqual(['cadence-amd', 'agrandissement', 'fluid-motion']);
    expect(ids('AMD Radeon RX 6700 XT')).toEqual(['cadence-amd', 'agrandissement', 'fluid-motion-6000']);
    expect(ids('AMD Radeon(TM) 780M')).toContain('fluid-motion');
    expect(ids('Radeon RX 580 Series')).toEqual(['cadence-amd', 'agrandissement']);
    expect(ids('Intel(R) Arc(TM) B580 Graphics')).toEqual(['cadence-intel', 'agrandissement']);
    expect(ids(null)).toEqual([]);
  });
});

describe('choix gardés', () => {
  it('relit ce qui est bon et oublie le reste', () => {
    expect(lireChoix(null)).toEqual({ ecranVariable: null, masques: [], voulus: {} });
    expect(lireChoix({ ecranVariable: false, masques: ['dlss', 3], voulus: { VSync: 0, x: 'y' } })).toEqual({ ecranVariable: false, masques: ['dlss'], voulus: { VSync: 0 } });
  });
  it('repère les réglages changés depuis, sans défendre « choisi par le jeu »', () => {
    const enPlace = completer(paquet, { VSync: 1, SysSpec_Fog: 3, SysSpec_Shading: 2 });
    expect(ecartsVoulus(paquet, { VSync: 0, SysSpec_Fog: 3, SysSpec_Shading: -1, Inconnu: 2 }, enPlace)).toEqual({ VSync: 0 });
  });
});

describe('essais', () => {
  const m = (imagesS: number): Mesure => ({ imagesS, imageMs: 1000 / imagesS, principalMs: 10, renduMs: 6, carteMs: 7, vramMo: 7000, vramBudgetMo: 11000, pingMs: 30, serveurS: 30 });
  const essai = (base: number, n = 120, lieu = 'Area18') => faireEssai(Array.from({ length: n }, (_, i) => m(base + (i % 5))), { nom: 'x', lieu, reglages: {} });
  it('refuse un essai trop court', () => expect(essai(60, 40)).toBeNull());
  it('dit mieux, moins bien ou pareil', () => {
    expect(comparer(essai(60)!, essai(80)!)).toMatchObject({ verdict: 'mieux', prudence: [] });
    expect(comparer(essai(80)!, essai(60)!).verdict).toBe('moins');
    expect(comparer(essai(60)!, essai(61)!).verdict).toBe('pareil');
  });
  it('prévient quand les essais ne se comparent pas', () => {
    expect(comparer(essai(60)!, { ...essai(80, 120, 'Lorville')!, serveurS: 12 }).prudence).toHaveLength(2);
  });
});

describe('mesures gardées', () => {
  const minute = (tsMs: number, versionJeu: string, lieu: string, imagesS = 60) => ({ tsMs, versionJeu, donnees: { imagesS, imagesSBas: 50, principalMs: 10, renduMs: 6, carteMs: null, vramMo: 7000, vramBudgetMo: 11000, serveurS: 30, lieu, secondes: 60, profil: 'a' } satisfies Minute });
  const n = (k: number, v: string, l: string, ips?: number) => Array.from({ length: k }, (_, i) => minute(i, v, l, ips));
  it('regroupe par version puis par lieu', () => {
    const g = regrouper([...n(4, '5.1', 'Lorville'), ...n(6, '5.1', 'Area18', 80), ...n(9, '5.0', 'Area18'), ...n(2, '5.1', 'Daymar')]);
    expect(g.map((x) => [x.version, x.lieu, x.minutes, x.imagesS])).toEqual([['5.1', 'Area18', 6, 80], ['5.1', 'Lorville', 4, 60], ['5.0', 'Area18', 9, 60]]);
  });
  it('demande de remesurer après une mise à jour', () => {
    expect(aRemesurer(n(12, '5.0', 'x'), '5.1')).toBe(true);
    expect(aRemesurer([...n(12, '5.1', 'x'), ...n(12, '5.0', 'x')], '5.1')).toBe(false);
    expect(aRemesurer([], '5.1')).toBe(false);
  });
});
