import { describe, expect, it } from 'vitest';
import brut from '../../../donnees/patchs/5.0.0/suivi_visage.json';
import { changements, completer, diagnostiquer, jugerLumiere, type PaquetVisage } from '../src';

const paquet = brut as unknown as PaquetVisage;
const c920 = { nom: 'HD Pro Webcam C920', largeur: 1920, hauteur: 1080, ips: 30, format: 'MJPG' };
const ids = (v: Record<string, number>, choisie = true, cam: typeof c920 | null = c920) => diagnostiquer(paquet, completer(paquet, v), choisie, cam).map((c) => c.id);

describe('paquet du patch', () => {
  it('ne conseille et ne règle que des valeurs permises', () => {
    for (const r of paquet.reglages) {
      if (r.type === 'choix') expect(r.choix!.some((c) => c.valeur === r.defaut), r.id).toBe(true);
      if (r.type === 'nombre') expect(r.defaut >= r.min! && r.defaut <= r.max!, r.id).toBe(true);
    }
    for (const id of Object.keys(paquet.conseil_webcam)) expect(paquet.reglages.some((r) => r.id === id), id).toBe(true);
    expect(new Set(paquet.reglages.map((r) => r.id)).size).toBe(paquet.reglages.length);
  });
});

describe('diagnostic', () => {
  it('voit ce qui bloque un vrai profil 5.0 : image tournée, FOIP jamais choisie, suivi éteint', () => {
    expect(ids({ FoIPCameraRotation: 1, HeadtrackingSource: 2 })).toEqual(['rotation', 'foip', 'allumage', 'camera_lourde']);
  });
  it('les corrections proposées ne laissent rien à régler dans le fichier', () => {
    const v = completer(paquet, { FoIPCameraRotation: 3 });
    for (const c of diagnostiquer(paquet, v, true, c920)) Object.assign(v, c.correction);
    for (const c of diagnostiquer(paquet, v, true, c920)) Object.assign(v, c.correction); // la source réglée découvre l'allumage
    expect(diagnostiquer(paquet, v, true, { ...c920, largeur: 640, hauteur: 480 })).toEqual([]);
  });
  it('dit quand la webcam reste à choisir dans le jeu', () => {
    expect(ids(paquet.conseil_webcam, false, null)).toEqual(['camera']);
    expect(ids(paquet.conseil_webcam, true, { ...c920, largeur: 640, format: 'H264' })).toEqual(['camera_format']);
    expect(ids(paquet.conseil_webcam, true, null)).toEqual([]);
  });
});

it('ne garde que ce qui change', () => {
  expect(changements({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual({ b: 3 });
});

it('juge la lumière', () => {
  const uni = (g: number) => Array.from({ length: 40 }, (_, i) => (i % 4 === 3 ? 255 : g));
  expect([20, 120, 240].map((g) => jugerLumiere(uni(g)))).toEqual(['sombre', 'bonne', 'claire']);
});
