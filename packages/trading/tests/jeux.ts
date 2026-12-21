/*
 * Jeux de données construits à la main pour les tests (valeurs inventées, structure UEX réelle),
 * plus un générateur pseudo-aléatoire déterministe pour les comparaisons en masse avec la v1.
 */
import type { HistStore, MarketData, Route, RouteList, Settings, TripPlan, UexCommodity, UexPrice, UexTerminal } from '../src/index';

/** Heure figée des tests, en secondes Unix. */
export const NOW_SEC = 1_800_000_000;
export const NOW_MS = NOW_SEC * 1000;
const UEE = 'United Empire of Earth';

export const TERMINAUX: UexTerminal[] = [
  { id: 1, id_orbit: 4, nickname: 'Area18 TDD', orbit_name: 'ArcCorp', star_system_name: 'Stanton', faction_name: UEE, city_name: 'Area18', space_station_name: null, max_container_size: 32, is_auto_load: 1, is_available_live: 1 },
  { id: 2, id_orbit: 59, nickname: 'Baijini Point', orbit_name: 'ArcCorp', star_system_name: 'Stanton', faction_name: UEE, city_name: null, space_station_name: 'Baijini Point', max_container_size: 24, is_auto_load: 0, is_available_live: 1 },
  { id: 3, id_orbit: 116, nickname: 'Shubin SAL-2', orbit_name: 'Daymar', star_system_name: 'Stanton', faction_name: UEE, city_name: null, space_station_name: null, max_container_size: 16, is_auto_load: 1, is_available_live: 1 },
  { id: 4, id_orbit: 190, nickname: 'Ruin Station', orbit_name: 'Pyro V', star_system_name: 'Pyro', faction_name: "People's Alliance", city_name: null, space_station_name: 'Ruin Station', max_container_size: 32, is_auto_load: 0, is_available_live: 1 },
];

/** Terminal Gateway sur une orbite absente de la table des distances. */
export const GATEWAY: UexTerminal = { id: 5, id_orbit: 9999, nickname: 'Pyro Gateway', orbit_name: 'Stanton Gateway', star_system_name: 'Stanton', faction_name: UEE, city_name: null, space_station_name: 'Pyro Gateway', max_container_size: 32, is_auto_load: 1, is_available_live: 1 };

export const MARCHANDISES: UexCommodity[] = [
  { id: 10, name: 'Agricium', is_illegal: 0, is_temporary: 0 },
  { id: 11, name: 'Quartz', is_illegal: 0, is_temporary: 0 },
  { id: 12, name: 'Laranite', is_illegal: 0, is_temporary: 0 },
  { id: 13, name: 'WiDoW', is_illegal: 1, is_temporary: 0 },
];

const h = (heures: number) => NOW_SEC - heures * 3600;
const prix = (p: Partial<UexPrice> & Pick<UexPrice, 'id_commodity' | 'id_terminal'>): UexPrice => ({
  price_buy: 0, price_sell: 0, price_buy_avg: 0, price_sell_avg: 0, scu_buy: 0, scu_buy_avg: 0, scu_sell: 0, scu_sell_avg: 0,
  date_modified: h(1), commodity_name: MARCHANDISES.find((c) => c.id === p.id_commodity)!.name, container_sizes: '1,2,4,8,16,24,32', status_sell: 0,
  ...p,
});

export const PRIX: UexPrice[] = [
  // Agricium : achat à Area18 et Shubin, vente à Baijini et Ruin
  prix({ id_commodity: 10, id_terminal: 1, price_buy: 2500, price_buy_avg: 2450, scu_buy: 900, scu_buy_avg: 700, date_modified: h(2) }),
  prix({ id_commodity: 10, id_terminal: 3, price_buy: 2400, price_buy_avg: 2420, scu_buy: 120, scu_buy_avg: 300, date_modified: h(30), container_sizes: '1,2,4,8,16' }),
  prix({ id_commodity: 10, id_terminal: 2, price_sell: 2900, price_sell_avg: 2850, scu_sell: 2000, scu_sell_avg: 1800, status_sell: 2, date_modified: h(3) }),
  prix({ id_commodity: 10, id_terminal: 4, price_sell: 3300, price_sell_avg: 3100, scu_sell: 500, status_sell: 5, date_modified: h(10) }),
  // Quartz : achat à Shubin, vente à Area18 (demande inconnue) et Baijini (relevé ancien)
  prix({ id_commodity: 11, id_terminal: 3, price_buy: 300, price_buy_avg: 310, scu_buy: 4000, scu_buy_avg: 3500, date_modified: h(0.5), container_sizes: '2,4,8,16,24' }),
  prix({ id_commodity: 11, id_terminal: 1, price_sell: 410, price_sell_avg: 0, scu_sell: 0, scu_sell_avg: 0, status_sell: 0, date_modified: h(5), container_sizes: '1,2,4,8,16,32' }),
  prix({ id_commodity: 11, id_terminal: 2, price_sell: 395, price_sell_avg: 400, scu_sell: 900, status_sell: 3, date_modified: h(40) }),
  // Laranite : achat à Area18 et Baijini, vente à Shubin et Area18
  prix({ id_commodity: 12, id_terminal: 1, price_buy: 2700, price_buy_avg: 2650, scu_buy: 150, scu_buy_avg: 400, date_modified: h(4) }),
  prix({ id_commodity: 12, id_terminal: 1, price_sell: 2600, scu_sell: 300, status_sell: 4, date_modified: h(4) }),
  prix({ id_commodity: 12, id_terminal: 2, price_buy: 2550, price_buy_avg: 0, scu_buy: 250000, scu_buy_avg: 80, date_modified: h(8) }),
  prix({ id_commodity: 12, id_terminal: 3, price_sell: 3050, price_sell_avg: 3000, scu_sell: 600, scu_sell_avg: 650, status_sell: 1, date_modified: h(1) }),
  // Illégal : doit être ignoré
  prix({ id_commodity: 13, id_terminal: 1, price_buy: 100, scu_buy: 500, date_modified: h(1) }),
  prix({ id_commodity: 13, id_terminal: 2, price_sell: 900, scu_sell: 500, status_sell: 1, date_modified: h(1) }),
];

/** Données de marché du jeu principal (avec ou sans le terminal Gateway). */
export function marche(avecGateway = false): MarketData {
  const t = avecGateway ? [...TERMINAUX, GATEWAY] : TERMINAUX;
  const prices = avecGateway
    ? [...PRIX, prix({ id_commodity: 11, id_terminal: 5, price_sell: 450, price_sell_avg: 440, scu_sell: 1500, status_sell: 2, date_modified: h(2) })]
    : PRIX;
  return { prices, terms: new Map(t.map((x) => [x.id, x])), comms: new Map(MARCHANDISES.map((c) => [c.id, c])), at: NOW_MS };
}

/** Historique UEX : un couple récent, un couple de vente, un couple périmé (> 24 h). */
export function historique(): HistStore {
  return {
    '1|10': { at: NOW_MS - 3600e3, ps: [], pbs: [2480, 2510, 2550, 2490], s: [800, 950, 400, 1000, 30], v: [] },
    '2|10': { at: NOW_MS - 2 * 3600e3, ps: [2800, 2950, 2870], pbs: [], s: [], v: [[1900, 2], [1500, 4], [2100, 1], [300, 6]] },
    '3|11': { at: NOW_MS - 25 * 3600e3, ps: [], pbs: [290, 305, 320], s: [5000, 4200], v: [] },
    '3|12': { at: NOW_MS - 600e3, ps: [3000, 3100], pbs: [], s: [], v: [[600, 1], [0, 7]] },
    '1|11': { at: NOW_MS - 600e3, ps: [400, 405, 420, 390], pbs: [] },
  };
}

/** Réglages de base (ceux de la v1) avec surcharges. */
export function reglages(over: Partial<Settings> = {}): Settings {
  return { maxbox: 32, ktime: 1, kn: 0, cap: 288, budget: 1000000, pos: '', zone: 0, riskcap: 100000, auto: false, gate: true, hidelow: true, sort: 'eph', tab: 'routes', ...over };
}

/* ---------- Normalisation pour comparer deux résultats (références croisées → indices) ---------- */

type Plat = Record<string, unknown>;

function aplatirRoute(r: Route, idx: Map<Route, number>): Plat {
  const o: Plat = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === 'tb' || k === 'tv') o[k] = (v as { id: number }).id;
    else if (k === 'alts') o[k] = (v as Route[]).map((x) => idx.get(x));
    else if (k === 'planB') o[k] = v == null ? v : idx.get(v as Route);
    else o[k] = v;
  }
  return o;
}

/** Résultat de computeRoutes sous forme comparable (ordre, valeurs exactes, liens par indice). */
export function aplatirRoutes(rs: RouteList): { routes: Plat[]; all: Plat[] } {
  const idx = new Map<Route, number>();
  rs.all.forEach((r, i) => idx.set(r, i));
  return { routes: rs.map((r) => ({ i: idx.get(r), ...aplatirRoute(r, idx) })), all: rs.all.map((r) => aplatirRoute(r, idx)) };
}

/** Résultat de computePlans sous forme comparable. */
export function aplatirPlans(ps: TripPlan[], all: Route[]): Plat[] {
  const idx = new Map<Route, number>();
  all.forEach((r, i) => idx.set(r, i));
  return ps.map((p) => ({ legs: p.legs.map((l) => idx.get(l)), gaps: p.gaps, t: p.t, p: p.p }));
}

/* ---------- Générateur déterministe ---------- */

/** PRNG mulberry32. */
export function alea(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ORBITES = [4, 59, 116, 190, 325, 326, 394, 397, 9998];
const SYSTEMES = ['Stanton', 'Stanton', 'Stanton', 'Stanton', 'Stanton', 'Pyro', 'Nyx', 'Castra'];
const NOMS = ['Area18 TDD', 'Port Tressler', 'Shubin SAL-2', 'HUR-L2', 'Pyro Gateway', 'Everus Harbor', 'Deakins Research', 'Seraphim', 'GrimHEX', 'Ruin Station'];
const TAILLES = ['', '1,2,4,8,16,24,32', '2,4,8,16', '1,2,4,8', '8,16,24,32', '32', '1', '24'];

/** Jeu aléatoire de 3 à 6 terminaux, 2 à 4 marchandises, avec historique et réglages. */
export function jeuAleatoire(graine: number): { data: MarketData; hist: HistStore; s: Settings } {
  const r = alea(graine);
  const choix = <T,>(l: T[]) => l[Math.floor(r() * l.length)];
  const ent = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const nt = ent(3, 7), nc = ent(2, 4);
  const terms: UexTerminal[] = [];
  for (let i = 1; i <= nt; i++) {
    const sys = choix(SYSTEMES);
    terms.push({
      id: i, id_orbit: choix(ORBITES), nickname: choix(NOMS), orbit_name: r() < 0.1 ? 'Stanton Gateway' : 'Orbite',
      star_system_name: sys, faction_name: r() < 0.9 ? UEE : 'Autre', city_name: r() < 0.25 ? choix(['Area18', 'Lorville']) : null,
      space_station_name: r() < 0.3 ? choix(['Port Tressler', 'Everus Harbor']) : null, max_container_size: choix([0, 8, 16, 24, 32, null]),
      is_auto_load: r() < 0.4 ? 1 : 0, is_available_live: r() < 0.92 ? 1 : 0,
    });
  }
  const comms: UexCommodity[] = [];
  for (let c = 1; c <= nc; c++) comms.push({ id: 100 + c, name: 'Produit ' + c, is_illegal: r() < 0.1 ? 1 : 0, is_temporary: r() < 0.05 ? 1 : 0 });
  const prices: UexPrice[] = [];
  const hist: HistStore = {};
  const nowMs = NOW_MS;
  for (const c of comms) {
    const base = ent(50, 5000);
    for (const t of terms) {
      if (r() < 0.25) continue;
      const vend = r() < 0.5, achete = !vend || r() < 0.2;
      const age = choix([0.2, 1, 3, 6, 7, 12, 23, 25, 50, 200]);
      prices.push({
        id_commodity: c.id, id_terminal: t.id, commodity_name: c.name,
        price_buy: vend ? Math.round(base * (0.8 + r() * 0.3)) : 0,
        price_sell: achete ? Math.round(base * (1 + r() * 0.5)) : 0,
        price_buy_avg: r() < 0.3 ? 0 : Math.round(base * (0.8 + r() * 0.3)),
        price_sell_avg: r() < 0.3 ? null : Math.round(base * (0.9 + r() * 0.4)),
        scu_buy: choix([0, 5, 40, 150, 600, 3000, 250000, null]), scu_buy_avg: choix([0, 30, 200, 900, null]),
        scu_sell: choix([0, 20, 300, 2000, null]), scu_sell_avg: choix([0, 100, 1500, null]),
        date_modified: NOW_SEC - age * 3600 + (r() < 0.05 ? 7200 : 0),
        container_sizes: choix(TAILLES), status_sell: choix([0, 0, 1, 2, 3, 4, 5, 6, 7, null]),
      });
      if (r() < 0.4) {
        const n = ent(0, 6);
        hist[t.id + '|' + c.id] = {
          at: nowMs - choix([0.1, 2, 10, 23.9, 24.1, 30]) * 3600e3,
          ps: Array.from({ length: n }, () => Math.round(base * (0.9 + r() * 0.4))),
          pbs: Array.from({ length: ent(0, 5) }, () => Math.round(base * (0.8 + r() * 0.3))),
          s: Array.from({ length: ent(0, 6) }, () => choix([0, 10, 80, 300, 1200])),
          ...(r() < 0.8 ? { v: Array.from({ length: ent(0, 5) }, () => [choix([0, 100, 800, 3000]), ent(0, 7)] as [number, number]) } : {}),
        };
      }
    }
  }
  const s = reglages({
    cap: choix([32, 96, 288, 696]), budget: choix([0, 50000, 1000000]), wallet: choix([undefined, 0, 30000, 500000]),
    pos: r() < 0.5 ? String(ent(1, nt + 1)) : '', zone: ent(0, 2), riskcap: choix([10000, 100000, 1e9]),
    auto: r() < 0.1, gate: r() < 0.5, hidelow: r() < 0.3, maxbox: choix([4, 8, 16, 24, 32]), ktime: choix([1, 0.8, 1.3, 0]),
    kpos: choix([undefined, null, 0.1, 0.7, 1]), qn: choix([undefined, 0, 3]), qeff: 9, qspeed: choix([undefined, 0, 17]), spool: choix([undefined, 0, 4]),
  });
  return { data: { prices, terms: new Map(terms.map((t) => [t.id, t])), comms: new Map(comms.map((c) => [c.id, c])), at: nowMs }, hist, s };
}
