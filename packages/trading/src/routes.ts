/*
 * Calcul des routes de commerce et des enchaînements de trajets.
 *
 * Origine : copilote-sc.html v1 (« Copilote SC v1 », <script> des lignes 250-575 : fresh, sane,
 * estimate, isGate, riskOf, dist, kind, travelMin, handleMin, sizesOf, boxPlan, loadMin, effBudget,
 * priceStats, prudSell, prudBuy, allowed, computeRoutes, histFor, sellHistFor, computePlans).
 * Formules, seuils et ordre des opérations sont repris à l'identique : les tests comparent ce port
 * à une copie littérale de la v1 (tests/reference-v1.js).
 *
 * Ce qui a changé :
 * - plus aucune globale : DATA, S, HIST, DIST et Date.now() deviennent des paramètres explicites
 *   (`data`, `s`, `ctx.hist`, `ctx.distances`, `ctx.nowMs`) ;
 * - travelMin lisait les réglages quantum dans la globale S : il les lit dans le `s` reçu
 *   (dans la v1, S et s étaient le même objet) ;
 * - computePlans lisait DATA.terms pour la position du joueur : il reçoit `terms` ;
 * - histFor / sellHistFor reçoivent l'historique et l'heure ; dans computeRoutes, l'heure vaut
 *   `ctx.nowMs`, sinon nowSec × 1000 (la v1 appelait computeRoutes avec Date.now()/1000) ;
 * - aucun DOM, réseau ni localStorage : le chargement de l'historique (ensureHist), des vaisseaux,
 *   la lecture du Game.log et l'affichage restent hors de ce paquet.
 */
import { DIST, UEE } from './tables';
import type {
  BoxPlan,
  Distance,
  DistanceTable,
  HistStore,
  MarketData,
  MixItem,
  PriceStats,
  PrudentBuy,
  PrudentSell,
  Route,
  RouteContext,
  RouteList,
  Settings,
  TerminalKind,
  Travel,
  TripPlan,
  UexPrice,
  UexTerminal,
} from './types';

/** Réglages par défaut de la v1 (objet S avant lecture du localStorage). */
export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  maxbox: 32,
  ktime: 1,
  kn: 0,
  cap: 288,
  budget: 1000000,
  pos: '',
  zone: 0,
  riskcap: 100000,
  auto: false,
  gate: true,
  hidelow: true,
  sort: 'eph',
  tab: 'routes',
});

/** Renvoie une copie modifiable des réglages par défaut, complétée par `over`. */
export function defaultSettings(over: Partial<Settings> = {}): Settings {
  return { ...DEFAULT_SETTINGS, ...over };
}

/* ---------- Calcul ---------- */

/** Poids de fraîcheur d'un relevé vieux de `h` heures : 1 jusqu'à 6 h, puis décroissance (plancher 0,05). */
export function fresh(h: number): number {
  return h <= 6 ? 1 : Math.max(0.05, Math.exp(-(h - 6) / 60));
}

/** Écarte les saisies aberrantes : garde v si 0 < v < 200 000, sinon 0. */
export function sane(v: number | null | undefined): number {
  return v != null && v > 0 && v < 200000 ? v : 0;
}

/** Stock ou demande estimés prudemment à partir du dernier relevé, de la moyenne et de l'âge (h). */
export function estimate(last: number | null | undefined, avg: number | null | undefined, h: number): number {
  const l = sane(last), a = sane(avg);
  const f = fresh(h);
  if (l > 0) return f * l + (1 - f) * (a > 0 ? Math.min(l, a) : l * 0.5);
  return (1 - f) * a * 0.5;
}

/** Terminal situé à une station Gateway. */
export function isGate(t: UexTerminal): boolean {
  return /gateway/i.test(t.orbit_name || '') || /gateway/i.test(t.nickname || '');
}

/** Risque d'un terminal : 0 faible, 1 moyen (Gateway), 2 élevé (hors Stanton ou hors UEE). */
export function riskOf(t: UexTerminal): 0 | 1 | 2 {
  if (t.star_system_name !== 'Stanton') return 2;
  if (t.faction_name !== UEE) return 2;
  return isGate(t) ? 1 : 0;
}

/** Distance entre deux terminaux, en Gm ; valeur par défaut (45 ou 120) si l'orbite manque dans la table. */
export function dist(a: UexTerminal, b: UexTerminal, table: Readonly<DistanceTable> = DIST): Distance {
  if (a.id_orbit === b.id_orbit) return { gm: 0, known: true };
  const k = Math.min(a.id_orbit, b.id_orbit) + '-' + Math.max(a.id_orbit, b.id_orbit);
  if (k in table) return { gm: table[k], known: true };
  return { gm: a.star_system_name === b.star_system_name ? 45 : 120, known: false };
}

/* ---------- Modèle de temps (déterministe, en minutes) ----------
   run = kiosque + chargement + départ + quantum + arrivée + déchargement + kiosque
   Constantes calées sur un run réel du journal (Quartz, Shubin SAL-2 -> Pyro Gateway, 12 caisses de 24 : 26 min),
   puis corrigées par s.ktime, recalculé à chaque vente détectée. */

/** Gm par minute en quantum (valeur moyenne). */
export const QSPEED = 12;
/** Minutes pour arriver et repartir selon le type de lieu. */
export const ARRIVE: Readonly<Record<TerminalKind, number>> = Object.freeze({ city: 8, station: 5, surface: 4 });
export const DEPART: Readonly<Record<TerminalKind, number>> = Object.freeze({ city: 6, station: 3, surface: 4 });

/** Type de lieu : ville, station ou surface. */
export function kind(t: UexTerminal): TerminalKind {
  return t.city_name
    ? 'city'
    : t.space_station_name || /(-L[1-5]|Gateway.*|Harbor|Point|Tressler|Seraphim|GrimHEX)$/.test(t.nickname || '')
      ? 'station'
      : 'surface';
}

/** Minutes de trajet entre deux terminaux (départ + quantum + arrivée, +6 min de saut entre systèmes). */
export function travelMin(a: UexTerminal, b: UexTerminal, s: Settings, table: Readonly<DistanceTable> = DIST): Travel {
  if (a.id === b.id) return { min: 0, known: true, gm: 0 };
  if ((a.city_name && a.city_name === b.city_name) || (a.space_station_name && a.space_station_name === b.space_station_name))
    return { min: 3, known: true, gm: 0 };
  const d = dist(a, b, table),
    qt = a.id_orbit === b.id_orbit ? 3 : s.qn ? 0.5 + d.gm / (s.qeff as number) : 1 + (s.spool || 7) / 60 + d.gm / (s.qspeed || QSPEED);
  return { min: DEPART[kind(a)] + qt + ARRIVE[kind(b)] + (a.star_system_name !== b.star_system_name ? 6 : 0), known: d.known, gm: d.gm };
}

/** Alias de la v1. */
export const legMin = travelMin;

/** Minutes de manutention à un terminal (estimation simple pour le suivi en direct). */
export function handleMin(t: UexTerminal): number {
  return t.is_auto_load ? 4.5 : 7;
}

/** Tailles de caisse d'une chaîne "1,2,4…" ; toutes les tailles si la chaîne est vide. */
export function sizesOf(str: string | null | undefined): number[] {
  const a = String(str || '').split(',').map(Number).filter((x) => x > 0);
  return a.length ? a : [1, 2, 4, 8, 16, 24, 32];
}

/** Caisses utilisables à l'achat ET à la vente ET par le vaisseau ; null si aucune taille commune. */
export function boxPlan(
  qty: number,
  buyRow: Pick<UexPrice, 'container_sizes'>,
  sellRow: Pick<UexPrice, 'container_sizes'>,
  tb: UexTerminal,
  tv: UexTerminal,
  s: Pick<Settings, 'maxbox'>,
): BoxPlan | null {
  const lim = Math.min(s.maxbox || 32, tb.max_container_size || 32, tv.max_container_size || 32),
    sv = new Set(sizesOf(sellRow.container_sizes));
  const sizes = sizesOf(buyRow.container_sizes).filter((x) => x <= lim && sv.has(x)).sort((a, b) => b - a);
  if (!sizes.length) return null;
  let left = Math.floor(qty), n = 0, secs = 0;
  const parts: string[] = [];
  for (const z of sizes) {
    const k = Math.floor(left / z);
    if (k > 0) { n += k; secs += k * (12 + 0.6 * z); left -= k * z; parts.push(k + ' × ' + z); }
  }
  return { n, secs, parts, loaded: Math.floor(qty) - left, big: sizes[0] };
}

/** Minutes de chargement (selling=false) ou de déchargement (selling=true) à un terminal. */
export function loadMin(t: UexTerminal, plan: BoxPlan, selling: boolean): number {
  return 1 + (t.is_auto_load ? 3.5 : 1.5 + (plan.secs / 60) * (selling ? 0.85 : 1));
}

/** Budget effectif : le plus petit du budget et du solde quand les deux sont connus. */
export function effBudget(s: Pick<Settings, 'budget' | 'wallet' | 'reserve'>): number {
  // La réserve se retire du solde connu ; il reste au moins 1 aUEC, sinon le solde passerait pour inconnu.
  const wallet = (s.wallet ?? 0) > 0 && (s.reserve ?? 0) > 0 ? Math.max(1, (s.wallet as number) - (s.reserve as number)) : (s.wallet ?? 0);
  return wallet > 0 ? (s.budget > 0 ? Math.min(s.budget, wallet) : wallet) : s.budget;
}

/** Moyenne et pire prix connus (historique UEX s'il a au moins 3 relevés, sinon marge forfaitaire). */
export function priceStats(
  tid: number,
  cid: number,
  row: Pick<UexPrice, 'price_buy' | 'price_sell' | 'price_buy_avg' | 'price_sell_avg'>,
  side: 'buy' | 'sell',
  hist: HistStore = {},
): PriceStats {
  const h = hist[tid + '|' + cid], a = h && (side === 'sell' ? h.ps : h.pbs);
  if (a && a.length >= 3) {
    const av = a.reduce((x, y) => x + y, 0) / a.length;
    return { av, ext: side === 'sell' ? Math.min(...a) : Math.max(...a), known: true };
  }
  const last = side === 'sell' ? row.price_sell : row.price_buy,
    avg = (side === 'sell' ? row.price_sell_avg : row.price_buy_avg) as number,
    av = avg > 0 ? avg : last;
  return { av, ext: side === 'sell' ? Math.min(last, av) * 0.94 : Math.max(last, av) * 1.03, known: false };
}

/** Prix de vente prudent (entre le pire et la moyenne, selon s.kpos). */
export function prudSell(v: UexPrice, cid: number, s: Pick<Settings, 'kpos'>, hist: HistStore = {}): PrudentSell {
  const st = priceStats(v.id_terminal, cid, v, 'sell', hist), k = s.kpos == null ? 0.5 : s.kpos;
  return { p: Math.min(v.price_sell, st.ext + k * (st.av - st.ext)), min: Math.min(st.ext, v.price_sell), av: st.av, known: st.known };
}

/** Prix d'achat prudent (entre le pire et la moyenne, selon s.kpos). */
export function prudBuy(b: UexPrice, cid: number, s: Pick<Settings, 'kpos'>, hist: HistStore = {}): PrudentBuy {
  const st = priceStats(b.id_terminal, cid, b, 'buy', hist), k = s.kpos == null ? 0.5 : s.kpos;
  return { p: Math.max(b.price_buy, st.ext - k * (st.ext - st.av)), max: Math.max(st.ext, b.price_buy), known: st.known };
}

/** Terminal autorisé par les réglages (zone, Gateway, chargement automatique). */
export function allowed(t: UexTerminal | null | undefined, s: Pick<Settings, 'zone' | 'gate' | 'auto'>): boolean {
  if (!t || !t.is_available_live) return false;
  const sys = t.star_system_name;
  if (sys === 'Pyro' && s.zone < 2) return false;
  if (sys === 'Nyx' && s.zone < 1) return false;
  if (sys !== 'Stanton' && sys !== 'Nyx' && sys !== 'Pyro') return false;
  if (sys === 'Stanton' && t.faction_name !== UEE && s.zone < 2) return false;
  if (s.gate && isGate(t)) return false;
  if (s.auto && !t.is_auto_load) return false;
  return true;
}

/* ---------- Historique des stocks ---------- */

/** Durée après laquelle la v1 rechargeait un historique (3 h, en ms). */
export const HFRESH = 3 * 3600 * 1000;
/** Durée au-delà de laquelle un historique est ignoré (24 h, en ms). */
export const HMAX = 24 * 3600 * 1000;

/** Stocks à l'achat relevés pour un couple terminal/marchandise, ou null si absent ou périmé. */
export function histFor(hist: HistStore, t: number, c: number, nowMs: number): number[] | null {
  const h = hist[t + '|' + c];
  return h && nowMs - h.at < HMAX ? (h.s as number[]) : null;
}

/** Relevés de vente [demande, remplissage] pour un couple terminal/marchandise, ou null. */
export function sellHistFor(hist: HistStore, t: number, c: number, nowMs: number): Array<[number, number]> | null {
  const h = hist[t + '|' + c];
  return h && h.v && nowMs - h.at < HMAX ? h.v : null;
}

/**
 * Durée de vie d'un relevé, en heures : le poids du dernier relevé vaut exp(-âge / durée de vie).
 * La v1 donnait 6 h à tous. Avec `stockModel` 2, un stock que l'historique montre souvent insuffisant
 * (`rate` = part des relevés qui suffisaient) perd sa valeur bien plus vite : 6 h × rate², entre 45 min et 6 h.
 * Vu en jeu le 24 déc. 2026 : 1 005 SCU relevés deux heures plus tôt, 160 sur place, alors que 6 relevés sur 10
 * étaient déjà sous le besoin. Choix de l'app, pas une règle du jeu.
 */
export function readingLife(rate: number, s: Pick<Settings, 'stockModel'>): number {
  return s.stockModel === 2 ? Math.max(0.75, Math.min(6, 6 * rate * rate)) : 6;
}

/* ---------- Routes ---------- */

/**
 * Toutes les routes achat → vente possibles, notées (confiance, profit attendu, durée).
 * Renvoie la meilleure route par couple (produit, terminal d'achat), avec `alts` et `planB` ;
 * la liste complète est dans `.all`. `nowSec` : heure courante en secondes Unix.
 */
export function computeRoutes(data: MarketData, s: Settings, nowSec: number, ctx: RouteContext = {}): RouteList {
  const { prices, terms, comms } = data;
  const hist = ctx.hist ?? {}, nowMs = ctx.nowMs ?? nowSec * 1000, table = ctx.distances ?? DIST;
  const posT = s.pos ? terms.get(Number(s.pos)) : null;
  const byC = new Map<number, { buy: UexPrice[]; sell: UexPrice[] }>();
  const noC = new Set(s.avoidC ?? []), noT = new Set(s.avoidT ?? []);
  for (const p of prices) {
    const t = terms.get(p.id_terminal), c = comms.get(p.id_commodity);
    if (!c || c.is_illegal || c.is_temporary || !allowed(t, s)) continue;
    if (noC.has(p.id_commodity) || noT.has(p.id_terminal)) continue; // écarté par le joueur
    let e = byC.get(p.id_commodity);
    if (!e) { e = { buy: [], sell: [] }; byC.set(p.id_commodity, e); }
    if (p.price_buy > 0) e.buy.push(p);
    if (p.price_sell > 0) e.sell.push(p);
  }
  const all: Route[] = [];
  for (const [cid, e] of byC) {
    for (const b of e.buy) {
      const tb = terms.get(b.id_terminal) as UexTerminal, hb = Math.max(0, (nowSec - b.date_modified) / 3600);
      const lastStock = sane(b.scu_buy), stock = estimate(b.scu_buy, b.scu_buy_avg, hb);
      const H = histFor(hist, b.id_terminal, cid, nowMs);
      if (stock < 1 && !(H && H.length)) continue;
      for (const v of e.sell) {
        if (v.id_terminal === b.id_terminal || v.price_sell <= b.price_buy) continue;
        const tv = terms.get(v.id_terminal) as UexTerminal, hv = Math.max(0, (nowSec - v.date_modified) / 3600);
        // demande à l'arrivée : niveau de remplissage de l'acheteur (1 vide ... 7 plein) appliqué à sa capacité estimée
        const HV = sellHistFor(hist, v.id_terminal, cid, nowMs);
        const capEst = Math.max(sane(v.scu_sell), sane(v.scu_sell_avg), HV && HV.length ? Math.max(...HV.map((x) => x[0])) : 0);
        const demOf = (st: number): number | null => (st > 0 ? (capEst > 0 ? capEst * (1 - (st - 0.5) / 7) : st <= 4 ? Infinity : 0) : null);
        const demNow = demOf(v.status_sell || 0), demKnown = demNow != null;
        const dem = demKnown && hv <= 24 ? (demNow as number) : Infinity;
        // need : ce que tu voudrais charger si le stock était là
        const bud = effBudget(s), need = Math.floor(Math.min(s.cap, dem, bud > 0 ? bud / b.price_buy : Infinity));
        if (need < 1) continue;
        const PS = prudSell(v, cid, s, hist), PB = prudBuy(b, cid, s, hist), unit = PS.p - PB.p;
        if (unit <= 0) continue;
        const invest = need * b.price_buy, profit = need * unit, best = need * (v.price_sell - b.price_buy), worst = need * (PS.min - PB.max);
        const risk = Math.max(riskOf(tb), riskOf(tv));
        if (risk === 2 && invest > s.riskcap) continue;
        let cs = Math.pow(fresh(hv), 0.4) * (demKnown ? 1 : 0.85), pSell: number | null = null, sN = 0, sK = 0; // confiance côté vente
        if (HV && HV.length) {
          const ds = HV.map((x) => demOf(x[1])).filter((x): x is number => x != null);
          sN = ds.length;
          if (sN) {
            sK = ds.filter((x) => x >= need).length;
            const rate = (sK + 1) / (sN + 2), w = demKnown ? Math.exp(-hv / readingLife(rate, s)) : 0;
            pSell = demKnown && (demNow as number) >= need ? w + (1 - w) * rate : (1 - w) * rate;
            cs = pSell;
          }
        }
        let pFull: number | null = null, qE: number, conf: number, hN = 0, hK = 0;
        if (H && H.length) { // historique réel des relevés
          hN = H.length;
          hK = H.filter((x) => x >= need).length;
          const rate = (hK + 1) / (hN + 2);
          const hs = H.map((x) => Math.min(need, x)).sort((a, z) => a - z),
            lo = hs.slice(0, Math.max(1, Math.ceil(hs.length / 2))),
            fill = lo.reduce((a, x) => a + x, 0) / lo.length; // prudent : moyenne de la moitié basse des relevés
          const ok = lastStock >= need;
          const w = Math.exp(-hb / readingLife(rate, s)) * (ok ? 0.5 + 0.5 * Math.min(1, lastStock / (3 * need)) : 1);
          pFull = ok ? w + (1 - w) * rate : (1 - w) * rate;
          qE = w * Math.min(need, lastStock) + (1 - w) * fill;
          conf = pFull * cs;
        } else { // estimation sans historique
          qE = Math.min(need, stock) * Math.max(0.25, Math.pow(fresh(hb), 0.5)); // sans historique, un vieux relevé ne vaut pas grand-chose
          const margin = 0.6 + 0.4 * Math.min(1, lastStock / (2 * need));
          conf = Math.pow(fresh(hb), 0.6) * margin * cs * (qE / need);
        }
        if (qE < 1) continue;
        const plan = boxPlan(need, b, v, tb, tv, s);
        if (!plan || plan.loaded < 1) continue; // aucune taille de caisse commune : route impossible
        const K = s.ktime || 1, leg = travelMin(tb, tv, s, table), app = posT ? travelMin(posT, tb, s, table) : { min: 0, known: true };
        const tLoad = loadMin(tb, plan, false) * K, tLeg = leg.min * K, tUnload = loadMin(tv, plan, true) * K, tApp = app.min * K;
        const core = tLoad + tLeg + tUnload, minutes = tApp + core;
        // exp, eph et roi sont posés plus bas, comme dans la v1
        all.push({
          plan, core, tLoad, tLeg, tUnload, tApp, pSell, sN, sK, cid, name: b.commodity_name, tb, tv, qty: need, qE, unit, invest, profit, risk, conf, cs, pFull, hN, hK, hb, hv, stockSeen: lastStock, demKnown,
          minutes, distKnown: leg.known && app.known, fill: need / s.cap, pb: b.price_buy, pv: v.price_sell, best, worst, pvE: PS.p, pvMin: PS.min, pKnown: PS.known, bud, base: cs * qE * unit,
        } as Route);
      }
    }
  }
  // plan B : meilleur autre produit au même terminal d'achat
  const bestAt = new Map<number, Route[]>();
  for (const r of all) {
    const k = r.tb.id;
    let l = bestAt.get(k);
    if (!l) { l = []; bestAt.set(k, l); }
    const i = l.findIndex((x) => x.cid === r.cid);
    if (i < 0) l.push(r); else if (r.base > l[i].base) l[i] = r;
  }
  for (const l of bestAt.values()) l.sort((x, y) => y.base - x.base);
  // meilleur acheteur par couple (produit, terminal d'achat) ; les suivants deviennent des alternatives
  const groups = new Map<string, Route[]>();
  for (const r of all) {
    const k = r.cid + '|' + r.tb.id;
    let g = groups.get(k);
    if (!g) { g = []; groups.set(k, g); }
    g.push(r);
  }
  const out = [] as unknown as RouteList;
  for (const g of groups.values()) {
    g.sort((x, y) => y.base / y.minutes - x.base / x.minutes);
    const r = g[0];
    r.alts = g.slice(1, 3);
    r.planB = (bestAt.get(r.tb.id) || []).find((x) => x.cid !== r.cid) || null;
    out.push(r);
  }
  const byPair = new Map<string, Route[]>(); // soute mixte : autres produits du même vendeur repris par le même acheteur
  for (const r of all) {
    const k = r.tb.id + '|' + r.tv.id;
    let g = byPair.get(k);
    if (!g) { g = []; byPair.set(k, g); }
    g.push(r);
  }
  for (const g of byPair.values()) g.sort((x, y) => y.unit * y.cs - x.unit * x.cs);
  for (const r of all) { // profit attendu de chaque trajet, soute mixte ou plan B compris
    const pB = (bestAt.get(r.tb.id) || []).find((x) => x.cid !== r.cid) || null;
    if (!r.planB) r.planB = pB;
    let free = s.cap - r.qE, bud = (r.bud > 0 ? r.bud : Infinity) - r.qE * r.pb, gain = 0;
    const mix: MixItem[] = [];
    if (free >= 8)
      for (const o of byPair.get(r.tb.id + '|' + r.tv.id) as Route[]) {
        if (o.cid === r.cid) continue;
        const q = Math.floor(Math.min(free, o.qE, bud / o.pb));
        if (q < 8) continue;
        free -= q; bud -= q * o.pb; gain += q * o.unit * o.cs;
        mix.push({ name: o.name, q, pb: o.pb, cid: o.cid });
        if (mix.length >= 2 || free < 8) break;
      }
    if (mix.length) {
      r.mix = mix; r.exp = r.base + gain; r.minutes += 2 * mix.length * (s.ktime || 1); r.fillE = (s.cap - free) / s.cap;
      r.investTot = r.qE * r.pb + mix.reduce((a, m) => a + m.q * m.pb, 0);
      r.conf = Math.max(r.conf, Math.min(0.95, r.fillE * r.cs * 0.9 * Math.pow(fresh(r.hb), 0.25))); // un relevé d'achat ancien pèse sur la confiance
    } else r.exp = r.base + (1 - r.qE / r.qty) * 0.5 * (pB ? pB.base : 0);
    r.eph = r.exp / (r.minutes / 60);
    r.roi = r.invest > 0 ? r.exp / (r.investTot || r.invest) : 0;
  }
  out.all = all;
  return out;
}

/* ---------- Plans à plusieurs trajets (recherche en faisceau, profit attendu par heure) ---------- */

/**
 * Jusqu'à 5 enchaînements de 2 ou 3 trajets, classés par profit attendu par heure.
 * `terms` sert à retrouver la position du joueur (s.pos) ; null : pas de trajet d'approche.
 */
export function computePlans(
  rs: Pick<RouteList, 'all'> | Route[],
  s: Settings,
  terms: Map<number, UexTerminal> | null = null,
  ctx: Pick<RouteContext, 'distances'> = {},
): TripPlan[] {
  const all = (rs as Partial<RouteList>).all || [];
  if (!all.length) return [];
  const table = ctx.distances ?? DIST;
  const K = s.ktime || 1, posT = s.pos && terms ? terms.get(Number(s.pos)) : null;
  const E = all.filter((r) => !s.hidelow || r.conf >= 0.5).sort((a, b) => b.exp / b.core - a.exp / a.core).slice(0, 160);
  const start = (e: Route): TripPlan => ({
    legs: [e],
    gaps: [posT ? travelMin(posT, e.tb, s, table).min * K : 0],
    t: (posT ? travelMin(posT, e.tb, s, table).min * K : 0) + e.core,
    p: e.exp,
  });
  const rate = (c: TripPlan) => c.p / c.t, top = (l: TripPlan[], n: number) => l.sort((a, b) => rate(b) - rate(a)).slice(0, n);
  let beam = top(E.map(start), 40);
  const found: TripPlan[] = [];
  for (let depth = 2; depth <= 3; depth++) {
    const next: TripPlan[] = [];
    for (const c of beam) {
      const last = c.legs[c.legs.length - 1];
      for (const e of E) {
        if (c.legs.some((l) => l.cid === e.cid && (l.tb.id === e.tb.id || l.tv.id === e.tv.id))) continue; // stock ou demande déjà consommés
        const gap = last.tv.id === e.tb.id ? 0 : travelMin(last.tv, e.tb, s, table).min * K;
        next.push({ legs: c.legs.concat(e), gaps: c.gaps.concat(gap), t: c.t + gap + e.core, p: c.p + e.exp });
      }
    }
    beam = top(next, 40);
    found.push(...beam.slice(0, 12));
  }
  const out: TripPlan[] = [], seen = new Set<string>();
  for (const c of top(found, found.length)) {
    const k = c.legs[0].cid + '|' + c.legs[0].tb.id + '|' + c.legs.length;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
    if (out.length >= 5) break;
  }
  return out;
}
