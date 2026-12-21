/*
 * Parité avec la v1 : le port doit donner exactement les mêmes résultats que la copie littérale
 * du code de copilote-sc.html (tests/reference-v1.js), globales injectées.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as port from '../src/index';
import type { HistStore, MarketData, Settings } from '../src/index';
import { makeReference } from './reference-v1.js';
import { NOW_MS, NOW_SEC, aplatirPlans, aplatirRoutes, historique, jeuAleatoire, marche, reglages, TERMINAUX, GATEWAY } from './jeux';

/** Calcule routes et plans avec la v1 et avec le port, sur les mêmes entrées. */
function deuxCalculs(data: MarketData, s: Settings, hist: HistStore, nowSec = NOW_SEC) {
  const ref = makeReference(data, s, hist);
  const rv1 = ref.computeRoutes(data, s, nowSec);
  const rts = port.computeRoutes(data, s, nowSec, { hist });
  return {
    v1: { routes: aplatirRoutes(rv1), plans: aplatirPlans(ref.computePlans(rv1, s), rv1.all) },
    ts: { routes: aplatirRoutes(rts), plans: aplatirPlans(port.computePlans(rts, s, data.terms), rts.all) },
    nb: rts.all.length,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW_MS); // la v1 lit Date.now() pour la péremption de l'historique
});
afterEach(() => {
  vi.useRealTimers();
});

describe('parité computeRoutes / computePlans avec la v1 (jeux faits à la main)', () => {
  const cas: Array<[string, () => { data: MarketData; s: Settings; hist: HistStore }]> = [
    ['réglages par défaut, sans historique', () => ({ data: marche(), s: reglages(), hist: {} })],
    ['réglages par défaut, avec historique', () => ({ data: marche(), s: reglages(), hist: historique() })],
    ['Pyro autorisé, plafond de risque élevé', () => ({ data: marche(), s: reglages({ zone: 2, riskcap: 1e9 }), hist: historique() })],
    ['Pyro autorisé, plafond de risque bas', () => ({ data: marche(), s: reglages({ zone: 2, riskcap: 50000 }), hist: historique() })],
    ['position connue, solde limitant, prudence apprise', () => ({ data: marche(), s: reglages({ pos: '2', wallet: 300000, kpos: 0.2, hidelow: false }), hist: historique() })],
    ['petite soute, petites caisses, quantum mesuré', () => ({ data: marche(), s: reglages({ cap: 46, maxbox: 8, qn: 4, qeff: 10.5, ktime: 1.2 }), hist: historique() })],
    ['vitesse quantum du wiki, sans limite de budget', () => ({ data: marche(), s: reglages({ budget: 0, qspeed: 16.2, spool: 5, cap: 696 }), hist: {} })],
    ['chargement automatique seulement', () => ({ data: marche(), s: reglages({ auto: true, hidelow: false }), hist: historique() })],
    ['Gateway autorisée (orbite hors table)', () => ({ data: marche(true), s: reglages({ gate: false, hidelow: false, pos: 5 }), hist: historique() })],
    ['Gateway exclue', () => ({ data: marche(true), s: reglages({ gate: true }), hist: historique() })],
  ];
  for (const [nom, fab] of cas) {
    it(nom, () => {
      const { data, s, hist } = fab();
      const { v1, ts, nb } = deuxCalculs(data, s, hist);
      expect(ts.routes).toStrictEqual(v1.routes);
      expect(ts.plans).toStrictEqual(v1.plans);
      expect(nb).toBeGreaterThan(0); // le jeu doit produire des routes, sinon le test ne prouve rien
    });
  }

  it('relevés plus vieux : même résultat 2 jours plus tard', () => {
    vi.setSystemTime(NOW_MS + 48 * 3600e3);
    const { v1, ts } = deuxCalculs(marche(), reglages({ hidelow: false }), historique(), NOW_SEC + 48 * 3600);
    expect(ts.routes).toStrictEqual(v1.routes);
    expect(ts.plans).toStrictEqual(v1.plans);
  });
});

describe('parité avec la v1 sur 600 jeux aléatoires', () => {
  it('routes et plans identiques', () => {
    let avecRoutes = 0, avecPlans = 0;
    for (let g = 1; g <= 600; g++) {
      const { data, hist, s } = jeuAleatoire(g);
      const { v1, ts, nb } = deuxCalculs(data, s, hist);
      expect(ts.routes, 'graine ' + g).toStrictEqual(v1.routes);
      expect(ts.plans, 'graine ' + g).toStrictEqual(v1.plans);
      if (nb) avecRoutes++;
      if (ts.plans.length) avecPlans++;
    }
    expect(avecRoutes).toBeGreaterThan(150);
    expect(avecPlans).toBeGreaterThan(30);
  });
});

describe('parité des fonctions élémentaires', () => {
  const ref = makeReference(null, reglages(), {});
  const T = [...TERMINAUX, GATEWAY];

  it('fresh, sane, estimate', () => {
    for (const h of [0, 3, 6, 6.5, 24, 100, 1000]) expect(port.fresh(h)).toBe(ref.fresh(h));
    for (const v of [-1, 0, 1, 199999, 200000, 5e6, null, undefined]) expect(port.sane(v)).toBe(ref.sane(v));
    for (const [l, a, h] of [[100, 50, 0], [100, 0, 30], [0, 400, 80], [300000, 20, 10], [null, null, 1], [80, 200, 12]] as const)
      expect(port.estimate(l, a, h)).toBe(ref.estimate(l, a, h));
  });

  it('isGate, riskOf, kind, allowed, handleMin', () => {
    for (const t of T) {
      expect(port.isGate(t)).toBe(ref.isGate(t));
      expect(port.riskOf(t)).toBe(ref.riskOf(t));
      expect(port.kind(t)).toBe(ref.kind(t));
      expect(port.handleMin(t)).toBe(ref.handleMin(t));
      for (const zone of [0, 1, 2]) for (const gate of [true, false]) for (const auto of [true, false]) {
        const s = { zone, gate, auto };
        expect(port.allowed(t, s)).toBe(ref.allowed(t, s));
      }
    }
    expect(port.allowed(undefined, reglages())).toBe(ref.allowed(undefined, reglages()));
  });

  it('dist et travelMin (quantum moyen, wiki, mesuré)', () => {
    for (const over of [{}, { qspeed: 17, spool: 4 }, { qn: 2, qeff: 9.5 }]) {
      const s = reglages(over);
      const r = makeReference(null, s, {});
      for (const a of T) for (const b of T) {
        expect(port.dist(a, b)).toStrictEqual(r.dist(a, b));
        expect(port.travelMin(a, b, s)).toStrictEqual(r.travelMin(a, b));
      }
    }
  });

  it('sizesOf, boxPlan, loadMin', () => {
    for (const str of ['', null, undefined, '1,2,4', '32,abc,0,8']) expect(port.sizesOf(str)).toStrictEqual(ref.sizesOf(str));
    for (const qty of [0, 7, 46.9, 288, 1000])
      for (const [a, b] of [['1,2,4,8,16,24,32', '8,16,24,32'], ['2,4', '1'], ['', '24'], ['16', '']])
        for (const maxbox of [0, 8, 32]) {
          const s = reglages({ maxbox });
          const p1 = port.boxPlan(qty, { container_sizes: a }, { container_sizes: b }, T[1], T[2], s);
          expect(p1).toStrictEqual(ref.boxPlan(qty, { container_sizes: a }, { container_sizes: b }, T[1], T[2], s));
          if (p1) for (const t of T) for (const sel of [true, false]) expect(port.loadMin(t, p1, sel)).toBe(ref.loadMin(t, p1, sel));
        }
  });

  it('effBudget, priceStats, prudSell, prudBuy', () => {
    for (const [budget, wallet] of [[0, 0], [1e6, 0], [1e6, 2e5], [1e5, 2e6], [0, 5e4]] as const)
      expect(port.effBudget({ budget, wallet })).toBe(ref.effBudget({ budget, wallet }));
    const hist = historique();
    const r = makeReference(null, reglages(), hist);
    const lignes = marche().prices;
    for (const row of lignes)
      for (const kpos of [undefined, null, 0.1, 0.5, 1]) {
        const s = { kpos };
        for (const side of ['buy', 'sell'] as const)
          expect(port.priceStats(row.id_terminal, row.id_commodity, row, side, hist)).toStrictEqual(r.priceStats(row.id_terminal, row.id_commodity, row, side));
        expect(port.prudSell(row, row.id_commodity, s, hist)).toStrictEqual(r.prudSell(row, row.id_commodity, s));
        expect(port.prudBuy(row, row.id_commodity, s, hist)).toStrictEqual(r.prudBuy(row, row.id_commodity, s));
      }
  });

  it('histFor et sellHistFor (péremption à 24 h)', () => {
    const hist = historique();
    const r = makeReference(null, reglages(), hist);
    for (const k of [...Object.keys(hist), '9|9']) {
      const [t, c] = k.split('|').map(Number);
      expect(port.histFor(hist, t, c, NOW_MS)).toStrictEqual(r.histFor(t, c));
      expect(port.sellHistFor(hist, t, c, NOW_MS)).toStrictEqual(r.sellHistFor(t, c));
    }
  });

  it('envOf sur tous les lieux connus et un lieu inconnu', () => {
    for (const nom of [...Object.keys(port.ENV).map((k) => k[0].toUpperCase() + k.slice(1) + ' (lune)'), 'microTech (planète)', 'Pyro IV'])
      expect(port.envOf(nom)).toStrictEqual(ref.envOf(nom));
  });

  it('tables et constantes identiques', () => {
    expect(port.DIST).toStrictEqual(ref.DIST);
    expect(port.ENV).toStrictEqual(ref.ENV);
    expect(port.UEE).toBe(ref.UEE);
    expect(port.QSPEED).toBe(ref.QSPEED);
    expect(port.ARRIVE).toStrictEqual(ref.ARRIVE);
    expect(port.DEPART).toStrictEqual(ref.DEPART);
    expect(port.HMAX).toBe(ref.HMAX);
    expect(port.HFRESH).toBe(ref.HFRESH);
  });
});
