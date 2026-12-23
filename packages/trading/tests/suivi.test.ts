/*
 * Suivi du commerce rejoué depuis le journal : soute, ventes, refus, calibrage, où vendre, bilan.
 * Événements construits à la main, à la forme de ceux de crates/gamelog (valeurs inventées).
 */
import { describe, expect, it } from 'vitest';
import {
  calibrate, commodityFromGuid, computeRoutes, confLevel, detectShip, followUp, forecastSale, nextFrom, pastOf, pricePosition, quantumSpeed,
  rankRoutes, replay, saleRecords, sellOptions, summarize, terminalFromCode, terminalFromPlace, topUps, tripsOf, type Ship, type TradeEvent,
} from '../src/index';
import { NOW_MS, NOW_SEC, marche, reglages } from './jeux';

const AGRICIUM = 'aaaaaaaa-0000-0000-0000-000000000010', QUARTZ = 'bbbbbbbb-0000-0000-0000-000000000011';
const NOMS = { [AGRICIUM]: 'Agricium', [QUARTZ]: 'Quartz' };
const MIN = 60_000;
let suivant = 1;
const ev = (min: number, genre: string, donnees: Record<string, unknown> = {}): TradeEvent => ({ id: suivant++, ts_ms: NOW_MS - 10 * 3600_000 + min * MIN, genre, donnees });
const lieu = (min: number, code: string) => ev(min, 'lieu_inventaire', { code });
const achat = (min: number, guid: string, scu: number, total: number) => ev(min, 'achat_marchandise', { boutique: 'TDD', total, guid: guid.toUpperCase(), quantite_scu: scu });
const vente = (min: number, guid: string, scu: number, montant: number) => ev(min, 'vente_marchandise', { boutique: 'Admin', montant, guid, quantite_scu: scu });

/** Un trajet complet : 100 SCU d'Agricium d'Area18 à Baijini Point, vendus 30 minutes après l'achat. */
const trajet = (debut = 0) => [lieu(debut, 'Stanton3_Area18'), achat(debut + 1, AGRICIUM, 100, 250_000), lieu(debut + 28, 'RR_ARC_LEO'), vente(debut + 31, AGRICIUM, 100, 290_000)];

describe('lieux, marchandises et vaisseaux reconnus', () => {
  const data = marche();
  it('retrouve le terminal d’un code de lieu du jeu', () => {
    expect(terminalFromCode(data, 'RR_ARC_LEO')?.nickname).toBe('Baijini Point');
    expect(terminalFromCode(data, 'Stanton3_Area18')?.nickname).toBe('Area18 TDD');
    expect(terminalFromCode(data, 'Stanton2b_Shubin_SAL2')?.nickname).toBe('Shubin SAL-2');
    expect(terminalFromCode(data, 'XYZ')).toBeNull();
    expect(terminalFromCode(null, 'RR_ARC_LEO')).toBeNull();
  });
  it('retrouve le terminal du lieu donné par la télémétrie, sans confondre une planète avec un terminal', () => {
    expect(terminalFromPlace(data, ['Stanton', 'ArcCorp', 'Area18'])?.nickname).toBe('Area18 TDD');
    expect(terminalFromPlace(data, ['Stanton', 'ArcCorp', 'Baijini Point'])?.nickname).toBe('Baijini Point');
    expect(terminalFromPlace(data, ['Stanton', 'ArcCorp'])).toBeNull();
    expect(terminalFromPlace(data, ['RR_ARC_LEO'])?.nickname).toBe('Baijini Point');
    expect(terminalFromPlace(data, [])).toBeNull();
  });
  it('nomme une marchandise par son identifiant, sinon par son prix au terminal', () => {
    expect(commodityFromGuid(data, NOMS, AGRICIUM.toUpperCase(), 0, null)?.name).toBe('Agricium');
    expect(commodityFromGuid(data, {}, 'inconnu', 2510, data.terms.get(1)!)?.name).toBe('Agricium');
    expect(commodityFromGuid(data, {}, 'inconnu', 9999, data.terms.get(1)!)).toBeNull();
  });
  it('reconnaît le vaisseau piloté dans la liste', () => {
    const flotte: Ship[] = [{ id: 1, name: 'RSI Hermes', q: 'Hermes', scu: 288, sizes: '1,2,4,8,16,32' }, { id: 2, name: 'Drake Cutlass Black', q: 'Cutlass Black', scu: 46, sizes: '1,2,4,8' }];
    expect(detectShip(flotte, 'RSI_Hermes')?.id).toBe(1);
    expect(detectShip(flotte, 'RSI Hermes')?.id).toBe(1);
    expect(detectShip(flotte, 'DRAK_Cutlass_Black')?.id).toBe(2);
    expect(detectShip(flotte, 'MISC_Prospector')).toBeNull();
  });
});

describe('replay', () => {
  const data = marche();
  it('suit un trajet : la soute se remplit à l’achat et se vide à la vente, avec le profit réel', () => {
    const [l1, a, l2, v] = trajet();
    const charge = replay([l1, a], data, NOMS);
    expect(charge.cargo).toHaveLength(1);
    expect(charge.cargo[0]).toMatchObject({ name: 'Agricium', qty: 100, unit: 2500, tname: 'Area18 TDD' });
    expect(charge.loc?.nickname).toBe('Area18 TDD');
    const fini = replay([v, l2, a, l1], data, NOMS); // l'ordre d'arrivée ne compte pas
    expect(fini.cargo).toHaveLength(0);
    expect(fini.sales[0]).toMatchObject({ name: 'Agricium', qty: 100, profit: 40_000, cost: 250_000, from: 'Area18 TDD', where: 'Baijini Point', sellUnit: 2900 });
    expect(fini.loc?.nickname).toBe('Baijini Point');
  });
  it('vend le plus ancien lot d’abord et laisse le reste en soute', () => {
    const tr = replay([lieu(0, 'Stanton3_Area18'), achat(1, AGRICIUM, 60, 150_000), achat(2, AGRICIUM, 60, 156_000), lieu(30, 'RR_ARC_LEO'), vente(31, AGRICIUM, 90, 261_000)], data, NOMS);
    expect(tr.cargo).toHaveLength(1);
    expect(tr.cargo[0].qty).toBeCloseTo(30);
    expect(tr.sales[0].cost).toBeCloseTo(60 * 2500 + 30 * 2600);
    expect(tr.purchases[1].usedBefore).toBe(60);
  });
  it('ne devine pas le profit d’une vente dont l’achat n’a pas été vu', () => {
    const tr = replay([lieu(0, 'RR_ARC_LEO'), vente(1, QUARTZ, 50, 20_000)], data, NOMS);
    expect(tr.sales[0]).toMatchObject({ name: 'Quartz', profit: null, cost: null });
    const partiel = replay([lieu(0, 'Stanton3_Area18'), achat(1, AGRICIUM, 40, 100_000), vente(20, AGRICIUM, 100, 290_000)], data, NOMS);
    expect(partiel.sales[0].profit).toBeNull();
    expect(partiel.sales[0].cost).toBe(100_000);
  });
  it('annule la transaction que le jeu refuse dans les secondes qui suivent', () => {
    const [l1, a, l2, v] = trajet();
    const achatRefuse = replay([l1, a, ev(1.05, 'transaction_refusee')], data, NOMS);
    expect(achatRefuse.cargo).toHaveLength(0);
    expect(achatRefuse.purchases).toHaveLength(0);
    expect(achatRefuse.refusals).toBe(1);
    const venteRefusee = replay([l1, a, l2, v, ev(31.05, 'transaction_refusee')], data, NOMS);
    expect(venteRefusee.sales).toHaveLength(0);
    expect(venteRefusee.cargo[0].qty).toBe(100);
    const tropTard = replay([l1, a, ev(5, 'transaction_refusee')], data, NOMS);
    expect(tropTard.cargo).toHaveLength(1);
    expect(tropTard.refusals).toBe(0);
  });
  it('oublie la soute d’avant « ma soute est vide », sans perdre l’achat du carnet', () => {
    const [l1, a] = trajet();
    const tr = replay([l1, a], data, NOMS, { clearedAt: a.ts_ms + 1 });
    expect(tr.cargo).toHaveLength(0);
    expect(tr.purchases).toHaveLength(1);
  });
  it('ne plante pas sans données de marché', () => {
    const tr = replay(trajet(), null, {});
    expect(tr.sales[0]).toMatchObject({ name: 'Marchandise inconnue', profit: 40_000, where: 'RR_ARC_LEO' });
  });
});

describe('calibrage', () => {
  const data = marche();
  it('mesure la vitesse quantum sur les sauts du vaisseau piloté', () => {
    const saut = (min: number, duree: number, vaisseau: string) => [
      ev(min, 'quantum_route', { vaisseau, depart: 'ArcCorp', destination_id: 'OOC_Stanton_2b_Daymar' }),
      ev(min + duree, 'quantum_arrivee', { vaisseau }),
    ];
    const tr = replay([...saut(0, 2.5, 'RSI_Hermes'), ...saut(10, 1.5, 'DRAK_Cutlass_Black'), ...saut(20, 2.5, 'RSI_Hermes')], data, NOMS);
    expect(tr.jumps).toHaveLength(3);
    expect(tr.jumps[0].gm).toBe(23);
    expect(tr.shipClass).toBe('RSI_Hermes');
    const q = quantumSpeed(tr.jumps, tr.shipClass);
    expect(q.qn).toBe(2);
    expect(q.qeff).toBeCloseTo(23 / 2);
    expect(quantumSpeed([], 'RSI_Hermes')).toEqual({ qeff: 0, qn: 0 });
  });
  it('retrouve la distance d’un saut à la destination inconnue grâce au lieu détecté ensuite', () => {
    const tr = replay([
      lieu(0, 'Stanton3_Area18'),
      ev(1, 'quantum_route', { vaisseau: 'RSI_Hermes', depart: 'ArcCorp', destination_id: 'ObjectContainer-0042' }),
      ev(3.5, 'quantum_arrivee', { vaisseau: 'RSI_Hermes' }),
      lieu(9, 'Stanton2b_Shubin_SAL2'),
    ], data, NOMS);
    expect(tr.jumps[0].gm).toBe(23);
  });
  it('apprend le rythme du joueur : durée réelle sur durée calculée', () => {
    const tr = replay(trajet(), data, NOMS), s = reglages();
    const cal = calibrate(tr.sales, data, s), run = cal.runs.get(tr.sales[0].id)!;
    expect(run.realMin).toBeCloseTo(30);
    expect(cal.kn).toBe(1);
    expect(cal.ktime).toBeCloseTo(Math.max(0.5, Math.min(2.5, 30 / run.predMin)));
    // une vente différée de trois heures n'apprend rien
    const lent = replay([lieu(0, 'Stanton3_Area18'), achat(1, AGRICIUM, 100, 250_000), lieu(180, 'RR_ARC_LEO'), vente(181, AGRICIUM, 100, 290_000)], data, NOMS);
    expect(calibrate(lent.sales, data, s)).toMatchObject({ ktime: 1, kn: 0 });
  });
  it('situe un prix de vente réel entre le plus bas et la moyenne relevés', () => {
    expect(pricePosition(2900, [2800, 3000, 3200])).toMatchObject({ pos: 0.5, min: 2800, avg: 3000 });
    expect(pricePosition(2900, [2900, 2900])).toBeNull();
  });
  it('annonce le profit prudent d’une vente aux prix du moment', () => {
    const tr = replay(trajet(), data, NOMS), f = forecastSale(tr.sales[0], data, reglages())!;
    expect(f.pBest).toBe(100 * (2900 - 2500));
    expect(f.pProfit).toBeLessThanOrEqual(f.pBest);
  });
});

describe('en soute : où vendre, avec quoi compléter', () => {
  const data = marche();
  it('classe les acheteurs d’un lot par profit, dans les zones autorisées', () => {
    const lot = { cid: 10, qty: 100, unit: 2500 };
    const stanton = sellOptions(lot, data, reglages({ pos: '1' }), NOW_SEC);
    expect(stanton.map((o) => o.tv.nickname)).toEqual(['Baijini Point']);
    expect(stanton[0].profit).toBeGreaterThan(0);
    expect(stanton[0].min).toBeGreaterThan(5);
    const partout = sellOptions(lot, data, reglages({ pos: '1', zone: 2 }), NOW_SEC);
    expect(partout[0].tv.nickname).toBe('Ruin Station');
    expect(sellOptions({ cid: null, qty: 100, unit: 1 }, data, reglages(), NOW_SEC)).toEqual([]);
  });
  it('propose de compléter la soute avec ce qui se revend à l’arrivée', () => {
    const s = reglages({ pos: '3' });
    const t = topUps(200, data.terms.get(1)!, data, s, NOW_SEC);
    expect(t.length).toBeGreaterThan(0);
    expect(t[0]).toMatchObject({ name: 'Quartz', here: true });
    expect(t[0].q).toBeLessThanOrEqual(200);
    expect(topUps(4, data.terms.get(1)!, data, s, NOW_SEC)).toEqual([]);
    expect(topUps(200, null, data, s, NOW_SEC)).toEqual([]);
  });
});

describe('carnet', () => {
  const data = marche();
  it('regroupe les ventes d’un même déchargement et fait le bilan', () => {
    const evs = [...trajet(0), ...trajet(60), lieu(120, 'Stanton3_Area18'), achat(121, AGRICIUM, 50, 125_000), achat(121.5, QUARTZ, 20, 6_000), lieu(150, 'RR_ARC_LEO'), vente(151, AGRICIUM, 50, 140_000), vente(152, QUARTZ, 20, 7_900)];
    const tr = replay(evs, data, NOMS), s = reglages({ cap: 100 });
    const js = saleRecords(tr.sales, calibrate(tr.sales, data, s), { [tr.sales[0].id]: { pProfit: 50_000, pBest: 60_000 } });
    expect(js[0].pProfit).toBe(50_000);
    expect(js[0].realMin).toBeCloseTo(30);
    const trips = tripsOf(js);
    expect(trips).toHaveLength(3);
    expect(trips[2].names).toEqual(['Agricium', 'Quartz']);
    expect(trips[2].profit).toBe(15_000 + 1_900);
    const b = summarize(tr, js, s.cap, { [tr.purchases[0].id]: 2450 })!;
    expect(b.n).toBe(3);
    expect(b.profit).toBe(40_000 * 2 + 16_900);
    expect(b.roi).toBeCloseTo(b.profit / (250_000 * 2 + 131_000));
    expect(b.fill).toBeCloseTo((1 + 1 + 0.7) / 3);
    expect(b.pRatio).toBeCloseTo(40_000 / 50_000);
    expect(b.priceGap).toBeCloseTo(2500 / 2450 - 1);
    expect(b.short).toBe(2); // 50 SCU achetés pour 100 de place, puis 20 pour les 50 restants
    expect(b.routes[0]).toMatchObject({ names: 'Agricium', from: 'Area18 TDD', where: 'Baijini Point', n: 2, profit: 40_000 });
    expect(pastOf(js, { name: 'Agricium', tb: data.terms.get(1)!, tv: data.terms.get(2)! })).toMatchObject({ n: 3 });
    expect(pastOf(js, { name: 'Laranite', tb: data.terms.get(1)!, tv: data.terms.get(2)! })).toBeNull();
    expect(summarize(replay([], data, NOMS), [], 100)).toBeNull();
  });
});

describe('classement des routes', () => {
  it('trie, masque les routes incertaines, retire les doublons et propose la suite', () => {
    const rs = computeRoutes(marche(), reglages({ hidelow: false }), NOW_SEC);
    const parHeure = rankRoutes(rs, { sort: 'eph' });
    expect(parHeure.total).toBe(rs.length);
    for (let i = 1; i < parHeure.routes.length; i++) expect(parHeure.routes[i - 1].eph).toBeGreaterThanOrEqual(parHeure.routes[i].eph);
    const sures = rankRoutes(rs, { sort: 'conf', hidelow: true });
    expect(sures.routes.every((r) => r.conf >= 0.5)).toBe(true);
    expect(rankRoutes(rs, { max: 1 }).routes).toHaveLength(1);
    const suite = nextFrom(parHeure.sorted);
    for (const r of parHeure.routes) {
      const n = followUp(r, suite);
      if (n) expect(n.tb.id_orbit).toBe(r.tv.id_orbit);
    }
    expect([confLevel(0.9), confLevel(0.5), confLevel(0.1)]).toEqual(['hi', 'mid', 'lo']);
  });
});
