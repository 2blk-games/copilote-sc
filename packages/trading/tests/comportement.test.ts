/*
 * Comportement attendu du calcul, indépendamment de la v1 : filtres, pureté, contexte explicite.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, computePlans, computeRoutes, defaultSettings, dist, travelMin } from '../src/index';
import { NOW_MS, NOW_SEC, TERMINAUX, historique, marche, reglages } from './jeux';

describe('computeRoutes', () => {
  it('ignore les marchandises illégales et Pyro tant que la zone ne l’autorise pas', () => {
    const rs = computeRoutes(marche(), reglages(), NOW_SEC);
    expect(rs.all.length).toBeGreaterThan(0);
    expect(rs.all.some((r) => r.name === 'WiDoW')).toBe(false);
    expect(rs.all.some((r) => r.tv.star_system_name === 'Pyro')).toBe(false);
    const pyro = computeRoutes(marche(), reglages({ zone: 2, riskcap: 1e9 }), NOW_SEC);
    expect(pyro.all.some((r) => r.tv.star_system_name === 'Pyro' && r.risk === 2)).toBe(true);
  });

  it('une route par couple (produit, terminal d’achat), les autres acheteurs en alternatives', () => {
    const rs = computeRoutes(marche(), reglages({ hidelow: false }), NOW_SEC);
    const cles = rs.map((r) => r.cid + '|' + r.tb.id);
    expect(new Set(cles).size).toBe(cles.length);
    for (const r of rs) {
      expect(Array.isArray(r.alts)).toBe(true);
      expect(r.eph).toBeCloseTo(r.exp / (r.minutes / 60));
    }
  });

  it('ne modifie pas les données d’entrée', () => {
    const data = marche(), hist = historique(), s = reglages({ pos: '1' });
    const avant = JSON.stringify({ p: data.prices, t: [...data.terms], c: [...data.comms], hist, s });
    const rs = computeRoutes(data, s, NOW_SEC, { hist });
    computePlans(rs, s, data.terms);
    expect(JSON.stringify({ p: data.prices, t: [...data.terms], c: [...data.comms], hist, s })).toBe(avant);
  });

  it('l’heure de péremption de l’historique vient du contexte, pas de l’horloge', () => {
    const hist = historique();
    const a = computeRoutes(marche(), reglages(), NOW_SEC, { hist, nowMs: NOW_MS });
    const b = computeRoutes(marche(), reglages(), NOW_SEC, { hist }); // nowMs par défaut = nowSec × 1000
    expect(b.all.map((r) => r.conf)).toStrictEqual(a.all.map((r) => r.conf));
    // historique tout entier périmé : même résultat que sans historique
    const vieux = computeRoutes(marche(), reglages(), NOW_SEC, { hist, nowMs: NOW_MS + 48 * 3600e3 });
    const sans = computeRoutes(marche(), reglages(), NOW_SEC, { hist: Object.fromEntries(Object.entries(hist).map(([k, v]) => [k, { ...v, s: [], v: [] }])) });
    expect(vieux.all.map((r) => r.hN)).toStrictEqual(sans.all.map((r) => r.hN));
  });

  it('table de distances injectable', () => {
    const [a, b] = TERMINAUX;
    expect(dist(a, b)).toStrictEqual({ gm: 42, known: true });
    expect(dist(a, b, {})).toStrictEqual({ gm: 45, known: false });
    expect(dist(a, b, { '4-59': 10 })).toStrictEqual({ gm: 10, known: true });
    expect(travelMin(a, b, reglages(), { '4-59': 0 }).min).toBeLessThan(travelMin(a, b, reglages()).min);
  });
});

describe('computePlans', () => {
  it('au plus 5 plans de 2 ou 3 trajets, triés par profit horaire', () => {
    const data = marche(), s = reglages({ hidelow: false, zone: 2, riskcap: 1e9 });
    const ps = computePlans(computeRoutes(data, s, NOW_SEC, { hist: historique() }), s, data.terms);
    expect(ps.length).toBeGreaterThan(0);
    expect(ps.length).toBeLessThanOrEqual(5);
    for (const p of ps) {
      expect(p.legs.length).toBeGreaterThanOrEqual(2);
      expect(p.legs.length).toBeLessThanOrEqual(3);
      expect(p.gaps.length).toBe(p.legs.length);
    }
    for (let i = 1; i < ps.length; i++) expect(ps[i - 1].p / ps[i - 1].t).toBeGreaterThanOrEqual(ps[i].p / ps[i].t);
  });

  it('liste vide sans routes', () => {
    expect(computePlans(Object.assign([], { all: [] }), reglages())).toStrictEqual([]);
  });
});

describe('réglages par défaut', () => {
  it('reprennent ceux de la v1 et sont figés', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ maxbox: 32, ktime: 1, cap: 288, budget: 1000000, zone: 0, riskcap: 100000, gate: true, hidelow: true });
    expect(Object.isFrozen(DEFAULT_SETTINGS)).toBe(true);
    const s = defaultSettings({ cap: 96 });
    expect(s.cap).toBe(96);
    expect(DEFAULT_SETTINGS.cap).toBe(288);
  });
});
