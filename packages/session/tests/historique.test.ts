import { describe, expect, it } from 'vitest';
import { debutDe, decaler, horsSuivi, parties, rapports, records, totaliser, trancher, vaisseaux, type Ev } from '../src';

let id = 0;
const MIN = 60_000, H = 60 * MIN;
const ev = (ts_ms: number, genre: string, donnees: Record<string, unknown> = {}): Ev => ({ id: ++id, ts_ms, source: '', genre, donnees });
/** Mercredi 2 décembre 2026, 20 h, heure du PC. */
const J0 = new Date(2026, 11, 2, 20).getTime();
const JOUR = (n: number) => decaler(J0, 'semaine', 0) + n * 24 * H;
const lire = (evs: Ev[], maintenant = JOUR(40)) => parties(evs, { maintenant });

describe('parties', () => {
  it('recolle une reconnexion, écarte un écran de connexion refermé', () => {
    const p = lire([
      ev(J0, 'entree_univers'), ev(J0 + 10 * MIN, 'lieu'), ev(J0 + 14 * MIN, 'entree_univers'), ev(J0 + 60 * MIN, 'lieu'),
      ev(JOUR(1), 'entree_univers'), ev(JOUR(1) + 5000, 'armistice'),
      ev(JOUR(2), 'entree_univers'), ev(JOUR(2) + H, 'lieu'),
    ]);
    expect(p.map((x) => x.dureeS)).toEqual([3600, 3600]);
  });
  it('la partie en cours court jusqu\'à maintenant', () => {
    const p = parties([ev(J0, 'entree_univers'), ev(J0 + MIN, 'lieu')], { maintenant: J0 + 30 * MIN, enCours: true });
    expect([p[0].enCours, p[0].dureeS]).toEqual([true, 1800]);
  });
  it('une partie sans solde a un gain inconnu, pas nul', () => {
    const p = lire([
      ev(J0, 'entree_univers'), ev(J0 + H, 'lieu'),
      ev(JOUR(1), 'solde', { aUEC: 1000, ecart: null }), ev(JOUR(1) + H, 'solde', { aUEC: 5000, ecart: 4000 }),
    ]);
    const t = totaliser(p);
    expect([t.net, t.sansSolde, t.dureeS, t.parHeure]).toEqual([4000, 1, 7200, 4000]);
    expect(totaliser(p.slice(0, 1)).net).toBeNull();
  });
  it('compte une mort une seule fois, qu\'elle vienne du jeu, de la télémétrie ou des deux', () => {
    const p = lire([
      ev(J0, 'entree_univers'), ev(J0 + 10 * MIN, 'perte', { quoi: 'mort', vaisseau: null }), ev(J0 + 11 * MIN, 'mort'),
      ev(J0 + 30 * MIN, 'mort'), ev(J0 + 40 * MIN, 'perte', { quoi: 'vaisseau', vaisseau: 'DRAK_Clipper', nom: 'Drake Clipper' }),
      ev(J0 + 41 * MIN, 'perte', { quoi: 'abandon', vaisseau: 'DRAK_Clipper' }),
    ]);
    expect(p[0].morts).toHaveLength(2);
    expect(p[0].perdus.map((x) => x.nom)).toEqual(['Drake Clipper']);
  });
});

describe('vaisseaux', () => {
  it('prend le temps mesuré, sinon un minimum déduit des sauts', () => {
    const p = lire([
      ev(J0, 'entree_univers'),
      ev(J0 + 10 * MIN, 'quantum_route', { vaisseau: 'DRAK_Clipper' }), ev(J0 + 20 * MIN, 'quantum_arrivee', { vaisseau: 'DRAK_Clipper' }),
      ev(J0 + 25 * MIN, 'vaisseau_quitte', { vaisseau: 'DRAK_Clipper' }),
      // Garé une demi-heure : ce temps-là n'est pas du vol.
      ev(J0 + 55 * MIN, 'quantum_route', { vaisseau: 'DRAK_Clipper' }), ev(J0 + 60 * MIN, 'vaisseau_quitte', { vaisseau: 'DRAK_Clipper' }),
      ev(JOUR(1), 'pilotage', { vaisseau: 'RSI_Hermes', nom: 'RSI Hermes', duree_s: 600 }), ev(JOUR(1) + 20 * MIN, 'pilotage', { vaisseau: 'RSI_Hermes', nom: 'RSI Hermes', duree_s: 900 }),
      ev(JOUR(1) + 21 * MIN, 'saut_quantique', { vaisseau: 'RSI_Hermes', duree_s: 200 }), ev(JOUR(1) + 21 * MIN, 'saut_quantique', { vaisseau: 'RSI_Hermes', duree_s: 0 }),
      ev(JOUR(2), 'pilotage', { vaisseau: 'DRAK_Clipper', nom: 'Drake Clipper', duree_s: 60 }), ev(JOUR(2) + 5 * MIN, 'lieu'),
    ]);
    const v = vaisseaux(p);
    expect(v.map((x) => [x.nom, x.s, x.mesure, x.sauts, x.parties])).toEqual([
      ['RSI Hermes', 1500, true, 1, 1], ['Drake Clipper', 20 * 60 + 60, false, 1, 2],
    ]);
  });
});

describe('périodes', () => {
  it('les semaines commencent lundi, les mois le premier, même au changement d\'heure', () => {
    expect(new Date(debutDe(J0, 'semaine')).getDate()).toBe(30);
    expect(new Date(debutDe(J0, 'mois')).getDate()).toBe(1);
    const mars = new Date(2026, 2, 23).getTime();
    expect(new Date(decaler(mars, 'semaine', 1)).getHours()).toBe(0);
  });
  it('garde les semaines vides et ne perd aucune partie', () => {
    const p = lire([0, 1, 15].flatMap((j) => [ev(JOUR(j), 'entree_univers'), ev(JOUR(j) + H, 'lieu')]));
    const t = trancher(p, 'semaine', 4, JOUR(15));
    expect(t.map((x) => x.parties.length)).toEqual([0, 2, 0, 1]);
    expect(t[1].debut).toBe(debutDe(J0, 'semaine'));
  });
});

describe('ce qui rapporte et records', () => {
  const evs = [
    ev(J0, 'solde', { aUEC: 100_000, ecart: null }),
    ev(J0 + MIN, 'contrat_accepte', { mission_id: 'a', titre: 'Livraison' }), ev(J0 + 20 * MIN, 'mission_terminee', { mission_id: 'a', issue: 'Complete' }), ev(J0 + 20 * MIN, 'solde', { aUEC: 140_000, ecart: 40_000 }),
    ev(J0 + 30 * MIN, 'achat_marchandise', { boutique: 'x' }), ev(J0 + 30 * MIN, 'solde', { aUEC: 40_000, ecart: -100_000 }),
    ev(J0 + 60 * MIN, 'vente_marchandise', { boutique: 'y' }), ev(J0 + 60 * MIN, 'solde', { aUEC: 190_000, ecart: 150_000 }),
    ev(JOUR(1), 'solde', { aUEC: 250_000, ecart: null }), ev(JOUR(1) + 40 * MIN, 'mort'), ev(JOUR(1) + 50 * MIN, 'solde', { aUEC: 251_000, ecart: 1000 }),
    ev(JOUR(2), 'entree_univers'), ev(JOUR(2) + 3 * H, 'lieu'), ev(JOUR(2) + 2 * H, 'lieu'), ev(JOUR(2) + H, 'lieu'),
  ];
  const p = lire(evs);
  it('déduit les achats du commerce', () => {
    expect(rapports(p).map((r) => [r.quoi, r.fois, r.total])).toEqual([['commerce', 1, 50_000], ['mission', 1, 40_000], ['autres', 1, 1000]]);
  });
  it('dit ce que le solde a fait sans le Copilote', () => {
    expect(horsSuivi(p)).toBe(60_000);
  });
  it('trouve les records, la survie coupée par la mort', () => {
    const r = Object.fromEntries(records(p).map((x) => [x.id, x.valeur]));
    expect(r).toMatchObject({ gain: 90_000, coup: 150_000, longue: 3 * 3600, missions: 1, survie: 10 * 60 + 3 * 3600 });
    expect(records(lire([ev(J0, 'entree_univers'), ev(J0 + H, 'lieu')])).map((x) => x.id)).toEqual(['longue']);
    expect(records([])).toEqual([]);
  });
});

describe('la soirée du 23 décembre 2026', () => {
  it('compte la partie, son petit achat et ses deux sauts', () => {
    const m = (n: number) => J0 + n * MIN;
    const p = lire([
      ev(m(0), 'entree_univers'), ev(m(1), 'solde', { aUEC: 1_053_565, ecart: null }), ev(m(27), 'saut_quantique', { vaisseau: 'DRAK_Clipper', duree_s: 29 }),
      ev(m(29), 'contrat_accepte', { mission_id: 'm', titre: 'Très Faim' }), ev(m(32), 'achat_boutique', { article: 'Drink_bottle_smoothie_01_a', prix: 7 }), ev(m(32), 'solde', { aUEC: 1_053_558, ecart: -7 }),
      ev(m(39), 'quantum_arrivee', { vaisseau: 'DRAK_Clipper' }), ev(m(39), 'saut_quantique', { vaisseau: 'DRAK_Clipper', duree_s: 40 }), ev(m(39), 'saut_quantique', { vaisseau: 'DRAK_Clipper', duree_s: 0 }),
      ev(m(42), 'mission_terminee', { mission_id: 'm', issue: 'Complete' }),
    ]);
    expect(totaliser(p)).toMatchObject({ parties: 1, dureeS: 42 * 60, net: -7, missions: 1, sauts: 2, morts: 0 });
    // Une partie à perte ne fait pas un record de gain.
    expect(records(p).map((r) => r.id)).toEqual(['longue', 'missions', 'saut']);
  });
});
