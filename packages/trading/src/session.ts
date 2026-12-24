/*
 * La session de commerce : une route choisie, puis la suite qui se déplie seule (ADR 0027).
 *
 * Deux calculs purs, sans réseau, stockage ni horloge :
 * - `planSession` cherche, depuis un lieu et pour un temps de jeu donné, la suite de routes qui rapporte
 *   le plus. C'est un problème de tournée à budget de temps : on le résout par recherche en faisceau,
 *   chaque état étant noté par ce qu'il a déjà gagné plus ce que sa position permet encore de gagner
 *   dans le temps qui reste (la « rente » du lieu, calculée deux trajets à l'avance). Une route qui
 *   paie bien mais laisse le joueur loin de tout est donc battue par une route un peu moins bonne qui
 *   le pose devant la suivante.
 * - `routeProgress` dit où en est la route choisie, d'après les achats et les ventes lus dans le journal.
 *
 * Le plan n'est jamais suivi les yeux fermés : l'app le recalcule à chaque vente, avec les prix du moment
 * et la vraie position. Seul le premier trajet engage le joueur.
 *
 * Aucune valeur de jeu ici : les prix, stocks et durées viennent des routes déjà calculées (`computeRoutes`).
 * Les seuils ci-dessous sont des choix de l'app, pas des règles du jeu.
 */
import { DIST } from './tables';
import { travelMin } from './routes';
import type { DistanceTable, Route, Settings, UexTerminal } from './types';
import type { Tracking } from './suivi';

/** Le goût du risque du joueur : il décide quelles routes ont le droit d'entrer dans la suite. */
export type SessionProfile = 'sur' | 'equilibre' | 'gain';

/** Ce que chaque profil accepte : confiance minimale d'une route (0 à 1) et risque maximal du lieu (0 à 2). */
export const PROFILES: Readonly<Record<SessionProfile, { conf: number; risk: 0 | 1 | 2 }>> = Object.freeze({
  /** Stock et revente presque certains, lieux sans risque. */
  sur: { conf: 0.7, risk: 0 },
  /** Le réglage de toujours : une chance sur deux au moins. */
  equilibre: { conf: 0.5, risk: 1 },
  /** Tout ce que les zones autorisent, même incertain : plus à gagner, plus de trajets qui tournent court. */
  gain: { conf: 0.3, risk: 2 },
});

/** Part de la rente d'un lieu que l'on ose compter pour le temps qui reste (on ne remplit jamais tout). */
const ALPHA = 0.6;
/** Fenêtre de la rente, en minutes : ce qu'un lieu permet de gagner dans l'heure qui suit. */
const WINDOW = 60;
/** Ce que vaut la position de fin pour la session suivante : une demi-heure de sa rente, comptée à moitié. */
const TAIL_MIN = 30, TAIL_WEIGHT = 0.5;
/** Dépassement toléré du temps de jeu : on ne refuse pas un trajet pour quelques minutes. */
const OVERRUN = 0.1;
const BEAM = 30, POOL = 160, MAX_LEGS = 12;

/** Identité d'une route : marchandise, terminal d'achat, terminal de vente. */
export const routeKey = (r: { cid: number; tb: { id: number }; tv: { id: number } }) => `${r.cid}|${r.tb.id}|${r.tv.id}`;
/** Les deux ressources qu'une route consomme : le stock du vendeur et la demande de l'acheteur. */
export const stockKeys = (r: { cid: number; tb: { id: number }; tv: { id: number } }) => [`b|${r.cid}|${r.tb.id}`, `v|${r.cid}|${r.tv.id}`];

export interface SessionOptions {
  /** Temps de jeu restant, en minutes. */
  minutes: number;
  profile?: SessionProfile;
  /** D'où part le joueur ; null : le trajet vers le premier départ n'est pas compté. */
  from?: UexTerminal | null;
  /** Où le joueur veut finir sa session : le temps d'y revenir à vide est gardé sur le temps de jeu. */
  end?: UexTerminal | null;
  /** Stocks et demandes déjà consommés (voir `stockKeys`) : jamais comptés deux fois. */
  used?: Iterable<string>;
  /** Premiers trajets à ne pas reproposer (voir `routeKey`) : sert à offrir plusieurs départs distincts. */
  notFirst?: Iterable<string>;
  distances?: Readonly<DistanceTable>;
}

/** Une suite de routes pour le temps de jeu restant. */
export interface SessionPlan {
  profile: SessionProfile;
  legs: Route[];
  /** Minutes à vide avant chaque trajet (le premier : rejoindre le départ). */
  gaps: number[];
  /** Minutes jusqu'à la dernière vente. */
  t: number;
  /** Profit attendu de toute la suite, en aUEC. */
  p: number;
  /** Confiance du maillon le moins sûr (0 à 1). */
  conf: number;
  /** Plus grosse mise d'un trajet, en aUEC. */
  invest: number;
  /** Minutes pour rentrer au lieu de fin choisi (0 sans lieu de fin). */
  home: number;
  /** Ce que la position de fin permet de gagner ensuite, en aUEC par heure. */
  next: number;
  /** Note qui a classé ce plan : profit attendu plus valeur de la position de fin. */
  score: number;
}

/** Les routes qu'un profil accepte. */
export function routesFor(all: readonly Route[], profile: SessionProfile): Route[] {
  const p = PROFILES[profile];
  return all.filter((r) => r.conf >= p.conf && r.risk <= p.risk && r.exp > 0 && r.core > 0);
}

interface State { legs: Route[]; gaps: number[]; t: number; p: number; used: Set<string>; h: number }

/**
 * La meilleure suite de routes depuis `from` pour `minutes` de jeu ; null si aucun trajet ne tient dans le temps.
 * `all` : toutes les routes calculées (`computeRoutes(...).all`).
 */
export function planSession(all: readonly Route[], s: Settings, opts: SessionOptions): SessionPlan | null {
  const profile = opts.profile ?? 'equilibre', table = opts.distances ?? DIST, K = s.ktime || 1, T = Math.max(0, opts.minutes);
  const pool = routesFor(all, profile).sort((a, b) => b.exp / b.core - a.exp / a.core).slice(0, POOL);
  if (!pool.length) return null;

  // Durée d'un trajet à vide entre deux terminaux, gardée : la recherche la redemande sans cesse.
  const memo = new Map<number, number>();
  const hop = (a: UexTerminal | null | undefined, b: UexTerminal): number => {
    if (!a) return 0;
    if (a.id === b.id) return 0;
    const k = a.id * 100003 + b.id;
    let v = memo.get(k);
    if (v == null) { v = travelMin(a, b, s, table).min * K; memo.set(k, v); }
    return v;
  };
  const home = (t: UexTerminal) => (opts.end ? hop(t, opts.end) : 0);

  // La rente d'un lieu, en aUEC par minute : le meilleur de ce qu'on y gagne dans l'heure, deux trajets à l'avance.
  const r1 = new Map<number, number>(), r2 = new Map<number, number>();
  const rent1 = (x: UexTerminal): number => {
    let v = r1.get(x.id);
    if (v == null) { v = 0; for (const e of pool) v = Math.max(v, e.exp / (hop(x, e.tb) + e.core)); r1.set(x.id, v); }
    return v;
  };
  const rent = (x: UexTerminal): number => {
    let v = r2.get(x.id);
    if (v == null) {
      v = 0;
      for (const e of pool) {
        const d = hop(x, e.tb) + e.core;
        v = Math.max(v, (e.exp + rent1(e.tv) * Math.max(0, WINDOW - d)) / Math.max(WINDOW, d));
      }
      r2.set(x.id, v);
    }
    return v;
  };

  const limit = T * (1 + OVERRUN), banned = new Set(opts.notFirst ?? []);
  const grow = (c: State | null, e: Route): State | null => {
    const last = c ? c.legs[c.legs.length - 1].tv : opts.from, gap = hop(last, e.tb), t = (c ? c.t : 0) + gap + e.core;
    if (t + home(e.tv) > limit) return null;
    const used = new Set(c ? c.used : opts.used ?? []);
    for (const k of stockKeys(e)) used.add(k);
    const p = (c ? c.p : 0) + e.exp;
    return { legs: c ? c.legs.concat(e) : [e], gaps: c ? c.gaps.concat(gap) : [gap], t, p, used, h: p + ALPHA * rent(e.tv) * Math.max(0, T - t - home(e.tv)) };
  };
  const taken = (used: Set<string> | Iterable<string>, e: Route) => { const u = used instanceof Set ? used : new Set(used); return stockKeys(e).some((k) => u.has(k)); };
  const top = (l: State[]) => l.sort((a, b) => b.h - a.h).slice(0, BEAM);
  const value = (c: State) => c.p + (opts.end ? 0 : TAIL_WEIGHT * TAIL_MIN * rent(c.legs[c.legs.length - 1].tv));

  const used0 = new Set(opts.used ?? []);
  let beam = top(pool.filter((e) => !banned.has(routeKey(e)) && !taken(used0, e)).map((e) => grow(null, e)).filter((x): x is State => !!x));
  let best: State | null = null;
  for (let depth = 1; beam.length && depth <= MAX_LEGS; depth++) {
    for (const c of beam) if (!best || value(c) > value(best)) best = c;
    const next: State[] = [];
    for (const c of beam)
      for (const e of pool) {
        if (taken(c.used, e)) continue;
        const n = grow(c, e);
        if (n) next.push(n);
      }
    beam = top(next);
  }
  if (!best) return null;
  const end = best.legs[best.legs.length - 1].tv;
  return {
    profile, legs: best.legs, gaps: best.gaps, t: best.t, p: best.p,
    conf: Math.min(...best.legs.map((l) => l.conf)), invest: Math.max(...best.legs.map((l) => l.investTot || l.invest)),
    home: home(end), next: rent(end) * 60, score: value(best),
  };
}

/**
 * Ce que vaut une route sur toute la session : elle d'abord, puis la meilleure suite depuis son arrivée.
 * Le premier trajet est gardé tel quel, même si le profil ne l'aurait pas choisi.
 */
export function sessionAfter(first: Route, all: readonly Route[], s: Settings, opts: SessionOptions): SessionPlan {
  const profile = opts.profile ?? 'equilibre', T = Math.max(0, opts.minutes), lead = first.tApp + first.core;
  const rest = planSession(all, s, { ...opts, profile, from: first.tv, minutes: Math.max(0, T - lead), used: [...(opts.used ?? []), ...stockKeys(first)], notFirst: undefined });
  const legs = [first, ...(rest?.legs ?? [])];
  let home = rest?.home ?? 0;
  if (!rest && opts.end) home = travelMin(first.tv, opts.end, s, opts.distances ?? DIST).min * (s.ktime || 1);
  return {
    profile, legs, gaps: [first.tApp, ...(rest?.gaps ?? [])], t: lead + (rest?.t ?? 0), p: first.exp + (rest?.p ?? 0),
    conf: Math.min(...legs.map((l) => l.conf)), invest: Math.max(...legs.map((l) => l.investTot || l.invest)),
    home, next: rest?.next ?? 0, score: first.exp + (rest?.score ?? 0),
  };
}

/** Une proposition de départ : un profil et la suite qu'il donne. */
export interface SessionOffer { profile: SessionProfile; plan: SessionPlan }

/**
 * Jusqu'à trois départs à choisir, un par goût du risque (sûr, équilibré, gros gain), tous différents :
 * quand deux profils mènent au même premier trajet, le second donne son meilleur autre départ.
 */
export function sessionOffers(all: readonly Route[], s: Settings, opts: Omit<SessionOptions, 'profile' | 'notFirst'>): SessionOffer[] {
  const out: SessionOffer[] = [], seen: string[] = [];
  for (const profile of ['equilibre', 'sur', 'gain'] as const) {
    const plan = planSession(all, s, { ...opts, profile, notFirst: seen });
    if (!plan) continue;
    seen.push(routeKey(plan.legs[0]));
    out.push({ profile, plan });
  }
  const order: SessionProfile[] = ['sur', 'equilibre', 'gain'];
  return out.sort((a, b) => order.indexOf(a.profile) - order.indexOf(b.profile));
}

/* ---------- Où en est la route choisie ---------- */

/** La route que le joueur a prise, et depuis quand (ms). */
export interface EngagedRoute { cid: number; tb: number; tv: number; at: number }

/** Rejoindre le départ, charger, livrer, vendre, puis faite. */
export type RoutePhase = 'rejoindre' | 'charger' | 'livrer' | 'vendre' | 'faite';

export interface RouteProgress {
  phase: RoutePhase;
  /** SCU de cette marchandise encore en soute. */
  left: number;
  /** SCU vendus depuis que la route est prise. */
  sold: number;
  /** Profit réel des ventes ; null si un achat n'a pas été vu. */
  profit: number | null;
  /** Heure de la dernière vente, en ms ; null avant. */
  soldAt: number | null;
  /** Terminal de la dernière vente (peut différer de l'arrivée prévue). */
  soldTid: number | null;
}

/** Deux terminaux du même lieu : même terminal, même ville ou même station. */
export function samePlace(a: UexTerminal | null | undefined, b: UexTerminal | null | undefined): boolean {
  if (!a || !b) return false;
  return a.id === b.id || (!!a.city_name && a.city_name === b.city_name) || (!!a.space_station_name && a.space_station_name === b.space_station_name);
}

/**
 * Où en est la route prise, d'après le suivi du journal et la position du joueur.
 * Une cargaison achetée avant de prendre la route compte : on peut choisir sa route une fois chargé.
 */
export function routeProgress(e: EngagedRoute, tr: Pick<Tracking, 'cargo' | 'sales'>, here: UexTerminal | null, terms: ReadonlyMap<number, UexTerminal> | null): RouteProgress {
  const left = tr.cargo.filter((l) => l.cid === e.cid).reduce((a, l) => a + l.qty, 0);
  const sales = tr.sales.filter((x) => x.cid === e.cid && x.t >= e.at);
  const sold = sales.reduce((a, x) => a + x.qty, 0), last = sales[sales.length - 1];
  const profit = sales.length && sales.every((x) => x.profit != null) ? sales.reduce((a, x) => a + (x.profit as number), 0) : null;
  const phase: RoutePhase = sold > 0 && left < 1 ? 'faite'
    : left >= 1 ? (samePlace(here, terms?.get(e.tv)) ? 'vendre' : 'livrer')
    : samePlace(here, terms?.get(e.tb)) ? 'charger' : 'rejoindre';
  return { phase, left, sold, profit, soldAt: last ? last.t : null, soldTid: last ? last.tid : null };
}

/** Minutes qu'il reste à passer sur la route prise, selon l'étape où en est le joueur. */
export function minutesLeft(r: Pick<Route, 'tApp' | 'tLoad' | 'tLeg' | 'tUnload'>, phase: RoutePhase): number {
  return phase === 'rejoindre' ? r.tApp + r.tLoad + r.tLeg + r.tUnload : phase === 'charger' ? r.tLoad + r.tLeg + r.tUnload : phase === 'livrer' ? r.tLeg + r.tUnload : phase === 'vendre' ? r.tUnload : 0;
}

/* ---------- Prévu et obtenu : la trace de chaque route prise ---------- */

/** Ce que l'app annonçait d'une route au moment où le joueur l'a prise. */
export interface Forecast {
  /** SCU visés et SCU attendus au chargement. */
  qty: number; qE: number;
  /** Chance annoncée d'avoir tout le stock (null sans historique), confiance globale, chance de revente. */
  pFull: number | null; conf: number; pSell: number | null;
  /** Dernier stock relevé, âge du relevé d'achat et de vente en heures. */
  stockSeen: number; hb: number; hv: number;
  /** Prix d'achat affiché, prix de vente prudent et affiché, par SCU. */
  pb: number; pvE: number; pv: number;
  /** Profit attendu et profit prudent soute pleine, en aUEC. */
  exp: number; profit: number;
  /** Minutes de l'achat à la vente. */
  core: number;
}

/** Ce qui s'est vraiment passé. */
export interface Outcome {
  /** SCU achetés et prix payé par SCU. */
  bought: number; paid: number | null;
  /** SCU vendus et prix touché par SCU. */
  sold: number; got: number | null;
  /** Profit réel ; null si un achat n'a pas été vu. */
  profit: number | null;
  /** Minutes du premier achat à la dernière vente ; null si l'achat n'a pas été vu. */
  minutes: number | null;
  /** Vendu ailleurs qu'à l'arrivée prévue. */
  elsewhere: boolean;
}

/** Une route prise : ce qui était annoncé, puis ce qui a été obtenu (absent tant qu'elle n'est pas finie). */
export interface ForecastTrace {
  /** Heure à laquelle la route a été prise, en ms. */
  at: number;
  cid: number; tb: number; tv: number;
  name: string; from: string; to: string;
  profile: SessionProfile;
  /** Lancée par un achat en jeu, sans clic dans l'app. */
  auto: boolean;
  forecast: Forecast;
  outcome?: Outcome;
  /** Lâchée avant la vente. */
  dropped?: boolean;
}

/** Ce que l'app annonce d'une route, à garder au moment du choix. */
export function forecastOf(r: Route): Forecast {
  return { qty: r.qty, qE: r.qE, pFull: r.pFull, conf: r.conf, pSell: r.pSell, stockSeen: r.stockSeen, hb: r.hb, hv: r.hv, pb: r.pb, pvE: r.pvE, pv: r.pv, exp: r.exp, profit: r.profit, core: r.core };
}

/** Ce qui s'est passé pour la route prise, d'après le suivi du journal. */
export function outcomeOf(e: EngagedRoute, tr: Pick<Tracking, 'purchases' | 'sales'>): Outcome {
  const sales = tr.sales.filter((x) => x.cid === e.cid && x.t >= e.at);
  // Les achats de cette marchandise depuis la prise de la route, ou ceux des lots vendus quand elle a été prise une fois chargé.
  const since = Math.min(e.at, ...sales.map((x) => x.tBuy ?? e.at));
  const buys = tr.purchases.filter((p) => p.cid === e.cid && p.t >= since - 1 && (!sales.length || p.t <= sales[sales.length - 1].t));
  const bought = buys.reduce((a, p) => a + p.qty, 0), sold = sales.reduce((a, x) => a + x.qty, 0);
  const last = sales[sales.length - 1];
  return {
    bought, paid: bought > 0 ? buys.reduce((a, p) => a + p.total, 0) / bought : null,
    sold, got: sold > 0 ? sales.reduce((a, x) => a + x.amount, 0) / sold : null,
    profit: sales.length && sales.every((x) => x.profit != null) ? sales.reduce((a, x) => a + (x.profit as number), 0) : null,
    minutes: buys.length && last ? (last.t - buys[0].t) / 60000 : null,
    elsewhere: !!last && last.tid != null && last.tid !== e.tv,
  };
}

/** Une tranche de chance annoncée, et ce qui s'est passé pour les routes de cette tranche. */
export interface ReviewBucket { from: number; to: number; n: number; announced: number; full: number }

export interface ForecastReview {
  /** Routes finies et comparables. */
  n: number;
  /** Par tranche de « stock suffisant » annoncé : combien de fois la quantité visée a vraiment été chargée (à 5 % près). */
  stock: ReviewBucket[];
  /** SCU chargés sur SCU visés, et sur SCU attendus. */
  loadVsAim: number | null; loadVsExpected: number | null;
  /** Profit réel sur profit attendu. */
  profit: number | null;
  /** Prix payé sur prix d'achat affiché, prix touché sur prix de vente prudent. */
  paid: number | null; got: number | null;
  /** Durée réelle sur durée annoncée. */
  minutes: number | null;
}

/** Ce que valent les annonces de l'app, mesuré sur les routes finies. */
export function reviewForecasts(traces: readonly ForecastTrace[]): ForecastReview {
  const done = traces.filter((t) => t.outcome && t.outcome.bought > 0);
  const ratio = (num: (t: ForecastTrace) => number | null | undefined, den: (t: ForecastTrace) => number | null | undefined): number | null => {
    let a = 0, b = 0;
    for (const t of done) { const x = num(t), y = den(t); if (x != null && y != null && y > 0) { a += x; b += y; } }
    return b > 0 ? a / b : null;
  };
  const stock: ReviewBucket[] = [[0, 0.5], [0.5, 0.8], [0.8, 1.01]].map(([from, to]) => {
    const l = done.filter((t) => { const p = t.forecast.pFull ?? t.forecast.conf; return p >= from && p < to; });
    return { from, to: Math.min(1, to), n: l.length, announced: l.length ? l.reduce((a, t) => a + (t.forecast.pFull ?? t.forecast.conf), 0) / l.length : 0, full: l.filter((t) => t.outcome!.bought >= t.forecast.qty * 0.95).length };
  });
  return {
    n: done.length, stock,
    loadVsAim: ratio((t) => t.outcome!.bought, (t) => t.forecast.qty), loadVsExpected: ratio((t) => t.outcome!.bought, (t) => t.forecast.qE),
    profit: ratio((t) => t.outcome!.profit, (t) => (t.outcome!.profit != null ? t.forecast.exp : null)),
    paid: ratio((t) => t.outcome!.paid, (t) => (t.outcome!.paid != null ? t.forecast.pb : null)),
    got: ratio((t) => t.outcome!.got, (t) => (t.outcome!.got != null ? t.forecast.pvE : null)),
    minutes: ratio((t) => t.outcome!.minutes, (t) => (t.outcome!.minutes != null ? t.forecast.core : null)),
  };
}
