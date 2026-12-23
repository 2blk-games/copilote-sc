// L'équipement à pied : calculs sur des fiches écrites à la main, puis sur le paquet du patch.
import { describe, expect, it } from 'vitest';
import { dpsArme, arret, degatsADistance, degatsChargeur, degatsTir, dpsMode, ensembles, meilleurMode, porteeMax, tient, tirsParChargeur,
  type ArmePied, type PaquetArmurerie } from '../src';
import paquetJson from '../../../donnees/patchs/5.0.0/armurerie.json';

const paquet = paquetJson as unknown as PaquetArmurerie;
const fusil: ArmePied = {
  id: 'essai', nom: 'Essai', fabricant: 'XXXX', genre: 'fusil', famille: 'balistique', source: '',
  modes: [{ mode: 'rafale', cadence_tr_min: 600, degats_tir: { physique: 12 } }],
  chargeur: 40, vitesse_m_s: 500, duree_vie_s: 2, chute: { debut_m: 40, par_m: 0.05, plancher: 10 },
};

describe('armes à pied', () => {
  it('dégâts par seconde = dégâts d\'un tir × cadence', () => {
    expect(dpsMode(fusil.modes[0])).toBeCloseTo(120);
  });
  it('une salve compte son repos', () => {
    // 3 tirs de 20 à 900 tr/min (0,2 s) puis 0,25 s de repos : 60 dégâts en 0,45 s.
    expect(dpsMode({ mode: 'salve', cadence_tr_min: 900, salve: 3, repos_s: 0.25, degats_tir: { energie: 20 } })).toBeCloseTo(60 / 0.45);
  });
  it('pas de dégâts par seconde inventés pour un tir à charge', () => {
    expect(dpsMode({ mode: 'charge', cadence_tr_min: 60, charge_s: 2, degats_tir: { energie: 100 } })).toBeNull();
  });
  it('les dégâts faiblissent après la distance de la fiche, jamais sous le plancher, et s\'arrêtent en bout de course', () => {
    const m = fusil.modes[0];
    expect(degatsADistance(fusil, m, 30)).toBe(12);
    expect(degatsADistance(fusil, m, 60)).toBeCloseTo(11);
    expect(degatsADistance(fusil, m, 500)).toBe(10);
    expect(porteeMax(fusil)).toBe(1000);
    expect(degatsADistance(fusil, m, 1200)).toBe(0);
  });
  it('un fusil à pompe perd plomb par plomb', () => {
    const pompe: ArmePied = { ...fusil, modes: [{ mode: 'coup', cadence_tr_min: 90, plombs: 8, degats_tir: { physique: 88 } }], chute: { debut_m: 12, par_m: 0.05, plancher: 10 } };
    // 11 par plomb ; à 22 m, 0,5 de moins par plomb : 84. Loin : 10 par plomb, 80.
    expect(degatsADistance(pompe, pompe.modes[0], 22)).toBeCloseTo(84);
    expect(degatsADistance(pompe, pompe.modes[0], 300)).toBeCloseTo(80);
  });
  it('un faisceau tombe à zéro entre ses deux portées', () => {
    const f: ArmePied = { ...fusil, chute: undefined, modes: [{ mode: 'faisceau', degats_s: { energie: 200 }, portee_pleine_m: 10, portee_nulle_m: 30 }] };
    expect(degatsADistance(f, f.modes[0], 5)).toBe(200);
    expect(degatsADistance(f, f.modes[0], 20)).toBeCloseTo(100);
    expect(degatsADistance(f, f.modes[0], 40)).toBe(0);
    expect(tirsParChargeur(f, f.modes[0])).toBeNull();
  });
  it('pas de dégâts par seconde pour une arme à un coup par chargeur', () => {
    const tube: ArmePied = { ...fusil, chargeur: 1, modes: [{ mode: 'coup', cadence_tr_min: 500, degats_tir: { physique: 20000 } }] };
    expect(dpsArme(tube, tube.modes[0])).toBeNull();
    expect(dpsArme(fusil, fusil.modes[0])).toBeCloseTo(120);
  });
  it('un chargeur vidé', () => {
    expect(degatsChargeur(fusil, fusil.modes[0])).toBe(480);
  });
});

describe('paquet du patch 5.0.0', () => {
  const armes = Object.values(paquet.armes);
  it('chaque arme a un nom, un mode chiffré et sa fiche d\'origine', () => {
    expect(armes.length).toBeGreaterThan(30);
    for (const a of armes) {
      expect(a.nom, a.id).toBeTruthy();
      expect(a.source, a.id).toMatch(/fps_weapons/);
      expect(degatsTir(meilleurMode(a)), a.id).toBeGreaterThan(0);
    }
  });
  it('P4-AR : 12 dégâts, 810 tr/min, chargeur de 40', () => {
    const a = paquet.armes.behr_rifle_ballistic_01;
    expect(a.modes[0].degats_tir).toEqual({ physique: 12 });
    expect(a.modes[0].cadence_tr_min).toBe(810);
    expect(a.chargeur).toBe(40);
    expect(dpsMode(a.modes[0])).toBeCloseTo(162);
  });
  it('aucun texte de remplissage du jeu dans les noms', () => {
    for (const x of [...armes, ...Object.values(paquet.armures)]) {
      expect(`${x.nom} ${x.nom_fr ?? ''}`, x.id).not.toMatch(/TRANSLATION NOT FOUND|PLACEHOLDER|^PH - /);
    }
  });
  it('une armure lourde arrête 40 % des dégâts physiques, une légère 20 %', () => {
    expect(arret(paquet.protections.heavyarmor)).toBe(0.4);
    expect(arret(paquet.protections.lightarmor)).toBe(0.2);
  });
  it('les pièces se regroupent en ensembles avec leur plage de température', () => {
    const tous = ensembles(paquet);
    const complets = tous.filter((e) => ['casque', 'torse', 'bras', 'jambes'].every((p) => e.pieces.some((x) => x.piece === p)));
    expect(complets.length).toBeGreaterThan(20);
    for (const e of complets) {
      expect(e.nom, e.id).toBeTruthy();
      expect(e.nom, e.id).not.toMatch(/^(Helmet|Core|Arms|Legs)$/);
      if (e.temperature_min_c !== null) expect(e.temperature_min_c).toBeLessThan(e.temperature_max_c!);
    }
    const piece = Object.values(paquet.armures).find((p) => p.temperature_min_c !== undefined)!;
    expect(tient(piece, (piece.temperature_min_c! + piece.temperature_max_c!) / 2)).toBe(true);
    expect(tient(piece, piece.temperature_min_c! - 1)).toBe(false);
  });
});
