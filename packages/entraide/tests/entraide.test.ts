import { describe, expect, it } from 'vitest';
import carte from '../../../donnees/patchs/5.0.0/carte.json';
import paquet from '../../../donnees/patchs/5.0.0/rotations.json';
import {
  ancrer, approche, cap, coder, decoder, distance, lireShowlocation, memeRepere, message, nettoyer, positionDe, revenir, rotation, surLeTrajet,
  versCorps, versSysteme, type Ancre, type Corps, type Repere, type Systeme, type Vec3,
} from '../src';

const corps: Corps[] = paquet.astres.map((a) => {
  const f = carte.astres.find((x) => x.id === a.id)!;
  return { id: a.id, nom: f.nom, systeme: f.systeme as Systeme, centre: f.pos_km.map((k) => k * 1000) as Vec3, rayon: f.rayon_km! * 1000, periodeH: a.periode_h, phaseDeg: a.phase_deg, zone: f.rayon_km! * 1000 * paquet.zone_rayons };
});
const astre = (id: string) => corps.find((c) => c.id === id)!;
const daymar = astre('stanton-daymar'), hurston = astre('stanton-hurston');
const T = Date.UTC(2026, 11, 27, 12);
const auSol = (c: Corps, lat: number, lon: number, alt = 0): Vec3 => {
  const r = c.rayon + alt, a = (lat * Math.PI) / 180, o = (lon * Math.PI) / 180;
  return [r * Math.cos(a) * Math.cos(o), r * Math.cos(a) * Math.sin(o), r * Math.sin(a)];
};

describe('position copiée par /showlocation', () => {
  it('lit le texte du jeu et rien d’autre', () => {
    // Texte réel, relevé par le projet SC-Tools le 1er novembre 2026.
    expect(lireShowlocation('Coordinates: x:-43498588585.727356 y:-18397314648.922775 z:33676.674324')).toEqual([-43498588585.727356, -18397314648.922775, 33676.674324]);
    for (const t of ['', 'mot de passe : 1234', 'x:1 y:2 z:3', 'Coordinates: x:1 y:2', 'Coordinates: x:a y:2 z:3']) expect(lireShowlocation(t)).toBeNull();
  });
  it('chaque planète et lune de la carte a sa rotation', () => {
    expect(new Set(corps.map((c) => c.id))).toEqual(new Set(carte.astres.filter((a) => a.genre !== 'etoile').map((a) => a.id)));
  });
  it('retrouve l’angle de Nyx I mesuré en 5.0 le 24 décembre 2026', () => {
    // Mesure du projet StarCitizen-Handels-Planer : 132,9169° à 10 h 40 UTC, longitude comptée à 90° de la nôtre.
    const a = (rotation(astre('nyx-nyx-i'), Date.UTC(2026, 11, 24, 10, 40)) * 180) / Math.PI;
    expect((((a + 90) % 360) + 360) % 360).toBeCloseTo(132.9169, 0);
  });
});

describe('ranger une position', () => {
  it('un endroit au sol ne bouge pas quand l’astre tourne', () => {
    const local = auSol(daymar, 12, 40);
    const a = ancrer({ p: versSysteme(daymar, local, T), le: T }, corps, [])!;
    const b = ancrer({ p: versSysteme(daymar, local, T + 3_600_000), le: T + 3_600_000 }, corps, [])!;
    expect(a).toMatchObject({ systeme: 'stanton', corps: 'stanton-daymar' });
    expect(distance(a.pos, b.pos)).toBeLessThan(0.01);
    // Sans défaire la rotation, une heure plus tard on serait à des centaines de kilomètres.
    expect(distance(versSysteme(daymar, local, T), versSysteme(daymar, local, T + 3_600_000))).toBeGreaterThan(100_000);
  });
  it('à une station, la position reste dans le système', () => {
    const p: Vec3 = [hurston.centre[0] + 1_100_000, hurston.centre[1], 0];
    expect(ancrer({ p, le: T }, corps, [])!.corps).toBe('stanton-hurston');
    expect(ancrer({ p, le: T }, corps, [{ systeme: 'stanton', pos: [p[0] + 3000, p[1], 0] }])).toEqual({ systeme: 'stanton', corps: null, pos: p });
  });
  it('en plein espace, demande le système au lieu de le deviner', () => {
    expect(ancrer({ p: [3e9, 9e9, 0], le: T }, corps, [])).toBeNull();
    expect(ancrer({ p: [3e9, 9e9, 0], le: T }, corps, [], 'pyro')).toEqual({ systeme: 'pyro', corps: null, pos: [3e9, 9e9, 0] });
  });
});

describe('revenir à un repère', () => {
  const vers: Ancre = { systeme: 'stanton', corps: daymar.id, pos: auSol(daymar, 0, 1) };
  const releve = (lat: number, lon: number, le: number) => ({ p: versSysteme(daymar, auSol(daymar, lat, lon), le), le });
  const ou = (r: { p: Vec3; le: number }): Ancre => ({ systeme: 'stanton', corps: daymar.id, pos: versCorps(daymar, r.p, r.le) });

  it('donne un cap de boussole', () => {
    const o = auSol(daymar, 0, 0);
    expect(cap(o, auSol(daymar, 1, 0))).toBeCloseTo(0, 3);
    expect(cap(o, auSol(daymar, 0, 1))).toBeCloseTo(90, 3);
    expect(cap(o, auSol(daymar, -1, 0))).toBeCloseTo(180, 3);
    expect(cap(o, auSol(daymar, 0, -1))).toBeCloseTo(270, 3);
  });
  it('dit la distance au sol, de combien tourner et quand on arrive', () => {
    const avant = releve(-0.1, 0, T), ici = releve(0, 0, T + 60_000); // on filait au nord, le repère est à l'est
    const r = revenir(vers, ici, ou(ici), corps, avant)!;
    expect(r.sol!.distance).toBeCloseTo((Math.PI / 180) * daymar.rayon, 0);
    expect(r.sol!.cap).toBeCloseTo(90, 1);
    expect(r.marche!.virage).toBeCloseTo(90, 0);
    expect(r.marche!.vitesse).toBeCloseTo(((0.1 * Math.PI) / 180) * daymar.rayon / 60, 0);
    const bon = revenir(vers, releve(0, 0.5, T + 60_000), ou(releve(0, 0.5, T + 60_000)), corps, releve(0, 0, T))!;
    expect(bon.marche!.virage).toBeCloseTo(0, 1);
    expect(bon.marche!.arriveeS).toBeCloseTo(60, 0);
  });
  it('immobile sur une planète qui tourne, ne croit pas qu’on avance', () => {
    const ici = releve(0, 0, T + 60_000);
    expect(revenir(vers, ici, ou(ici), corps, releve(0, 0, T))!.marche).toBeNull();
  });
  it('arrivé, le dit ; dans un autre système, ne calcule rien', () => {
    const ici = releve(0, 1, T);
    expect(revenir(vers, ici, ou(ici), corps)!.arrive).toBe(true);
    expect(revenir({ ...vers, systeme: 'pyro' }, ici, ou(ici), corps)).toBeNull();
  });
  it('propose le point de saut le plus proche', () => {
    const points = [{ nom: 'OM-5', pos: [daymar.rayon * 1.45, 0, 0] as Vec3 }, { nom: 'Shubin', pos: auSol(daymar, 0, 2) }, { nom: 'OM-1', pos: [0, 0, daymar.rayon * 1.45] as Vec3 }];
    expect(approche(vers, points, corps)).toMatchObject({ nom: 'Shubin' });
    expect(approche(vers, points, corps)!.cap).toBeCloseTo(270, 1);
  });
});

const appel: Repere = {
  id: 'a', type: 'secours', detail: 'soins', nom: '', note: 'Dans la grotte, à gauche ☠', de: 'Équipier', approximatif: false, recu: false,
  ancre: { systeme: 'stanton', corps: daymar.id, pos: auSol(daymar, 12, 40).map(Math.round) as Vec3 }, creeLe: T, finLe: T + 3_600_000,
};
const connus = new Set(corps.map((c) => c.id));

describe('codes partagés', () => {
  it('un message collé en entier rend le même repère', () => {
    const texte = message(appel, 'Daymar, Stanton');
    expect(texte).toContain('Besoin de soins (Équipier)');
    const l = decoder(`Salut !\n> ${texte}\nmerci`, connus, 'b', T + 60_000);
    expect(l).toEqual({ ok: true, repere: { ...appel, id: 'b', recu: true } });
    expect(l.ok && memeRepere(l.repere, appel)).toBe(true);
    expect(texte.length).toBeLessThan(2000); // limite d'un message Discord
  });
  it('un appel ou un danger s’éteint au bout d’une heure, un endroit reste', () => {
    expect(decoder(coder(appel), connus, 'b', T + 3_600_001)).toEqual({ ok: false, raison: 'perime' });
    expect(decoder(coder({ ...appel, type: 'endroit', detail: null, finLe: null }), connus, 'b', T + 1e10).ok).toBe(true);
    // Une horloge en avance chez l'expéditeur ne prolonge pas l'alerte.
    const l = decoder(coder({ ...appel, creeLe: T + 9e9 }), connus, 'b', T);
    expect(l.ok && l.repere.finLe).toBe(T + 3_600_000);
  });
  it('refuse un code coupé, retouché ou inventé', () => {
    const c = coder(appel);
    for (const faux of [c.slice(0, -3), c.replace(/\.(.)/, '.Z'), 'COPSC1.', 'COPSC1.abc.0000000']) expect(decoder(faux, connus, 'b', T)).toEqual({ ok: false, raison: 'abime' });
    expect(decoder('bonjour', connus, 'b', T)).toEqual({ ok: false, raison: 'absent' });
    const vers = (r: object) => decoder(coder({ ...appel, ...r } as Repere), connus, 'b', T).ok;
    expect(vers({ type: 'constructor' })).toBe(false);
    expect(vers({ ancre: { ...appel.ancre, systeme: 'terra' } })).toBe(false);
    expect(vers({ ancre: { ...appel.ancre, corps: 'stanton-inconnu' } })).toBe(false);
    expect(vers({ ancre: { ...appel.ancre, systeme: 'pyro' } })).toBe(false);
    expect(vers({ ancre: { ...appel.ancre, pos: [NaN, 0, 0] } })).toBe(false);
  });
  it('nettoie les textes reçus', () => {
    expect(nettoyer('  a\u0000\n\u202Eb   c ', 20)).toBe('a b c');
    expect(nettoyer('é'.repeat(99), 40)).toHaveLength(40);
    expect(nettoyer({}, 40)).toBe('');
  });
});

it('repère un danger posé près du trajet, et lui seul', () => {
  const danger = (pos: Vec3) => ({ ancre: { systeme: 'stanton', corps: null, pos } as Ancre });
  const pres = danger([5e9, 1e6, 0]), loin = danger([5e9, 5e7, 0]), derriere = danger([-1e8, 0, 0]);
  expect(surLeTrajet([pres, loin, derriere], [{ systeme: 'stanton', a: [0, 0, 0], b: [1e10, 0, 0] }], corps, T)).toEqual([pres]);
  expect(surLeTrajet([pres], [{ systeme: 'pyro', a: [0, 0, 0], b: [1e10, 0, 0] }], corps, T)).toEqual([]);
  expect(positionDe({ systeme: 'stanton', corps: 'inconnu', pos: [0, 0, 0] }, corps, T)).toBeNull();
});
