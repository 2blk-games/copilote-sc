// La session de commerce : la route que le joueur a prise, où il en est, et la suite qui se déplie seule (ADR 0027).
// Le joueur dit combien de temps il joue encore et quel risque il accepte ; l'app propose jusqu'à trois départs,
// suit la route prise avec les achats et les ventes du journal, puis recalcule la suite à chaque vente.
// Rien n'est envoyé au jeu : tout ceci n'est que de l'affichage. Tout est gardé sur ce PC.
import {
  forecastOf, minutesLeft, outcomeOf, planSession, reviewForecasts, routeKey, routeProgress, sessionAfter, sessionOffers, stockKeys,
  type Forecast, type ForecastTrace, type Route, type RoutePhase, type RouteProgress, type SessionOffer, type SessionPlan, type SessionProfile, type UexTerminal,
} from '@copilote/trading';
import { untrack } from 'svelte';
import { horloge } from './etat.svelte';
import { enregistrerTrading, reglagesTrading, trading } from './marche.svelte';

const CLE = 'copilote.trading.session.v1';
/** Un stock vidé par le joueur n'est plus proposé pendant ce temps. Prudence de l'app : le rythme auquel le jeu regarnit n'est pas connu. */
const OUBLI_MS = 90 * 60_000;
/** Un achat plus vieux que ça ne lance plus une route tout seul. */
const DIRECT_MS = 15 * 60_000;
/** Les plans ne se recalculent pas à chaque seconde : le temps restant avance par pas de cinq minutes. */
const PAS_MS = 5 * 60_000;
/** Tranches proposées pour « Je joue encore », en minutes. */
export const TRANCHES = [30, 60, 90, 120, 180, 240];
export const PROFILS: { id: SessionProfile; nom: string; aide: string }[] = [
  { id: 'sur', nom: 'Sûr', aide: 'Stock et revente presque certains, lieux sans risque.' },
  { id: 'equilibre', nom: 'Équilibré', aide: 'Au moins une chance sur deux à chaque trajet.' },
  { id: 'gain', nom: 'Gros gain', aide: 'Tout ce que tes zones autorisent, même incertain.' },
];
export const nomProfil = (p: SessionProfile) => PROFILS.find((x) => x.id === p)!.nom;

/** La route prise : de quoi la suivre et l'afficher même si elle sort du calcul (stock acheté, relevé changé). */
export interface RoutePrise {
  cid: number; tb: number; tv: number;
  /** Heure à laquelle elle a été prise, en ms. */
  at: number;
  name: string; tbNom: string; tvNom: string;
  /** Ce que le calcul annonçait au moment du choix. */
  exp: number; qty: number; pb: number;
  tApp: number; tLoad: number; tLeg: number; tUnload: number;
  /** Renseigné quand tout est vendu. */
  finie?: { t: number; profit: number | null; sold: number; tid: number | null };
}
interface Faite { cid: number; tb: number; tv: number; t: number }
interface Memo {
  /** Fin prévue de la session, en ms ; 0 tant que le joueur n'a rien dit. */
  finLe: number;
  /** Dernière tranche choisie, en minutes. */
  duree: number;
  profil: SessionProfile;
  /** Terminal où finir la session ('' : peu importe). */
  finA: string;
  route: RoutePrise | null;
  /** Routes finies récemment : leur stock et leur demande ne sont pas recomptés. */
  faites: Faite[];
  /** Dernier achat déjà regardé pour lancer une route tout seul. */
  lotVu: number;
}

function lire(): Memo {
  const defaut: Memo = { finLe: 0, duree: 120, profil: 'equilibre', finA: '', route: null, faites: [], lotVu: 0 };
  try {
    const v = JSON.parse(localStorage.getItem(CLE) ?? 'null');
    return v && typeof v === 'object' ? { ...defaut, ...v } : defaut;
  } catch {
    return defaut;
  }
}
const memo: Memo = $state(lire());
function garder() {
  try { localStorage.setItem(CLE, JSON.stringify($state.snapshot(memo))); } catch { /* stockage plein */ }
}

// Prévu et obtenu : chaque route prise garde ce que l'écran annonçait, puis ce qui s'est vraiment passé.
const CLE_TRACES = 'copilote.trading.traces.v1', TRACES_MAX = 400;
function lireTraces(): ForecastTrace[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_TRACES) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
let traces = $state.raw<ForecastTrace[]>(lireTraces());
function garderTraces(l: ForecastTrace[]) {
  traces = l.slice(-TRACES_MAX);
  try { localStorage.setItem(CLE_TRACES, JSON.stringify(traces)); } catch { /* stockage plein */ }
}
/** Écrit ce qui s'est passé pour la route prise à `p.at` (finie, ou lâchée avant la vente). */
function conclure(p: RoutePrise, lachee: boolean) {
  const i = traces.findIndex((t) => t.at === p.at && t.cid === p.cid);
  if (i < 0 || traces[i].outcome) return;
  const copie = [...traces];
  copie[i] = { ...copie[i], outcome: outcomeOf(p, trading.suivi), ...(lachee ? { dropped: true } : {}) };
  garderTraces(copie);
}
const bilanTraces = $derived(reviewForecasts(traces));

// Ce que l'écran annonçait, relevé à chaque calcul pour les trente meilleures routes : quand un achat en jeu lance
// une route, c'est l'annonce d'avant l'achat qui est gardée (après, le solde et le stock ont déjà bougé).
const CLE_ANNONCES = 'copilote.trading.annonces.v1', ANNONCES_MS = 12 * 3_600_000;
type Annonce = { t: number; f: Forecast };
let annonces: Record<string, Annonce[]> = {};
try { annonces = JSON.parse(localStorage.getItem(CLE_ANNONCES) ?? '{}') ?? {}; } catch { /* illisible : on repart de rien */ }
function noterAnnonces(routes: readonly Route[], t: number) {
  let change = false;
  for (const r of routes) {
    const k = routeKey(r), l = annonces[k] ?? [], d = l[l.length - 1], f = forecastOf(r);
    if (d && d.f.exp === f.exp && d.f.qty === f.qty && d.f.pFull === f.pFull) continue;
    annonces[k] = [...l.slice(-3), { t, f }];
    change = true;
  }
  if (!change) return;
  for (const k of Object.keys(annonces)) if (t - annonces[k][annonces[k].length - 1].t > ANNONCES_MS) delete annonces[k];
  try { localStorage.setItem(CLE_ANNONCES, JSON.stringify(annonces)); } catch { /* stockage plein */ }
}
/** L'annonce faite pour cette route juste avant l'instant `avant` ; à défaut, celle du calcul courant. */
const annonceAvant = (r: Route, avant: number): Forecast => (annonces[routeKey(r)] ?? []).filter((a) => a.t < avant - 5000).pop()?.f ?? forecastOf(r);

const pas = $derived(Math.floor(horloge.maintenant / PAS_MS) * PAS_MS);
const tempsConnu = $derived(memo.finLe > pas);
/** La session annoncée est finie depuis peu : on redemande le temps plutôt que de supposer. */
const ecoule = $derived(memo.finLe > 0 && !tempsConnu && pas - memo.finLe < 3 * 3_600_000);
const minutes = $derived(tempsConnu ? Math.max(5, Math.round((memo.finLe - pas) / 60_000)) : ecoule ? TRANCHES[0] : memo.duree);

const toutes = $derived<readonly Route[]>(trading.calcul?.all ?? []);
const termes = $derived(trading.donnees?.terms ?? null);
const terminal = (id: number | string | null | undefined): UexTerminal | null => (id != null && id !== '' ? (termes?.get(Number(id)) ?? null) : null);
const ici = $derived(terminal(trading.reglages.pos));
const fin = $derived(terminal(memo.finA));

const prise = $derived(memo.route);
const active = $derived(prise && !prise.finie ? prise : null);
/** La route prise telle que le calcul la voit maintenant ; null si elle en est sortie. */
const vive = $derived(prise ? (toutes.find((r) => routeKey(r) === `${prise.cid}|${prise.tb}|${prise.tv}`) ?? null) : null);
const avancee = $derived<RouteProgress | null>(active ? routeProgress(active, trading.suivi, trading.detecte ?? ici, termes) : null);
const consommes = $derived([
  ...memo.faites.filter((f) => pas - f.t < OUBLI_MS).flatMap((f) => stockKeys({ cid: f.cid, tb: { id: f.tb }, tv: { id: f.tv } })),
  ...(active ? stockKeys({ cid: active.cid, tb: { id: active.tb }, tv: { id: active.tv } }) : []),
]);

/** La suite après la route en cours : elle part de son arrivée, avec le temps qu'il restera une fois vendue. */
const suite = $derived.by<SessionPlan | null>(() => {
  if (!active || !avancee || !toutes.length) return null;
  const reste = minutes - minutesLeft(vive ?? active, avancee.phase);
  return planSession(toutes, trading.reglages, { minutes: reste, profile: memo.profil, from: terminal(active.tv), end: fin, used: consommes });
});

/** Les départs à choisir quand aucune route n'est en cours : un par goût du risque. */
const offres = $derived.by<SessionOffer[]>(() => {
  if (active || !toutes.length) return [];
  const depart = prise?.finie ? (terminal(prise.finie.tid) ?? terminal(prise.tv)) : ici;
  return sessionOffers(toutes, trading.reglages, { minutes, from: trading.detecte ?? depart, end: fin, used: consommes });
});

/** Tout ce que les écrans lisent de la session, en lecture seule. */
export const session = {
  get profil() { return memo.profil; },
  get duree() { return memo.duree; },
  /** Minutes de jeu comptées par le calcul. */
  get minutes() { return minutes; },
  /** Le joueur a dit combien de temps il joue, et ce temps n'est pas écoulé. */
  get tempsConnu() { return tempsConnu; },
  /** Le temps annoncé est écoulé : à redemander. */
  get ecoule() { return ecoule; },
  get finA() { return memo.finA; },
  /** La route prise (en cours ou tout juste finie), ou null. */
  get route() { return prise; },
  /** La même, vue par le calcul du moment (prix et stock à jour) ; null si elle n'y est plus. */
  get vive() { return vive; },
  get avancee() { return avancee; },
  get suite() { return suite; },
  get offres() { return offres; },
  /** Toutes les routes prises, de la plus ancienne à la plus récente, avec ce qui était annoncé et ce qui a été obtenu. */
  get traces() { return traces; },
  /** Ce que valent les annonces, mesuré sur les routes finies. */
  get bilan() { return bilanTraces; },
};

/** Ce que vaut une route sur toute la session, avec la suite qu'elle ouvre. */
export function valeurSession(r: Route): SessionPlan {
  return sessionAfter(r, toutes, trading.reglages, { minutes, profile: memo.profil, end: fin, used: consommes });
}
export const estPrise = (r: Route) => !!active && routeKey(r) === `${active.cid}|${active.tb}|${active.tv}`;

/** Le joueur prend cette route : elle devient la route en cours. `depuis` : heure de l'achat quand c'est lui qui l'a lancée en jeu. */
export function prendreRoute(r: Route, depuis = Date.now(), auto = false) {
  if (prise?.finie) noterFaite(prise);
  else if (prise) conclure(prise, true);
  garderTraces([...traces, { at: depuis, cid: r.cid, tb: r.tb.id, tv: r.tv.id, name: r.name, from: r.tb.nickname ?? '', to: r.tv.nickname ?? '', profile: memo.profil, auto, forecast: auto ? annonceAvant(r, depuis) : forecastOf(r) }]);
  memo.route = {
    cid: r.cid, tb: r.tb.id, tv: r.tv.id, at: depuis, name: r.name, tbNom: r.tb.nickname ?? '', tvNom: r.tv.nickname ?? '',
    exp: r.exp, qty: r.qty, pb: r.pb, tApp: r.tApp, tLoad: r.tLoad, tLeg: r.tLeg, tUnload: r.tUnload,
  };
  if (!tempsConnu) memo.finLe = Date.now() + (ecoule ? TRANCHES[0] : memo.duree) * 60_000;
  garder();
}
/** Le joueur lâche la route en cours (ou ferme le bilan de celle qu'il vient de finir). */
export function lacherRoute() {
  if (prise?.finie) noterFaite(prise);
  else if (prise) conclure(prise, true);
  memo.route = null;
  garder();
}
function noterFaite(p: RoutePrise) {
  memo.faites = [...memo.faites.filter((f) => Date.now() - f.t < OUBLI_MS), { cid: p.cid, tb: p.tb, tv: p.tv, t: p.finie?.t ?? Date.now() }];
}
/** « Je joue encore » : la session finit dans `min` minutes à partir de maintenant. */
export function choisirTemps(min: number) {
  memo.duree = min;
  memo.finLe = Date.now() + min * 60_000;
  garder();
}
export function choisirProfil(p: SessionProfile) { memo.profil = p; garder(); }
export function choisirFin(id: string) { memo.finA = id; garder(); }

/** « Ne plus proposer » : une marchandise ou un terminal sort de tous les calculs, jusqu'à ce qu'on le remette. */
export function ecarter(quoi: 'marchandise' | 'terminal', id: number, oui = true) {
  const champ = quoi === 'marchandise' ? 'avoidC' : 'avoidT';
  const liste = (reglagesTrading[champ] ?? []).filter((x) => x !== id);
  reglagesTrading[champ] = oui ? [...liste, id] : liste;
  enregistrerTrading();
}

let ouverts = 0, fermer: (() => void) | undefined;
/** À appeler quand l'écran Trading s'ouvre : fait avancer la session avec le journal. Rend la fonction d'arrêt. */
export function tenirSessionTrading(): () => void {
  if (ouverts++ === 0)
    fermer = $effect.root(() => {
      $effect(() => {
        const c = trading.classement;
        if (c) untrack(() => noterAnnonces(c.head, trading.top));
      });
      // Tout est vendu : la route est faite, on garde son bilan sous les yeux et on propose la suite.
      $effect(() => {
        const a = avancee, p = memo.route;
        if (!a || !p || p.finie || a.phase !== 'faite') return;
        p.finie = { t: a.soldAt ?? Date.now(), profit: a.profit, sold: a.sold, tid: a.soldTid };
        garder();
        conclure(p, false);
      });
      // Le joueur vient d'acheter sans rien cliquer : la route qui correspond se lance toute seule.
      $effect(() => {
        const lots = trading.suivi.cargo, dernier = lots[lots.length - 1];
        if (!dernier || dernier.id <= memo.lotVu) return;
        const libre = !memo.route || !!memo.route.finie, frais = Date.now() - dernier.t < DIRECT_MS;
        if (libre && frais && dernier.cid != null && dernier.tid != null && toutes.length) {
          const candidates = toutes.filter((r) => r.cid === dernier.cid && r.tb.id === dernier.tid);
          const proposee = offres.map((o) => o.plan.legs[0]).find((r) => candidates.includes(r));
          const choix = proposee ?? candidates.sort((x, y) => y.exp - x.exp)[0];
          if (choix) prendreRoute(choix, dernier.t - 1, true);
        }
        if (libre && frais && !toutes.length) return; // les prix ne sont pas encore là : on regardera au prochain tour
        memo.lotVu = dernier.id;
        garder();
      });
    });
  return () => {
    if (--ouverts > 0) return;
    fermer?.();
  };
}

export type { RoutePhase };

/** Les traces en texte, à copier pour les regarder ailleurs (aucun pseudo ni identifiant de compte dedans). */
export const tracesEnTexte = () => JSON.stringify(traces, null, 1);
