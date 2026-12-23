/*
 * Ce que l'écran montre du calcul des routes : le tri choisi, les doublons retirés, les meilleures seulement,
 * et pour chaque arrivée la route à enchaîner sans repartir à vide. Port de renderRoutes (copilote-sc.html v1).
 */
import type { Route, RouteList, RouteSortKey } from './types';

export interface RankOptions {
  sort?: RouteSortKey;
  /** Masquer les routes à confiance < 50 %. */
  hidelow?: boolean;
  /** Nombre de routes gardées (15 dans la v1). */
  max?: number;
}

export interface Ranking {
  /** Les routes à montrer, dans l'ordre. */
  routes: Route[];
  /** Nombre de routes possibles avant le tri et les filtres d'affichage. */
  total: number;
  /** Les 30 premières après tri : celles dont l'historique mérite d'être chargé. */
  head: Route[];
  /** Tout le calcul trié (sert aux enchaînements). */
  sorted: Route[];
}

/** Trie et réduit le résultat de `computeRoutes` à ce qui s'affiche. */
export function rankRoutes(rs: RouteList | readonly Route[], { sort = 'eph', hidelow = false, max = 15 }: RankOptions = {}): Ranking {
  const val = (r: Route) => Number((r as unknown as Record<string, unknown>)[sort]) || 0;
  const sorted = [...rs].sort((a, b) => (sort === 'conf' ? b.conf - a.conf || b.exp - a.exp : val(b) - val(a)));
  let list = hidelow ? sorted.filter((r) => r.conf >= 0.5) : sorted;
  // Deux routes du même départ vers la même arrivée avec la même soute mixte disent la même chose.
  const seen = new Set<string>();
  list = list.filter((r) => {
    const k = r.tb.id + '|' + r.tv.id + '|' + [r.name, ...(r.mix || []).map((m) => m.name)].sort().join('+');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { routes: list.slice(0, max), total: rs.length, head: sorted.slice(0, 30), sorted };
}

/** Pour chaque orbite, la meilleure route fiable qui en part : de quoi enchaîner sans trajet à vide. */
export function nextFrom(routes: readonly Route[]): Map<number, Route> {
  const out = new Map<number, Route>();
  for (const r of routes) {
    const c = out.get(r.tb.id_orbit);
    if (r.conf >= 0.5 && (!c || r.exp > c.exp)) out.set(r.tb.id_orbit, r);
  }
  return out;
}

/** La route à proposer après `r` ; null s'il n'y en a pas ou si c'est le simple retour du même produit. */
export function followUp(r: Route, next: ReadonlyMap<number, Route>): Route | null {
  const n = next.get(r.tv.id_orbit);
  return n && !(n.cid === r.cid && n.tv.id === r.tb.id) ? n : null;
}

/** Niveau de confiance d'une part (0 à 1) : sûr, moyen, faible. */
export function confLevel(c: number): 'hi' | 'mid' | 'lo' {
  return c >= 0.7 ? 'hi' : c >= 0.4 ? 'mid' : 'lo';
}
