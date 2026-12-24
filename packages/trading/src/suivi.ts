/*
 * Suivi du commerce du joueur : ce qu'il a en soute, ce qu'il a vendu, et ce que ses trajets apprennent
 * (durées réelles, vitesse quantum), rejoués depuis le journal d'événements de l'app.
 * Port du « suivi en direct » de copilote-sc.html v1 : la v1 relisait Game.log ligne à ligne et gardait
 * son état dans le navigateur ; ici les lignes sont déjà des événements (crates/gamelog) et tout se
 * recalcule en rejouant le journal. Fonctions pures : ni réseau, ni stockage, ni horloge.
 */
import { DIST } from './tables';
import { allowed, boxPlan, estimate, sizesOf, fresh, handleMin, legMin, loadMin, prudBuy, prudSell, sane, travelMin } from './routes';
import type { DistanceTable, HistStore, MarketData, Settings, UexCommodity, UexTerminal } from './types';

/** Ce qu'il faut d'un événement du journal (même forme que `EvenementJournal` du domaine). */
export interface TradeEvent {
  id: number;
  ts_ms: number;
  genre: string;
  donnees: Record<string, unknown>;
}

/** Un achat encore en soute (en tout ou en partie). */
export interface CargoLot {
  /** Identifiant de l'événement d'achat. */
  id: number;
  t: number;
  guid: string;
  cid: number | null;
  name: string;
  qty: number;
  /** Prix payé par SCU. */
  unit: number;
  total: number;
  tid: number | null;
  tname: string;
  /** Les caisses de l'achat, [taille en SCU, nombre], quand le journal du jeu les donne (5.0). */
  boxes?: [number, number][];
}

export interface Purchase {
  id: number;
  t: number;
  guid: string;
  cid: number | null;
  name: string;
  qty: number;
  unit: number;
  total: number;
  tid: number | null;
  where: string;
  /** SCU déjà en soute avant cet achat. */
  usedBefore: number;
}

export interface Sale {
  id: number;
  t: number;
  guid: string;
  cid: number | null;
  name: string;
  qty: number;
  amount: number;
  /** Prix d'achat de ce qui a été vendu ; null si l'achat n'a pas été vu. */
  cost: number | null;
  /** Profit réel ; null si une partie de l'achat n'a pas été vue. */
  profit: number | null;
  tid: number | null;
  where: string;
  /** D'où venait le lot (terminal d'achat). */
  from?: string;
  fromTid?: number | null;
  /** Heure de l'achat du lot, en ms. */
  tBuy?: number;
  sellUnit: number | null;
}

/** Un saut quantum chronométré entre le calcul de la route et l'arrivée. */
export interface Jump {
  id: number;
  t: number;
  /** Classe du vaisseau (ex. `RSI_Hermes`). */
  ship: string;
  min: number;
  /** Distance en Gm ; null si l'un des deux bouts n'a pas été reconnu. */
  gm: number | null;
}

export interface Tracking {
  cargo: CargoLot[];
  purchases: Purchase[];
  sales: Sale[];
  /** Transactions refusées par le jeu (et annulées ici). */
  refusals: number;
  jumps: Jump[];
  /** Dernier terminal où le joueur a ouvert l'inventaire du lieu. */
  loc: UexTerminal | null;
  locCode: string;
  /** Classe du dernier vaisseau qui a calculé une route quantum. */
  shipClass: string | null;
}

export interface ReplayOptions {
  /** Le joueur a dit « ma soute est vide » à cet instant (ms) : les achats d'avant ne sont plus en soute. */
  clearedAt?: number;
  distances?: Readonly<DistanceTable>;
  /**
   * Par identifiant d'événement d'achat ou de vente : le terminal où l'app a vu le joueur à ce moment-là
   * (télémétrie). Il passe avant le dernier inventaire ouvert, qui peut dater d'un autre lieu.
   */
  places?: Readonly<Record<string, number | undefined>>;
  /**
   * Par identifiant d'événement d'achat ou de vente : le nom du lieu que la télémétrie donnait à ce moment-là,
   * quand aucun terminal connu ne lui correspond. Il sert de nom au lieu, et empêche de reprendre à sa place
   * un vieil inventaire ouvert ailleurs.
   */
  labels?: Readonly<Record<string, string | undefined>>;
}

const norm = (s: unknown) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Codes de lieu du jeu qui ne ressemblent pas au nom du terminal UEX. */
const LOCMAP: Readonly<Record<string, string>> = {
  RR_ARC_LEO: 'Baijini Point', RR_HUR_LEO: 'Everus Harbor', RR_CRU_LEO: 'Seraphim', RR_MIC_LEO: 'Port Tressler',
  RR_JP_StantonPyro: 'Pyro Gateway (Stanton)', RR_JP_StantonNyx: 'Nyx Gateway (Stanton)', RR_JP_StantonTerra: 'Terra Gateway (Stanton)',
  Stanton1_Lorville: 'CBD Lorville', Stanton2_Orison: 'TDD Orison', Stanton3_Area18: 'TDD Area 18', Stanton4_NewBabbage: 'TDD New Babbage',
};

/** Le terminal UEX d'un code de lieu du jeu (`RR_HUR_LEO`, `Stanton1_Lorville`…), ou null. */
export function terminalFromCode(data: MarketData | null, code: string): UexTerminal | null {
  if (!data || !code) return null;
  const ts = [...data.terms.values()];
  if (LOCMAP[code]) {
    const t = ts.find((x) => x.nickname === LOCMAP[code]);
    if (t) return t;
  }
  const n = norm(code.replace(/^RR_/, '').replace(/^Stanton\d+[a-z]?_/i, ''));
  if (n.length < 4) return null;
  const n2 = n.replace(/area(\d)/, '$1'); // « ArcCorp_Area056 » → « ArcCorp 056 »
  return (
    ts.find((x) => norm(x.nickname) === n) ||
    ts.find((x) => norm(x.nickname) === n2) ||
    ts.find((x) => norm(x.nickname).length >= 4 && (norm(x.nickname).includes(n) || n.includes(norm(x.nickname)))) ||
    null
  );
}

/**
 * Le terminal UEX du lieu que donne la télémétrie (« Stanton », « Hurston », « Lorville ») : on part du plus
 * précis et on prend le terminal qui porte ce nom, sinon le premier terminal de cette ville ou de cette station.
 */
export function terminalFromPlace(data: MarketData | null, path: readonly string[]): UexTerminal | null {
  if (!data) return null;
  const ts = [...data.terms.values()].filter((t) => t.is_available_live);
  for (const part of [...path].reverse()) {
    const n = norm(part);
    if (n.length < 4) continue;
    const t = ts.find((x) => norm(x.nickname) === n) || ts.find((x) => norm(x.city_name) === n || norm(x.space_station_name) === n) || terminalFromCode(data, part);
    if (t) return t;
    // UEX range les stations de portail par système : « Terra Gateway (Stanton) » pour « Terra Gateway ».
    const g = ts.filter((x) => norm(x.nickname) === n + norm(x.star_system_name));
    const portail = g.find((x) => path.some((p) => norm(p) === norm(x.star_system_name))) ?? (g.length === 1 ? g[0] : undefined);
    if (portail) return portail;
    // Une station de point de Lagrange porte son code dans toutes les langues (« Station HUR-L5 High Course ») : UEX la nomme par ce code.
    const code = /\b([A-Z]{3}-L[1-5])\b/.exec(part)?.[1];
    const l = code && (ts.find((x) => norm(x.nickname) === norm(code)) || ts.find((x) => norm(x.space_station_name).startsWith(norm(code))));
    if (l) return l;
    // Un nom de planète ou de système ne désigne aucun terminal précis : on s'arrête au premier nom connu d'UEX.
    if (ts.some((x) => norm(x.orbit_name) === n || norm(x.star_system_name) === n || norm(x.moon_name) === n)) return null;
  }
  return null;
}

/** La marchandise UEX d'un identifiant du jeu ; à défaut, celle qui se vend à ce prix à ce terminal. */
export function commodityFromGuid(
  data: MarketData | null,
  names: Readonly<Record<string, string>>,
  guid: string,
  unit: number,
  term: UexTerminal | null,
): UexCommodity | null {
  if (!data) return null;
  const name = names[String(guid).toLowerCase()];
  if (name) {
    const c = [...data.comms.values()].find((x) => norm(x.name) === norm(name));
    if (c) return c;
  }
  if (term && unit > 0) {
    const p = data.prices.find((x) => x.id_terminal === term.id && x.price_buy > 0 && Math.abs(x.price_buy - unit) / unit < 0.02);
    if (p) return data.comms.get(p.id_commodity) ?? null;
  }
  return null;
}

/** « Pyro Gateway », « Hurston », « Microtech » → orbite UEX. */
export function orbitFromName(data: MarketData | null, name: string): number | null {
  if (!data || !name) return null;
  const n = norm(name);
  if (n.length < 4) return null;
  const ts = [...data.terms.values()].sort((a, b) => Number(b.star_system_name === 'Stanton') - Number(a.star_system_name === 'Stanton'));
  const t = ts.find((x) => norm(x.orbit_name) === n) || ts.find((x) => norm(x.orbit_name).startsWith(n)) || ts.find((x) => norm(x.city_name) === n);
  return t ? t.id_orbit : null;
}

/** L'orbite d'un identifiant de destination quantum (`OOC_Stanton_1_Hurston`, `Hurston_LOC`, code de lieu). */
export function orbitFromCode(data: MarketData | null, code: string): number | null {
  let m: RegExpExecArray | null;
  if ((m = /^OOC_[A-Za-z]+_\d+[a-z]?_(.+)$/.exec(code))) return orbitFromName(data, m[1]);
  if ((m = /^(.+)_LOC$/.exec(code))) return orbitFromName(data, m[1]);
  const t = terminalFromCode(data, code);
  return t ? t.id_orbit : null;
}

/** Vaisseau cargo de la liste UEX. */
export interface Ship {
  id: number;
  /** Nom complet (« RSI Hermes »). */
  name: string;
  /** Nom court, celui que connaît le Star Citizen Wiki. */
  q: string;
  scu: number;
  /** Tailles de caisse acceptées, ex. « 1,2,4,8,16,32 ». */
  sizes: string;
}

/** « RSI_Hermes » ou « RSI Hermes » → le vaisseau de la liste, ou null. */
export function detectShip(ships: readonly Ship[], cls: string): Ship | null {
  const n = norm(cls), short = norm(cls.replace(/^[A-Za-z]{2,5}[_ ]/, ''));
  return (
    ships.find((x) => norm(x.name) === n) ||
    ships.find((x) => norm(x.q) === short) ||
    ships.find((x) => norm(x.name).endsWith(short) && short.length >= 4) ||
    null
  );
}

const pairKey = (a: number, b: number) => Math.min(a, b) + '-' + Math.max(a, b);

/**
 * Rejoue le journal : achats, ventes, refus, lieux et sauts quantum, dans l'ordre.
 * `names` : identifiant de marchandise du jeu (minuscules) → nom anglais.
 */
export function replay(events: readonly TradeEvent[], data: MarketData | null, names: Readonly<Record<string, string>>, opts: ReplayOptions = {}): Tracking {
  const table = opts.distances ?? DIST, clearedAt = opts.clearedAt ?? 0;
  const tr: Tracking = { cargo: [], purchases: [], sales: [], refusals: 0, jumps: [], loc: null, locCode: '', shipClass: null };
  let last: { kind: 'buy'; t: number; id: number } | { kind: 'sell'; t: number; id: number; before: CargoLot[] } | null = null;
  let qt: { t: number; a: string; b: string; o: number | null; ship: string } | null = null;
  let pend: { t1: number; min: number; o: number; jump: Jump } | null = null;

  const placeOf = (id: number): UexTerminal | null => {
    const tid = opts.places?.[id];
    return (tid != null && data?.terms.get(tid)) || (opts.labels?.[id] ? null : tr.loc);
  };
  const labelOf = (id: number): string => opts.labels?.[id] || tr.locCode;
  const sorted = [...events].sort((a, b) => a.ts_ms - b.ts_ms || a.id - b.id);
  for (const e of sorted) {
    const d = e.donnees, t = e.ts_ms;
    switch (e.genre) {
      case 'quantum_route': {
        const ship = str(d.vaisseau);
        if (ship) tr.shipClass = ship;
        qt = { t, a: str(d.depart), b: str(d.destination_id), o: tr.loc ? tr.loc.id_orbit : null, ship };
        break;
      }
      case 'quantum_arrivee': {
        if (!qt) break;
        const a = orbitFromName(data, qt.a), b = orbitFromCode(data, qt.b), min = (t - qt.t) / 60000;
        const gm = a != null && b != null && a !== b ? (table[pairKey(a, b)] ?? null) : null;
        if (min > 0 && min < 30) {
          const jump: Jump = { id: e.id, t, ship: qt.ship, min, gm };
          tr.jumps.push(jump);
          // Destination non reconnue : le prochain lieu détecté dira où le saut a mené.
          if (!gm && qt.o != null) pend = { t1: t, min, o: qt.o, jump };
        }
        qt = null;
        break;
      }
      case 'lieu_inventaire': {
        const code = str(d.code);
        if (!code || code === tr.locCode) break;
        tr.locCode = code;
        tr.loc = terminalFromCode(data, code);
        if (pend && tr.loc && t - pend.t1 < 20 * 60000 && t >= pend.t1) {
          if (tr.loc.id_orbit !== pend.o) pend.jump.gm = table[pairKey(pend.o, tr.loc.id_orbit)] ?? null;
          pend = null;
        }
        break;
      }
      case 'achat_marchandise': {
        const qty = num(d.quantite_scu), total = num(d.total), unit = qty > 0 ? total / qty : 0, guid = str(d.guid).toLowerCase();
        if (!(qty > 0)) break;
        const term = placeOf(e.id), c = commodityFromGuid(data, names, guid, unit, term);
        const name = c ? c.name : 'Marchandise inconnue', where = term ? (term.nickname ?? '') : labelOf(e.id) || str(d.boutique);
        tr.purchases.push({ id: e.id, t, guid, cid: c ? c.id : null, name, qty, unit, total, tid: term ? term.id : null, where, usedBefore: tr.cargo.reduce((a, l) => a + l.qty, 0) });
        const boxes = Array.isArray(d.caisses) ? (d.caisses as unknown[]).map((b) => (Array.isArray(b) ? [num(b[0]), num(b[1])] : [0, 0]) as [number, number]).filter(([z, n]) => z > 0 && n > 0) : [];
        if (t > clearedAt) tr.cargo.push({ id: e.id, t, guid, cid: c ? c.id : null, name, qty, unit, total, tid: term ? term.id : null, tname: where, ...(boxes.length ? { boxes } : {}) });
        last = { kind: 'buy', t, id: e.id };
        break;
      }
      case 'vente_marchandise': {
        const qty = num(d.quantite_scu), amount = num(d.montant), guid = str(d.guid).toLowerCase();
        if (!(qty > 0)) break;
        const before = tr.cargo.map((l) => ({ ...l })), src = before.find((l) => l.guid === guid);
        let left = qty, cost = 0, name = 'Marchandise inconnue', cid: number | null = null;
        for (const lot of tr.cargo) {
          if (lot.guid !== guid || left <= 0) continue;
          const q = Math.min(lot.qty, left);
          cost += q * lot.unit; lot.qty -= q; left -= q; name = lot.name; cid = lot.cid;
        }
        tr.cargo = tr.cargo.filter((l) => l.qty > 0.01);
        if (name === 'Marchandise inconnue') {
          const c = commodityFromGuid(data, names, guid, 0, null);
          if (c) { name = c.name; cid = c.id; }
        }
        const known = left < qty, here = placeOf(e.id);
        tr.sales.push({
          id: e.id, t, guid, cid, name, qty, amount,
          cost: known ? cost : null, profit: known && left <= 0.01 ? amount - cost : null,
          tid: here ? here.id : null, where: here ? (here.nickname ?? '') : labelOf(e.id) || str(d.boutique),
          from: src?.tname, fromTid: src?.tid, tBuy: src?.t, sellUnit: Math.round(amount / qty),
        });
        last = { kind: 'sell', t, id: e.id, before };
        break;
      }
      case 'transaction_refusee': {
        // Le jeu a refusé la transaction qu'il venait d'annoncer : on l'annule.
        if (!last || Math.abs(t - last.t) >= 8000) break;
        const refused = last;
        tr.refusals++;
        if (refused.kind === 'buy') {
          tr.cargo = tr.cargo.filter((l) => l.id !== refused.id);
          tr.purchases = tr.purchases.filter((p) => p.id !== refused.id);
        } else {
          tr.cargo = refused.before;
          tr.sales = tr.sales.filter((s) => s.id !== refused.id);
        }
        last = null;
        break;
      }
    }
  }
  return tr;
}

/**
 * Vitesse quantum réelle du vaisseau `shipClass`, en Gm par minute, mesurée sur ses sauts
 * (moyenne glissante : le dernier saut pèse 30 %). `qn` = 0 : aucun saut exploitable.
 */
export function quantumSpeed(jumps: readonly Jump[], shipClass: string | null): { qeff: number; qn: number } {
  let qeff = 0, qn = 0;
  for (const j of jumps) {
    if (shipClass && j.ship && norm(j.ship) !== norm(shipClass)) continue;
    if (!(j.gm != null && j.gm >= 10) || j.min < 0.7 || j.min > 15) continue;
    const eff = Math.max(4, Math.min(30, j.gm / Math.max(0.3, j.min - 0.5)));
    qeff = qn ? 0.7 * qeff + 0.3 * eff : eff;
    qn++;
  }
  return { qeff, qn };
}

export interface Calibration {
  /** Facteur de durée appris (1 : rien appris). */
  ktime: number;
  /** Nombre de trajets qui ont servi. */
  kn: number;
  /** Par vente : durée réelle entre l'achat et la vente, et durée qu'annonçait le calcul à ce moment-là. */
  runs: Map<number, { realMin: number; predMin: number }>;
}

/**
 * Compare la durée réelle de chaque trajet (de l'achat à la vente) à la durée calculée,
 * et en tire le facteur qui corrige toutes les estimations au rythme du joueur.
 * `s` doit déjà porter la vitesse quantum mesurée (`quantumSpeed`).
 */
export function calibrate(sales: readonly Sale[], data: MarketData | null, s: Settings, table: Readonly<DistanceTable> = DIST): Calibration {
  const out: Calibration = { ktime: 1, kn: 0, runs: new Map() };
  if (!data) return out;
  const row = { container_sizes: '' };
  for (const j of sales) {
    if (!j.fromTid || !j.tid || !j.tBuy) continue;
    const tb = data.terms.get(j.fromTid), tv = data.terms.get(j.tid);
    if (!tb || !tv || tb.id === tv.id) continue;
    const plan = boxPlan(j.qty, row, row, tb, tv, s);
    if (!plan) continue;
    const raw = loadMin(tb, plan, false) + travelMin(tb, tv, s, table).min + loadMin(tv, plan, true) - 2;
    const real = (j.t - j.tBuy) / 60000;
    out.runs.set(j.id, { realMin: real, predMin: raw * out.ktime });
    if (real < 4 || real > 90) continue; // pauses et ventes différées : on n'apprend rien
    const ratio = Math.max(0.5, Math.min(2.5, real / raw));
    out.ktime = out.kn ? 0.7 * out.ktime + 0.3 * ratio : ratio;
    out.kn++;
  }
  return out;
}

/** Ce que le calcul annonce pour un lot qu'on vient de vendre, aux prix UEX du moment. */
export function forecastSale(sale: Sale, data: MarketData | null, s: Pick<Settings, 'kpos'>, hist: HistStore = {}): { pProfit: number; pBest: number } | null {
  if (!data || sale.cid == null || !sale.fromTid || !sale.tid || sale.fromTid === sale.tid) return null;
  const pb = data.prices.find((p) => p.id_terminal === sale.fromTid && p.id_commodity === sale.cid && p.price_buy > 0);
  const pv = data.prices.find((p) => p.id_terminal === sale.tid && p.id_commodity === sale.cid && p.price_sell > 0);
  if (!pb || !pv) return null;
  return { pProfit: sale.qty * (prudSell(pv, sale.cid, s, hist).p - prudBuy(pb, sale.cid, s, hist).p), pBest: sale.qty * (pv.price_sell - pb.price_buy) };
}

/** Où tombe un vrai prix de vente entre le plus bas et la moyenne relevés (0 : au plus bas, 1 : à la moyenne) ; null si on ne peut pas le dire. */
export function pricePosition(unit: number, sellPrices: readonly number[] | undefined): { pos: number; min: number; avg: number } | null {
  if (!sellPrices || sellPrices.length < 3) return null;
  const mn = Math.min(...sellPrices, unit), av = sellPrices.reduce((x, y) => x + y, 0) / sellPrices.length;
  if (av - mn < 1) return null;
  return { pos: Math.max(0, Math.min(1.5, (unit - mn) / (av - mn))), min: mn, avg: av };
}

export interface SellOption {
  tv: UexTerminal;
  /** Prix de vente prudent, par SCU. */
  price: number;
  /** SCU que l'acheteur devrait prendre. */
  q: number;
  revenue: number;
  profit: number;
  /** Âge du relevé, en heures. */
  hv: number;
  demKnown: boolean;
  /** Minutes pour y aller et décharger. */
  min: number;
}

/** Où vendre un lot déjà en soute, du plus au moins rentable. */
export function sellOptions(lot: Pick<CargoLot, 'cid' | 'qty' | 'unit'>, data: MarketData, s: Settings, nowSec: number, hist: HistStore = {}): SellOption[] {
  const from = s.pos ? data.terms.get(Number(s.pos)) : null, out: SellOption[] = [];
  if (lot.cid == null) return out;
  for (const v of data.prices) {
    if (v.id_commodity !== lot.cid || !(v.price_sell > 0)) continue;
    const tv = data.terms.get(v.id_terminal);
    if (!tv || !allowed(tv, s)) continue;
    const hv = Math.max(0, (nowSec - v.date_modified) / 3600), demKnown = sane(v.scu_sell) > 0 || sane(v.scu_sell_avg) > 0;
    const dem = demKnown ? estimate(v.scu_sell, v.scu_sell_avg, hv) : Infinity, q = Math.min(lot.qty, dem);
    if (q < 1) continue;
    const min = (from ? legMin(from, tv, s).min : 0) + handleMin(tv);
    const pe = Math.round(prudSell(v, lot.cid, s, hist).p);
    out.push({ tv, price: pe, q, revenue: q * pe, profit: q * (pe - lot.unit), hv, demKnown, min });
  }
  return out.sort((a, b) => b.profit - a.profit);
}

/** Un arrêt où vendre le plus possible de la soute d'un coup. */
export interface SellStop {
  tv: UexTerminal;
  /** Minutes pour y aller et décharger. */
  min: number;
  /** Profit de tout ce qui s'y vend, et SCU vendus sur SCU en soute. */
  profit: number;
  q: number;
  total: number;
  /** Ce qui s'y vend, marchandise par marchandise. */
  lots: { name: string; q: number; price: number; profit: number }[];
  /** Marchandises (ou restes) que ce terminal ne prend pas. */
  rest: string[];
}

/** Les lots d'une même marchandise réunis (quantité totale, prix moyen payé). */
export function mergeLots(cargo: readonly CargoLot[]): CargoLot[] {
  const out = new Map<string, CargoLot>();
  for (const l of cargo) {
    const k = l.cid != null ? 'c' + l.cid : 'g' + l.guid, c = out.get(k);
    if (!c) out.set(k, { ...l });
    else { c.total += l.total; c.qty += l.qty; c.unit = c.total / c.qty; if (c.tname !== l.tname) c.tname = `${c.tname}, ${l.tname}`; }
  }
  return [...out.values()];
}

/**
 * Où vendre toute la soute en s'arrêtant une seule fois : les terminaux classés par ce qu'ils rapportent
 * sur l'ensemble de la cargaison (trois au plus). Une soute mêlée se juge en entier, pas lot par lot.
 */
export function sellStops(cargo: readonly CargoLot[], data: MarketData, s: Settings, nowSec: number, hist: HistStore = {}): SellStop[] {
  const lots = mergeLots(cargo).filter((l) => l.cid != null), total = cargo.reduce((a, l) => a + l.qty, 0);
  const by = new Map<number, SellStop>();
  for (const lot of lots)
    for (const o of sellOptions(lot, data, s, nowSec, hist)) {
      let st = by.get(o.tv.id);
      if (!st) { st = { tv: o.tv, min: o.min, profit: 0, q: 0, total, lots: [], rest: [] }; by.set(o.tv.id, st); }
      st.profit += o.profit; st.q += o.q;
      st.lots.push({ name: lot.name, q: o.q, price: o.price, profit: o.profit });
    }
  const out = [...by.values()];
  for (const st of out)
    for (const lot of mergeLots(cargo)) {
      const sold = st.lots.find((x) => x.name === lot.name);
      if (!sold || sold.q < lot.qty - 0.5) st.rest.push(lot.name);
    }
  return out.sort((a, b) => b.profit - a.profit).slice(0, 3);
}

export interface TopUp {
  name: string;
  tb: UexTerminal;
  tv: UexTerminal;
  q: number;
  gain: number;
  /** Minutes de détour. */
  extra: number;
  hb: number;
  /** À acheter au terminal où se trouve le joueur. */
  here: boolean;
  /** Les caisses à demander, les plus grandes d'abord (ex. « 3 × 32 », « 1 × 24 ») : celles que le vendeur, l'acheteur et le vaisseau acceptent tous. */
  parts: string[];
  /** Tailles de caisse communes au vendeur, à l'acheteur et au vaisseau. */
  sizes: number[];
}

/** Tailles de caisse que le vendeur, l'acheteur et le vaisseau acceptent tous, les plus grandes d'abord (même règle que `boxPlan`). */
export function commonSizes(buy: { container_sizes?: string | null }, sell: { container_sizes?: string | null }, tb: UexTerminal, tv: UexTerminal, s: Pick<Settings, 'maxbox'>): number[] {
  const lim = Math.min(s.maxbox || 32, tb.max_container_size || 32, tv.max_container_size || 32), sv = new Set(sizesOf(sell.container_sizes));
  return sizesOf(buy.container_sizes).filter((x) => x <= lim && sv.has(x)).sort((a, b) => b - a);
}

/** De quoi finir de remplir la soute sans grand détour (20 min au plus), en allant vers `dest`. */
export function topUps(free: number, dest: UexTerminal | null, data: MarketData, s: Settings, nowSec: number): TopUp[] {
  const from = s.pos ? data.terms.get(Number(s.pos)) : null;
  if (!from || !dest || free < 8) return [];
  // meilleur prix de vente par produit à l'arrivée (même orbite), le terminal de destination d'abord
  const sellAt = new Map<number, { v: (typeof data.prices)[number]; tv: UexTerminal }>();
  for (const v of data.prices) {
    if (!(v.price_sell > 0)) continue;
    const tv = data.terms.get(v.id_terminal);
    if (!tv || !allowed(tv, s) || tv.id_orbit !== dest.id_orbit) continue;
    const cur = sellAt.get(v.id_commodity);
    if (!cur || (tv.id === dest.id && cur.tv.id !== dest.id) || (v.price_sell > cur.v.price_sell && (cur.tv.id !== dest.id || tv.id === dest.id)))
      sellAt.set(v.id_commodity, { v, tv });
  }
  const out: TopUp[] = [];
  for (const b of data.prices) {
    if (!(b.price_buy > 0)) continue;
    const tb = data.terms.get(b.id_terminal), c = data.comms.get(b.id_commodity);
    if (!tb || !c || c.is_illegal || c.is_temporary || !allowed(tb, s) || tb.id_orbit !== from.id_orbit) continue;
    const sv = sellAt.get(b.id_commodity);
    if (!sv || sv.v.price_sell <= b.price_buy) continue;
    const hb = Math.max(0, (nowSec - b.date_modified) / 3600), stock = estimate(b.scu_buy, b.scu_buy_avg, hb), q = Math.floor(Math.min(free, stock));
    if (q < 8) continue;
    const plan = boxPlan(q, b, sv.v, tb, sv.tv, s);
    if (!plan || plan.loaded < 8) continue; // aucune taille de caisse commune
    const extra = (tb.id === from.id ? 3 : legMin(from, tb, s).min + handleMin(tb)) + (sv.tv.id === dest.id ? 0 : legMin(dest, sv.tv, s).min + handleMin(sv.tv));
    out.push({ name: b.commodity_name, tb, tv: sv.tv, q: plan.loaded, gain: plan.loaded * (sv.v.price_sell - b.price_buy) * fresh(hb), extra, hb, here: tb.id === from.id, parts: plan.parts, sizes: commonSizes(b, sv.v, tb, sv.tv, s) });
  }
  return out.filter((x) => x.extra <= 20).sort((a, b) => b.gain / (b.extra + 5) - a.gain / (a.extra + 5)).slice(0, 3);
}

/* ---------- Ce que le joueur a vu lui-même du stock ---------- */

/** Un stock que le joueur a vidé en achetant : terminal, marchandise, heure (ms). */
export interface StockSeen { tid: number; cid: number; t: number }

/**
 * L'achat n'a pas rempli la place libre : le terminal n'avait plus rien à vendre (si l'argent ne manquait pas,
 * ce que l'appelant vérifie). `cap` : soute du vaisseau, en SCU.
 */
export function boughtOut(p: Pick<Purchase, 'qty' | 'usedBefore' | 'tid' | 'cid'>, cap: number): boolean {
  return p.tid != null && p.cid != null && p.qty < cap - p.usedBefore - 0.5;
}

/**
 * Les prix d'UEX corrigés par ce que le joueur a vu : un stock qu'il a vidé vaut zéro, daté de son achat,
 * jusqu'à ce qu'UEX publie un relevé plus récent. Les données reçues ne sont pas modifiées.
 */
export function applyStockSeen(data: MarketData, seen: readonly StockSeen[]): MarketData {
  if (!seen.length) return data;
  const last = new Map<string, number>();
  for (const x of seen) last.set(x.tid + '|' + x.cid, Math.max(last.get(x.tid + '|' + x.cid) ?? 0, x.t));
  let changed = false;
  const prices = data.prices.map((p) => {
    const t = last.get(p.id_terminal + '|' + p.id_commodity);
    if (t == null || !(p.price_buy > 0) || p.date_modified * 1000 >= t) return p;
    changed = true;
    return { ...p, scu_buy: 0, date_modified: Math.floor(t / 1000) };
  });
  return changed ? { ...data, prices } : data;
}

/* ---------- Carnet : bilan des ventes ---------- */

/** Une vente, avec ce que le calcul en disait. */
export interface SaleRecord extends Sale {
  realMin?: number;
  predMin?: number;
  /** Profit prudent annoncé aux prix UEX du moment de la vente (noté seulement pour les ventes vues en direct). */
  pProfit?: number | null;
  pBest?: number | null;
}

/** Une ligne par vente, la plus ancienne d'abord, avec ses durées et sa prévision. */
export function saleRecords(sales: readonly Sale[], cal: Calibration, forecasts: Readonly<Record<string, { pProfit: number | null; pBest: number | null } | undefined>> = {}): SaleRecord[] {
  return sales.map((j) => ({ ...j, ...cal.runs.get(j.id), ...forecasts[j.id] }));
}

/** Les ventes d'un même déchargement (même lieu, moins de 15 min d'écart). */
export interface Trip {
  t0: number | null;
  t1: number;
  where: string;
  from?: string;
  qty: number;
  amount: number;
  /** Faux si le prix d'achat d'une des ventes est inconnu. */
  known: boolean;
  profit: number;
  cost: number;
  pProfit?: number | null;
  names: string[];
  sales: SaleRecord[];
  realMin?: number;
  predMin?: number;
}

export function tripsOf(js: readonly SaleRecord[]): Trip[] {
  const out: Trip[] = [];
  for (const j of js) {
    const l = out[out.length - 1];
    if (l && l.where === j.where && j.t - l.t1 < 15 * 60000) {
      l.t1 = j.t; l.qty += j.qty; l.amount += j.amount;
      if (j.profit == null) l.known = false;
      else { l.profit += j.profit; l.cost += j.cost || 0; }
      if (j.pProfit != null) l.pProfit = (l.pProfit || 0) + j.pProfit;
      if (j.tBuy) l.t0 = Math.min(l.t0 || j.tBuy, j.tBuy);
      if (!l.names.includes(j.name)) l.names.push(j.name);
      l.sales.push(j);
    } else {
      out.push({ t0: j.tBuy || null, t1: j.t, where: j.where, from: j.from, qty: j.qty, amount: j.amount, known: j.profit != null, profit: j.profit || 0, cost: j.cost || 0, pProfit: j.pProfit, names: [j.name], sales: [j], realMin: j.realMin, predMin: j.predMin });
    }
  }
  return out;
}

export interface DoneRoute {
  names: string;
  from: string;
  where: string;
  n: number;
  profit: number;
  /** Minutes moyennes ; null si aucune durée mesurée. */
  min: number | null;
  /** Remplissage moyen de la soute (0 à 1). */
  fill: number;
  /** Profit réel sur profit annoncé ; null sans prévision. */
  ratio: number | null;
}

export interface Summary {
  n: number;
  profit: number;
  cost: number;
  roi: number | null;
  /** Heures de séance (coupure après 45 min sans transaction). */
  hours: number;
  perH: number | null;
  /** Part du temps de séance passée chargé. */
  loadedShare: number | null;
  fill: number;
  pRatio: number | null;
  nP: number;
  dRatio: number | null;
  nD: number;
  /** Écart moyen entre le prix payé et le prix relevé par UEX. */
  priceGap: number | null;
  nB: number;
  /** Achats qui n'ont pas rempli la place libre. */
  short: number;
  nBuy: number;
  refusals: number;
  loss: number;
  trips: Trip[];
  routes: DoneRoute[];
}

/**
 * Chiffres tirés du carnet. `cap` : soute du vaisseau, en SCU.
 * `listed` : par achat vu en direct, le prix qu'UEX affichait à ce moment-là.
 */
export function summarize(tr: Pick<Tracking, 'purchases' | 'refusals'>, js: readonly SaleRecord[], cap: number, listed: Readonly<Record<string, number | undefined>> = {}): Summary | null {
  const trips = tripsOf(js).filter((x) => x.known);
  if (!trips.length) return null;
  const sum = <T>(a: readonly T[], f: (x: T) => number | null | undefined) => a.reduce((s, x) => s + (f(x) || 0), 0);
  const profit = sum(trips, (x) => x.profit), cost = sum(trips, (x) => x.cost);
  const ev = [...tr.purchases.map((p) => p.t), ...js.map((j) => j.t)].sort((a, b) => a - b);
  let ses = 0, last = 0, start = 0, n = 0;
  for (const t of ev) {
    if (!last || t - last > 45 * 60000) { if (n > 1) ses += last - start; start = t; n = 0; }
    last = t; n++;
  }
  if (n > 1) ses += last - start;
  const hours = ses / 3600000, loaded = sum(trips, (x) => (x.realMin && x.realMin < 120 ? x.realMin : 0)) / 60;
  const wp = trips.filter((x) => x.pProfit != null && x.pProfit > 0), wd = trips.filter((x) => x.realMin != null && (x.predMin ?? 0) > 0 && x.realMin < 120);
  const buys = tr.purchases.filter((p) => (listed[p.id] ?? 0) > 0);
  const short = tr.purchases.filter((p) => cap - p.usedBefore > 0 && p.qty < cap - p.usedBefore - 1);
  const by = new Map<string, { names: string; from: string; where: string; n: number; profit: number; min: number; nm: number; qty: number; pp: number; pr: number }>();
  for (const x of trips) {
    const names = x.names.join(' + '), from = x.from || '?', where = x.where || '?', k = names + '|' + from + '|' + where;
    const r = by.get(k) || { names, from, where, n: 0, profit: 0, min: 0, nm: 0, qty: 0, pp: 0, pr: 0 };
    r.n++; r.profit += x.profit; r.qty += x.qty;
    if (x.realMin && x.realMin < 120) { r.min += x.realMin; r.nm++; }
    if (x.pProfit != null && x.pProfit > 0) { r.pp += x.pProfit; r.pr += x.profit; }
    by.set(k, r);
  }
  return {
    n: trips.length, profit, cost, roi: cost > 0 ? profit / cost : null, hours,
    perH: hours > 0.2 ? profit / hours : null, loadedShare: hours > 0.2 ? Math.min(1, loaded / hours) : null,
    fill: sum(trips, (x) => Math.min(1, x.qty / cap)) / trips.length,
    pRatio: wp.length ? sum(wp, (x) => x.profit) / sum(wp, (x) => x.pProfit) : null, nP: wp.length,
    dRatio: wd.length ? sum(wd, (x) => x.realMin) / sum(wd, (x) => x.predMin) : null, nD: wd.length,
    priceGap: buys.length ? sum(buys, (p) => p.unit / (listed[p.id] as number) - 1) / buys.length : null, nB: buys.length,
    short: short.length, nBuy: tr.purchases.length, refusals: tr.refusals, loss: trips.filter((x) => x.profit < 0).length, trips,
    routes: [...by.values()].sort((a, b) => b.profit - a.profit).slice(0, 12).map((r) => ({
      names: r.names, from: r.from, where: r.where, n: r.n, profit: r.profit / r.n, min: r.nm ? r.min / r.nm : null,
      fill: Math.min(1, r.qty / (r.n * cap)), ratio: r.pp > 0 ? r.pr / r.pp : null,
    })),
  };
}

/** Ce qu'une route a déjà rapporté au joueur : nombre de fois, profit moyen, minutes moyennes (0 : inconnues). */
export function pastOf(js: readonly SaleRecord[], route: { name: string; tb: UexTerminal; tv: UexTerminal }): { n: number; profit: number; min: number } | null {
  const done = js.filter((j) => j.profit != null && j.name === route.name && j.from === route.tb.nickname && j.where === route.tv.nickname);
  if (!done.length) return null;
  const m = done.filter((j) => j.realMin && j.realMin < 120);
  return { n: done.length, profit: done.reduce((a, j) => a + (j.profit as number), 0) / done.length, min: m.length ? m.reduce((a, j) => a + (j.realMin as number), 0) / m.length : 0 };
}
