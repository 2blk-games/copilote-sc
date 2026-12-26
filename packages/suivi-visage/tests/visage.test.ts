import { describe, expect, it } from 'vitest';
import brut from '../../../donnees/patchs/5.0.0/suivi_visage.json';
import { allumes, basculer, changements, completer, diagnostiquer, jugerLumiere, type PaquetVisage } from '../src';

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
  it('ne reproche rien à qui a coupé la FOIP et le suivi, ou n\'a jamais choisi', () => {
    for (const foip of [{ EnableFacewareSystemLive: 0 }, {}]) expect(ids({ ...foip, FoIPCameraRotation: 1, HeadtrackingSource: 2 }, false)).toEqual([]);
  });
  it('voit ce qui gêne la FOIP allumée, sans réclamer le suivi', () => {
    expect(ids({ EnableFacewareSystemLive: 1, FoIPCameraRotation: 1, HeadtrackingSource: 2 })).toEqual(['rotation', 'camera_lourde']);
  });
  it('voit un suivi allumé qui ne peut pas marcher', () => {
    expect(ids({ EnableFacewareSystemLive: 0, HeadtrackingToggle: 1, HeadtrackingSource: 2 }, true, null)).toEqual(['foip']);
    expect(ids({ HeadtrackingToggle: 1, HeadtrackingSource: 0 }, false, null)).toEqual(['source']);
    // Un TrackIR se passe de webcam.
    expect(ids({ EnableFacewareSystemLive: 0, HeadtrackingToggle: 1, HeadtrackingSource: 1 }, false, null)).toEqual([]);
  });
  it('aucune correction n\'allume la FOIP ni le suivi', () => {
    for (const EnableFacewareSystemLive of [-1, 0, 1]) for (const HeadtrackingToggle of [0, 1]) for (const HeadtrackingSource of [0, 1, 2]) {
      const v = completer(paquet, { EnableFacewareSystemLive, HeadtrackingToggle, HeadtrackingSource, FoIPCameraRotation: 1 });
      const corrige = diagnostiquer(paquet, v, true, c920).reduce((x, c) => ({ ...x, ...c.correction }), v);
      expect(allumes(corrige)).toEqual(allumes(v));
    }
  });
  it('les corrections proposées ne laissent rien à régler dans le fichier', () => {
    const v = completer(paquet, { EnableFacewareSystemLive: 1, HeadtrackingToggle: 1, HeadtrackingSource: 0, FoIPCameraRotation: 3 });
    for (const c of diagnostiquer(paquet, v, true, c920)) Object.assign(v, c.correction);
    for (const c of diagnostiquer(paquet, v, true, c920)) Object.assign(v, c.correction);
    expect(diagnostiquer(paquet, v, true, { ...c920, largeur: 640, hauteur: 480 })).toEqual([]);
  });
  it('dit quand la webcam reste à choisir dans le jeu', () => {
    const active = { ...paquet.conseil_webcam, EnableFacewareSystemLive: 1 };
    expect(ids(active, false, null)).toEqual(['camera']);
    expect(ids(active, true, { ...c920, largeur: 640, format: 'H264' })).toEqual(['camera_format']);
    expect(ids(active, true, null)).toEqual([]);
  });
});

describe('interrupteurs', () => {
  const v = (lues: Record<string, number>) => completer(paquet, lues);
  it('allume le suivi avec ce dont il a besoin, sans toucher à une autre source', () => {
    expect(basculer(paquet, v({ EnableFacewareSystemLive: 0, HeadtrackingSource: 0 }), 'suivi', true)).toEqual({ HeadtrackingToggle: 1, HeadtrackingSource: 2, EnableFacewareSystemLive: 1 });
    expect(basculer(paquet, v({ EnableFacewareSystemLive: 0, HeadtrackingSource: 1 }), 'suivi', true)).toEqual({ HeadtrackingToggle: 1 });
  });
  it('couper la FOIP coupe aussi le suivi par webcam, pas celui d\'un TrackIR', () => {
    expect(basculer(paquet, v({ EnableFacewareSystemLive: 1, HeadtrackingToggle: 1, HeadtrackingSource: 2 }), 'foip', false)).toEqual({ EnableFacewareSystemLive: 0, HeadtrackingToggle: 0 });
    expect(basculer(paquet, v({ EnableFacewareSystemLive: 1, HeadtrackingToggle: 1, HeadtrackingSource: 1 }), 'foip', false)).toEqual({ EnableFacewareSystemLive: 0 });
  });
  it('allumer la FOIP n\'allume pas le suivi, et couper le suivi garde la FOIP', () => {
    expect(basculer(paquet, v({}), 'foip', true)).toEqual({ EnableFacewareSystemLive: 1 });
    expect(basculer(paquet, v({ EnableFacewareSystemLive: 1, HeadtrackingToggle: 1, HeadtrackingSource: 2 }), 'suivi', false)).toEqual({ HeadtrackingToggle: 0 });
  });
});

it('ne garde que ce qui change', () => {
  expect(changements({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual({ b: 3 });
});

it('juge la lumière', () => {
  const uni = (g: number) => Array.from({ length: 40 }, (_, i) => (i % 4 === 3 ? 255 : g));
  expect([20, 120, 240].map((g) => jugerLumiere(uni(g)))).toEqual(['sombre', 'bonne', 'claire']);
});
