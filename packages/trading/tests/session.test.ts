/*
 * La session de commerce : suite de routes pour un temps de jeu, départs proposés par goût du risque,
 * et avancée de la route prise. Routes et distances inventées, construites pour que la bonne réponse soit évidente.
 */
import { describe, expect, it } from 'vitest';
import {
  applyStockSeen, boughtOut, computeRoutes, forecastOf, mergeLots, minutesLeft, outcomeOf, sellStops, reviewForecasts, planSession, readingLife, topUps, replay, routeKey, routeProgress, routesFor, samePlace, sessionAfter, sessionOffers, stockKeys,
  type DistanceTable, type Route, type TradeEvent, type UexTerminal,
} from '../src/index';
import { NOW_MS, NOW_SEC, marche, reglages } from './jeux';

const UEE = 'United Empire of Earth';
const lieu = (id: number, nom: string): UexTerminal => ({ id, id_orbit: id, nickname: nom, orbit_name: nom, star_system_name: 'Stanton', faction_name: UEE, city_name: null, space_station_name: nom, max_container_size: 32, is_auto_load: 1, is_available_live: 1 });
// Quatre stations : A, B et C proches les unes des autres, D au bout du système.
const A = lieu(1, 'Alpha'), B = lieu(2, 'Bravo'), C = lieu(3, 'Charlie'), D = lieu(4, 'Delta');
const distances: DistanceTable = { '1-2': 12, '1-3': 12, '2-3': 12, '1-4': 240, '2-4': 240, '3-4': 240 };
const s = reglages({ qspeed: 12, spool: 0 });

let n = 100;
/** Une route inventée : `exp` aUEC attendus pour `core` minutes de l'achat à la vente. */
const route = (tb: UexTerminal, tv: UexTerminal, exp: number, core: number, plus: Partial<Route> = {}): Route => ({
  cid: n++, name: `Produit ${n}`, tb, tv, exp, core, minutes: core, tApp: 0, tLoad: 4, tLeg: core - 8, tUnload: 4, conf: 0.8, risk: 0, invest: 100_000, qty: 288, qE: 288,
  eph: exp / (core / 60), ...plus,
} as Route);
const noms = (legs: Route[]) => legs.map((l) => `${l.tb.nickname}>${l.tv.nickname}`).join(' ');

describe('planSession', () => {
  // Le gros lot mène à Delta, d'où rien ne repart ; le lot plus modeste mène à Bravo, d'où la boucle continue.
  const impasse = route(A, D, 300_000, 35), boucle1 = route(A, B, 220_000, 25), boucle2 = route(B, C, 200_000, 25), boucle3 = route(C, A, 200_000, 25);
  const toutes = [impasse, boucle1, boucle2, boucle3];

  it('avec du temps devant soi, préfère la route qui mène à la suivante plutôt que le gros lot sans suite', () => {
    const plan = planSession(toutes, s, { minutes: 120, from: A, distances })!;
    expect(noms(plan.legs).startsWith('Alpha>Bravo Bravo>Charlie Charlie>Alpha')).toBe(true);
    expect(plan.p).toBeGreaterThan(impasse.exp);
  });
  it('sans temps pour une suite, prend simplement ce qui paie le plus', () => {
    const plan = planSession(toutes, s, { minutes: 40, from: A, distances })!;
    expect(noms(plan.legs)).toBe('Alpha>Delta');
  });
  it('tient dans le temps de jeu et ne compte jamais deux fois le même stock', () => {
    for (const minutes of [30, 60, 90, 180, 240]) {
      const plan = planSession(toutes, s, { minutes, from: A, distances });
      if (!plan) continue;
      expect(plan.t).toBeLessThanOrEqual(minutes * 1.1 + 1e-9);
      const cles = plan.legs.flatMap(stockKeys);
      expect(new Set(cles).size).toBe(cles.length);
      expect(plan.gaps).toHaveLength(plan.legs.length);
      expect(plan.p).toBeCloseTo(plan.legs.reduce((a, l) => a + l.exp, 0), 6);
    }
  });
  it('rend null quand aucun trajet ne tient dans le temps', () => {
    expect(planSession(toutes, s, { minutes: 10, from: A, distances })).toBeNull();
    expect(planSession([], s, { minutes: 120, from: A, distances })).toBeNull();
  });
  it('compte le trajet à vide vers le premier départ', () => {
    const plan = planSession([boucle2], s, { minutes: 120, from: A, distances })!;
    expect(plan.gaps[0]).toBeGreaterThan(0);
    expect(plan.t).toBeCloseTo(plan.gaps[0] + boucle2.core, 6);
  });
  it('garde le temps de rentrer au lieu de fin choisi', () => {
    const libre = planSession(toutes, s, { minutes: 80, from: A, distances })!;
    const rentre = planSession(toutes, s, { minutes: 80, from: A, end: A, distances })!;
    expect(rentre.t + rentre.home).toBeLessThanOrEqual(80 * 1.1);
    expect(rentre.legs.at(-1)!.tv.id === A.id || rentre.home > 0).toBe(true);
    expect(libre.p).toBeGreaterThanOrEqual(rentre.p);
    // Delta est trop loin pour en revenir à temps.
    expect(rentre.legs.some((l) => l.tv.id === D.id)).toBe(false);
  });
  it('laisse de côté les stocks déjà consommés et les premiers trajets écartés', () => {
    const sans = planSession(toutes, s, { minutes: 120, from: A, distances, used: stockKeys(boucle1) })!;
    expect(sans.legs).not.toContain(boucle1);
    const autre = planSession(toutes, s, { minutes: 120, from: A, distances, notFirst: [routeKey(boucle1)] })!;
    expect(autre.legs[0]).not.toBe(boucle1);
  });
  it('ne modifie ni les routes ni les options', () => {
    const avant = JSON.stringify(toutes.map((r) => [r.cid, r.exp, r.core])), used = new Set<string>();
    planSession(toutes, s, { minutes: 180, from: A, distances, used });
    expect(JSON.stringify(toutes.map((r) => [r.cid, r.exp, r.core]))).toBe(avant);
    expect(used.size).toBe(0);
  });
  it('reste rapide sur un vrai volume de routes', () => {
    const lieux = Array.from({ length: 40 }, (_, i) => lieu(10 + i, `L${i}`));
    const grand: Route[] = [];
    for (let i = 0; i < 600; i++) grand.push(route(lieux[(i * 7) % 40], lieux[(i * 13 + 5) % 40], 50_000 + ((i * 7919) % 250_000), 18 + (i % 25)));
    const debut = Date.now();
    const plan = planSession(grand.filter((r) => r.tb.id !== r.tv.id), s, { minutes: 240, from: lieux[0] })!;
    expect(plan.legs.length).toBeGreaterThan(2);
    expect(Date.now() - debut).toBeLessThan(1500);
  });
});

describe('goûts du risque', () => {
  const sure = route(A, B, 100_000, 25, { conf: 0.9 }), moyenne = route(A, C, 160_000, 25, { conf: 0.55 }), osee = route(A, B, 260_000, 25, { conf: 0.35 }), pyro = route(A, C, 400_000, 25, { conf: 0.9, risk: 2 });
  const toutes = [sure, moyenne, osee, pyro];
  it('chaque profil n’accepte que ses routes', () => {
    expect(routesFor(toutes, 'sur')).toEqual([sure]);
    expect(routesFor(toutes, 'equilibre')).toEqual([sure, moyenne]);
    expect(routesFor(toutes, 'gain')).toEqual(toutes);
  });
  it('propose un départ différent par profil', () => {
    const offres = sessionOffers(toutes, s, { minutes: 30, from: A, distances });
    expect(offres.map((o) => o.profile)).toEqual(['sur', 'equilibre', 'gain']);
    expect(offres.map((o) => o.plan.legs[0])).toEqual([sure, moyenne, pyro]);
    expect(new Set(offres.map((o) => routeKey(o.plan.legs[0]))).size).toBe(3);
  });
  it('n’invente pas de proposition quand il n’y a qu’une route', () => {
    expect(sessionOffers([sure], s, { minutes: 30, from: A, distances })).toHaveLength(1);
  });
});

describe('sessionAfter', () => {
  it('garde la route choisie en tête et déplie la suite depuis son arrivée', () => {
    const choisie = route(A, B, 50_000, 25, { conf: 0.2 }), suite = route(B, C, 200_000, 25), retour = route(B, A, 90_000, 25);
    const plan = sessionAfter(choisie, [choisie, suite, retour], s, { minutes: 60, distances });
    expect(plan.legs[0]).toBe(choisie);
    expect(plan.legs[1]).toBe(suite);
    expect(plan.p).toBe(250_000);
    expect(plan.conf).toBe(0.2);
    const seule = sessionAfter(choisie, [choisie, suite], s, { minutes: 30, distances });
    expect(seule.legs).toEqual([choisie]);
  });
});

describe('avec le calcul des routes', () => {
  it('déplie une suite depuis un vrai résultat de computeRoutes', () => {
    const data = marche(), r = reglages({ pos: '1' });
    const rs = computeRoutes(data, r, NOW_SEC);
    const plan = planSession(rs.all, r, { minutes: 180, from: data.terms.get(1), profile: 'gain' });
    expect(plan).not.toBeNull();
    expect(plan!.legs.every((l) => rs.all.includes(l))).toBe(true);
  });
  it('la réserve se retire du solde et les exclusions retirent marchandises et terminaux', () => {
    const data = marche();
    const plein = computeRoutes(data, reglages({ wallet: 500_000, budget: 0 }), NOW_SEC);
    const reserve = computeRoutes(data, reglages({ wallet: 500_000, budget: 0, reserve: 400_000 }), NOW_SEC);
    expect(Math.max(...reserve.all.map((x) => x.invest))).toBeLessThanOrEqual(100_000);
    expect(Math.max(...plein.all.map((x) => x.invest))).toBeGreaterThan(100_000);
    const sansAgricium = computeRoutes(data, reglages({ avoidC: [10] }), NOW_SEC);
    expect(sansAgricium.all.some((x) => x.cid === 10)).toBe(false);
    const sansBaijini = computeRoutes(data, reglages({ avoidT: [2] }), NOW_SEC);
    expect(sansBaijini.all.some((x) => x.tb.id === 2 || x.tv.id === 2)).toBe(false);
  });
});

describe('routeProgress', () => {
  const data = marche(), AGRICIUM = 'aaaaaaaa-0000-0000-0000-000000000010';
  const MIN = 60_000, t0 = NOW_MS - 3600_000;
  let id = 1;
  const ev = (min: number, genre: string, donnees: Record<string, unknown>): TradeEvent => ({ id: id++, ts_ms: t0 + min * MIN, genre, donnees });
  const jeu = [
    ev(0, 'lieu_inventaire', { code: 'Stanton3_Area18' }),
    ev(2, 'achat_marchandise', { boutique: 'TDD', total: 250_000, guid: AGRICIUM, quantite_scu: 100 }),
    ev(28, 'lieu_inventaire', { code: 'RR_ARC_LEO' }),
    ev(30, 'vente_marchandise', { boutique: 'Admin', montant: 174_000, guid: AGRICIUM, quantite_scu: 60 }),
    ev(31, 'vente_marchandise', { boutique: 'Admin', montant: 116_000, guid: AGRICIUM, quantite_scu: 40 }),
  ];
  const prise = { cid: 10, tb: 1, tv: 2, at: t0 - MIN };
  const a = (jusqua: number, ici: number | null) => routeProgress(prise, replay(jeu.slice(0, jusqua), data, { [AGRICIUM]: 'Agricium' }), ici ? data.terms.get(ici)! : null, data.terms);

  it('suit les étapes : rejoindre, charger, livrer, vendre, faite', () => {
    expect(a(0, 3).phase).toBe('rejoindre');
    expect(a(1, 1).phase).toBe('charger');
    expect(a(2, 1)).toMatchObject({ phase: 'livrer', left: 100, sold: 0 });
    expect(a(3, 2).phase).toBe('vendre');
    expect(a(4, 2)).toMatchObject({ phase: 'vendre', left: 40, sold: 60 });
    expect(a(5, 2)).toMatchObject({ phase: 'faite', left: 0, sold: 100, profit: 40_000, soldTid: 2 });
  });
  it('compte une cargaison achetée avant de prendre la route, pas une vente d’avant', () => {
    const tard = { ...prise, at: t0 + 10 * MIN };
    expect(routeProgress(tard, replay(jeu.slice(0, 2), data, { [AGRICIUM]: 'Agricium' }), null, data.terms).phase).toBe('livrer');
    const apres = { ...prise, at: t0 + 40 * MIN };
    expect(routeProgress(apres, replay(jeu, data, { [AGRICIUM]: 'Agricium' }), data.terms.get(2)!, data.terms)).toMatchObject({ phase: 'rejoindre', sold: 0 });
  });
  it('reconnaît deux terminaux du même lieu et le temps qu’il reste par étape', () => {
    expect(samePlace({ ...A, id: 90, space_station_name: 'Alpha' }, A)).toBe(true);
    expect(samePlace(A, B)).toBe(false);
    expect(samePlace(null, A)).toBe(false);
    const r = { tApp: 5, tLoad: 4, tLeg: 12, tUnload: 3 };
    expect([minutesLeft(r, 'rejoindre'), minutesLeft(r, 'charger'), minutesLeft(r, 'livrer'), minutesLeft(r, 'vendre'), minutesLeft(r, 'faite')]).toEqual([24, 19, 15, 3, 0]);
  });
});

describe('ce que le joueur voit lui-même', () => {
  const AGRICIUM = 'aaaaaaaa-0000-0000-0000-000000000010';
  it('le lieu vu par l’app au moment de l’achat passe avant le dernier inventaire ouvert', () => {
    const data = marche();
    const jeu: TradeEvent[] = [
      { id: 1, ts_ms: NOW_MS - 600_000, genre: 'lieu_inventaire', donnees: { code: 'TheCollectorAsteroid_Stanton4' } },
      { id: 2, ts_ms: NOW_MS - 300_000, genre: 'achat_marchandise', donnees: { total: 250_000, guid: AGRICIUM, quantite_scu: 100 } },
    ];
    const sans = replay(jeu, data, { [AGRICIUM]: 'Agricium' });
    expect(sans.purchases[0]).toMatchObject({ tid: null, where: 'TheCollectorAsteroid_Stanton4' });
    const avec = replay(jeu, data, { [AGRICIUM]: 'Agricium' }, { places: { 2: 1 } });
    expect(avec.purchases[0]).toMatchObject({ tid: 1, where: 'Area18 TDD' });
    expect(avec.cargo[0]).toMatchObject({ tid: 1, tname: 'Area18 TDD' });
  });
  it('un achat qui ne remplit pas la place libre dit que le stock est vidé', () => {
    expect(boughtOut({ qty: 160, usedBefore: 0, tid: 1, cid: 10 }, 288)).toBe(true);
    expect(boughtOut({ qty: 288, usedBefore: 0, tid: 1, cid: 10 }, 288)).toBe(false);
    expect(boughtOut({ qty: 120, usedBefore: 168, tid: 1, cid: 10 }, 288)).toBe(false);
    expect(boughtOut({ qty: 160, usedBefore: 0, tid: null, cid: 10 }, 288)).toBe(false);
  });
  it('un stock vidé par le joueur sort des routes et des compléments, jusqu’au prochain relevé UEX', () => {
    const data = marche(), r = reglages({ pos: '1' });
    expect(computeRoutes(data, r, NOW_SEC).all.some((x) => x.cid === 10 && x.tb.id === 1)).toBe(true);
    const vu = applyStockSeen(data, [{ tid: 1, cid: 10, t: NOW_MS - 60_000 }]);
    expect(vu).not.toBe(data);
    expect(data.prices.find((p) => p.id_terminal === 1 && p.id_commodity === 10)!.scu_buy).toBe(900);
    expect(computeRoutes(vu, r, NOW_SEC).all.some((x) => x.cid === 10 && x.tb.id === 1)).toBe(false);
    expect(topUps(200, data.terms.get(2)!, vu, r, NOW_SEC).some((x) => x.name === 'Agricium' && x.tb.id === 1)).toBe(false);
    // Un relevé UEX plus récent que l'achat reprend la main.
    expect(applyStockSeen(data, [{ tid: 1, cid: 10, t: NOW_MS - 5 * 3600_000 }])).toBe(data);
    expect(applyStockSeen(data, [])).toBe(data);
  });
  it('un relevé récent pèse moins quand l’historique montre un stock instable', () => {
    expect(readingLife(0.42, {})).toBe(6);
    expect(readingLife(0.42, { stockModel: 2 })).toBeCloseTo(1.06, 2);
    expect(readingLife(0.95, { stockModel: 2 })).toBeCloseTo(5.415, 3);
    expect(readingLife(0.05, { stockModel: 2 })).toBe(0.75);
    // Le cas vu en jeu : 1 005 SCU relevés il y a une heure, mais 6 relevés sur 10 sous le besoin.
    const data = marche();
    const hist = { '1|10': { at: NOW_MS - 600_000, ps: [], pbs: [2480, 2510, 2550], s: [1005, 900, 400, 300, 30, 20, 10, 0, 0, 50], v: [] } };
    const route = (stockModel?: number) => computeRoutes(data, reglages({ stockModel, budget: 0 }), NOW_SEC, { hist, nowMs: NOW_MS }).all.find((x) => x.cid === 10 && x.tb.id === 1 && x.tv.id === 2)!;
    expect(route(2).pFull!).toBeLessThan(route().pFull! - 0.15);
    expect(route(2).qE).toBeLessThan(route().qE);
  });
});

describe('prévu et obtenu', () => {
  const data = marche(), AGRICIUM = 'aaaaaaaa-0000-0000-0000-000000000010', t0 = NOW_MS - 3600_000, MIN = 60_000;
  const jeu: TradeEvent[] = [
    { id: 1, ts_ms: t0, genre: 'lieu_inventaire', donnees: { code: 'Stanton3_Area18' } },
    { id: 2, ts_ms: t0 + 2 * MIN, genre: 'achat_marchandise', donnees: { total: 400_000, guid: AGRICIUM, quantite_scu: 160 } },
    { id: 3, ts_ms: t0 + 28 * MIN, genre: 'lieu_inventaire', donnees: { code: 'RR_ARC_LEO' } },
    { id: 4, ts_ms: t0 + 32 * MIN, genre: 'vente_marchandise', donnees: { montant: 464_000, guid: AGRICIUM, quantite_scu: 160 } },
  ];
  const suivi = replay(jeu, data, { [AGRICIUM]: 'Agricium' });
  const prevu = { qty: 288, qE: 270, pFull: 0.94, conf: 0.9, pSell: 0.9, stockSeen: 1005, hb: 1, hv: 4, pb: 2500, pvE: 2850, pv: 2900, exp: 95_000, profit: 100_000, core: 25 };

  it('retrouve ce qui a été acheté, vendu, gagné et le temps passé', () => {
    const o = outcomeOf({ cid: 10, tb: 1, tv: 2, at: t0 + MIN }, suivi);
    expect(o).toMatchObject({ bought: 160, paid: 2500, sold: 160, got: 2900, profit: 64_000, minutes: 30, elsewhere: false });
    // Route prise une fois chargé : l'achat du lot vendu compte quand même.
    expect(outcomeOf({ cid: 10, tb: 1, tv: 2, at: t0 + 10 * MIN }, suivi).bought).toBe(160);
    expect(outcomeOf({ cid: 10, tb: 1, tv: 3, at: t0 + MIN }, suivi).elsewhere).toBe(true);
    expect(outcomeOf({ cid: 10, tb: 1, tv: 2, at: t0 + 40 * MIN }, suivi)).toMatchObject({ bought: 0, sold: 0, profit: null, minutes: null });
  });
  it('garde de la route ce que l’écran annonçait', () => {
    const r = computeRoutes(data, reglages(), NOW_SEC).all[0];
    expect(forecastOf(r)).toMatchObject({ qty: r.qty, qE: r.qE, conf: r.conf, exp: r.exp, core: r.core, pb: r.pb });
  });
  it('mesure la qualité des annonces', () => {
    const base = { cid: 10, tb: 1, tv: 2, name: 'Agricium', from: 'A', to: 'B', profile: 'equilibre' as const, auto: false };
    const o = outcomeOf({ cid: 10, tb: 1, tv: 2, at: t0 + MIN }, suivi);
    const bilan = reviewForecasts([
      { ...base, at: 1, forecast: prevu, outcome: o },
      { ...base, at: 2, forecast: { ...prevu, pFull: 0.9 }, outcome: { ...o, bought: 288, sold: 288, profit: 110_000 } },
      { ...base, at: 3, forecast: prevu },
      { ...base, at: 4, forecast: prevu, dropped: true, outcome: { ...o, bought: 0, sold: 0, profit: null, paid: null, got: null, minutes: null } },
    ]);
    expect(bilan.n).toBe(2);
    expect(bilan.stock[2]).toMatchObject({ n: 2, full: 1 });
    expect(bilan.stock[2].announced).toBeCloseTo(0.92, 6);
    expect(bilan.loadVsAim).toBeCloseTo(448 / 576, 6);
    expect(bilan.profit).toBeCloseTo(174_000 / 190_000, 6);
    expect(bilan.paid).toBe(1);
    expect(bilan.minutes).toBeCloseTo(30 / 25, 6);
    expect(reviewForecasts([])).toMatchObject({ n: 0, profit: null });
  });
});

describe('vendre une soute mêlée', () => {
  it('réunit les lots d’une même marchandise et juge les arrêts sur toute la soute', () => {
    const data = marche(), r = reglages({ pos: '3' });
    const lot = (id: number, cid: number, name: string, qty: number, unit: number) => ({ id, t: NOW_MS, guid: 'g' + cid, cid, name, qty, unit, total: qty * unit, tid: 3, tname: 'Shubin SAL-2' });
    const soute = [lot(1, 10, 'Agricium', 100, 2400), lot(2, 11, 'Quartz', 112, 300), lot(3, 11, 'Quartz', 8, 300)];
    expect(mergeLots(soute).map((l) => [l.name, l.qty])).toEqual([['Agricium', 100], ['Quartz', 120]]);
    const arrets = sellStops(soute, data, r, NOW_SEC);
    // Baijini Point prend l'Agricium et le Quartz : un seul arrêt pour tout.
    expect(arrets[0].tv.nickname).toBe('Baijini Point');
    expect(arrets[0]).toMatchObject({ q: 220, total: 220, rest: [] });
    expect(arrets[0].profit).toBeCloseTo(arrets[0].lots.reduce((a, l) => a + l.profit, 0), 6);
    // Area18 ne prend que le Quartz : l'Agricium reste en soute.
    const area = arrets.find((a) => a.tv.nickname === 'Area18 TDD')!;
    expect(area.rest).toEqual(['Agricium']);
    expect(sellStops([], data, r, NOW_SEC)).toEqual([]);
  });
});
