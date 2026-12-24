// Le marché du Trading : prix et stocks d'UEX, réglages du joueur, et suivi de ses achats et de ses ventes.
// Les prix viennent de l'API publique d'UEX (lecture seule, sans compte : rien du joueur n'est envoyé).
// Les achats, les ventes et les sauts viennent du journal de l'app : plus besoin de reconnecter le dossier du jeu.
// Tout est gardé sur ce PC, sous les mêmes clés que la page v1 (réglages, historique), pour ne rien perdre.
import {
  DEFAULT_SETTINGS, applyStockSeen, boughtOut, calibrate, computeRoutes, detectShip, forecastSale, pricePosition, quantumSpeed, rankRoutes, replay, sane, saleRecords,
  sizesOf, summarize, terminalFromPlace,
  type HistEntry, type HistStore, type MarketData, type Route, type Settings, type Ship, type StockSeen, type TradeEvent, type UexCommodity, type UexPrice, type UexTerminal,
} from '@copilote/trading';
import { api } from './api';
import { etat } from './etat.svelte';
import { chargerLieux, lieuDuJoueur, lieuxPrets } from './lieux.svelte';

const API = 'https://api.uexcorp.uk/2.0/';
const WIKI = 'https://api.star-citizen.wiki/api/';
/** Au-delà, on arrête d'attendre (téléchargement compris). */
const DELAI_MS = 20_000;
/** UEX recalcule ses données une fois par heure : on redemande toutes les 30 minutes tant que l'écran est ouvert. */
const RELIRE_MS = 30 * 60 * 1000;
/** Historique d'un couple terminal et marchandise : relu après 3 h, oublié après 24 h. */
const HIST_FRAIS = 3 * 3600 * 1000, HIST_MAX = 24 * 3600 * 1000;
/** Une vente ou un achat plus vieux que ça n'est plus « en direct » : on ne note pas de prévision après coup. */
const DIRECT_MS = 15 * 60 * 1000;
const GENRES = ['achat_marchandise', 'vente_marchandise', 'transaction_refusee', 'lieu_inventaire', 'quantum_route', 'quantum_arrivee', 'lieu'];

function lu<T>(cle: string, defaut: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(cle) ?? 'null');
    return v && typeof v === 'object' ? (v as T) : defaut;
  } catch {
    return defaut;
  }
}
function garder(cle: string, valeur: unknown) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    /* stockage plein : on refera le calcul à la prochaine ouverture */
  }
}

/** Les réglages du joueur (mêmes champs que la page v1). */
// `stockModel` 2 : un relevé récent pèse moins quand l'historique montre un stock instable (ADR 0027).
export const reglagesTrading: Settings = $state({ ...DEFAULT_SETTINGS, ...lu<Partial<Settings>>('copilote.settings', {}), stockModel: 2 });
export function enregistrerTrading() {
  garder('copilote.settings', $state.snapshot(reglagesTrading));
}

/** Ce que l'app retient en plus : sa position suivie ou choisie, la soute vidée à la main, et ce que le calcul annonçait au moment de chaque vente. */
interface Carnet {
  /** Je suis à : la position détectée (vrai) ou celle choisie dans la liste (faux). */
  posAuto: boolean;
  /** « Ma soute est vide » : instant du clic, en ms. */
  videeLe: number;
  /** Par vente : profit prudent et meilleur profit annoncés aux prix UEX du moment. */
  previsions: Record<string, { pProfit: number | null; pBest: number | null }>;
  /** Par achat : le prix qu'UEX affichait à ce moment-là. */
  affiches: Record<string, number>;
  /** Ventes dont le prix réel a déjà servi à régler la prudence. */
  appris: number[];
  /** Par achat ou vente : le terminal où l'app voyait le joueur à ce moment-là (le journal du jeu ne le dit pas toujours). */
  lieux: Record<string, number>;
  /** Stocks que le joueur a vidés en achetant : ils valent zéro jusqu'au prochain relevé d'UEX. */
  vides: StockSeen[];
}
const carnet: Carnet = $state({ posAuto: true, videeLe: 0, previsions: {}, affiches: {}, appris: [], lieux: {}, vides: [], ...lu<Partial<Carnet>>('copilote.trading.v2', {}) });
const garderCarnet = () => garder('copilote.trading.v2', $state.snapshot(carnet));

interface Brut { p: UexPrice[]; t: UexTerminal[]; c: UexCommodity[]; at: number }
const hydrater = (b: Brut): MarketData => ({ prices: b.p, terms: new Map(b.t.map((t) => [t.id, t])), comms: new Map(b.c.map((c) => [c.id, c])), at: b.at });
const brut = lu<Brut | null>('copilote.data', null);

export const marche = $state({
  /** `vide` : rien encore ; `pret` : des prix sont là (même anciens). */
  etat: (brut?.p && brut.t && brut.c ? 'pret' : 'vide') as 'vide' | 'pret',
  charge: false,
  /** Dernière erreur d'UEX ; vide quand tout va bien. */
  erreur: '',
  /** Historique des stocks en cours d'analyse. */
  analyse: null as { fait: number; total: number } | null,
});
let donnees = $state.raw<MarketData | null>(brut?.p && brut.t && brut.c ? hydrater(brut) : null);
let hist = $state.raw<HistStore>(lu<HistStore>('copilote.hist', {}));
let flotte = $state.raw<Ship[]>(lu<Ship[]>('copilote.ships', []));
let noms = $state.raw<{ at: number; m: Record<string, string> }>(lu('copilote.guid', { at: 0, m: {} }));
let evenements = $state.raw<TradeEvent[]>([]);
/** L'heure du calcul : avancée à chaque lecture, pas à chaque seconde (le calcul est lourd). */
let top = $state(Date.now());

async function demander<T>(adresse: string): Promise<T> {
  let r: Response;
  try {
    r = await fetch(adresse, { cache: 'no-store', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(DELAI_MS) });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'TimeoutError') throw new Error(`pas de réponse en ${DELAI_MS / 1000} secondes`);
    throw new Error('site injoignable');
  }
  if (!r.ok) throw new Error(`réponse ${r.status}`);
  return (await r.json()) as T;
}
async function uex<T>(chemin: string): Promise<T[]> {
  const j = await demander<{ status?: string; data?: T[] }>(API + chemin);
  if (!Array.isArray(j.data)) throw new Error('réponse inattendue de UEX');
  return j.data;
}

const PF = ['id_commodity', 'id_terminal', 'price_buy', 'price_sell', 'scu_buy', 'scu_buy_avg', 'scu_sell', 'scu_sell_avg', 'date_modified', 'commodity_name', 'container_sizes', 'status_sell', 'price_buy_avg', 'price_sell_avg'];
const TF = ['id', 'id_orbit', 'moon_name', 'nickname', 'orbit_name', 'star_system_name', 'faction_name', 'city_name', 'space_station_name', 'max_container_size', 'is_auto_load', 'is_available_live'];
const CF = ['id', 'name', 'is_illegal', 'is_temporary'];
const garde = <T>(o: Record<string, unknown>, champs: string[]) => Object.fromEntries(champs.map((k) => [k, o[k]])) as T;

/** Demande les prix, les terminaux et les marchandises à UEX. Les prix précédents restent si UEX ne répond pas. */
export async function chargerMarche() {
  if (marche.charge) return;
  marche.charge = true;
  try {
    const [p, t, c] = await Promise.all([uex<Record<string, unknown>>('commodities_prices_all'), uex<Record<string, unknown>>('terminals'), uex<Record<string, unknown>>('commodities')]);
    const servis = new Set(p.map((x) => x.id_terminal));
    const b: Brut = { p: p.map((x) => garde<UexPrice>(x, PF)), t: t.filter((x) => servis.has(x.id)).map((x) => garde<UexTerminal>(x, TF)), c: c.map((x) => garde<UexCommodity>(x, CF)), at: Date.now() };
    garder('copilote.data', b);
    donnees = hydrater(b);
    top = Date.now();
    marche.etat = 'pret';
    marche.erreur = '';
  } catch (e) {
    marche.erreur = e instanceof Error ? e.message : String(e);
  } finally {
    marche.charge = false;
  }
}

/** Les vaisseaux cargo d'UEX (soute et tailles de caisse) ; une fois par jour suffit. */
async function chargerFlotte() {
  if (flotte.length && Date.now() - Number(localStorage.getItem('copilote.ships.at') ?? 0) < 24 * 3600 * 1000) return;
  try {
    const v = await uex<{ id: number; name: string; name_full?: string; scu?: number; is_spaceship?: number; container_sizes?: string }>('vehicles');
    const liste = v.filter((x) => (x.scu ?? 0) > 0 && x.is_spaceship).map((x) => ({ id: x.id, name: x.name_full || x.name, q: x.name, scu: x.scu as number, sizes: x.container_sizes || '' })).sort((a, b) => a.name.localeCompare(b.name));
    if (!liste.length) return;
    flotte = liste;
    garder('copilote.ships', liste);
    localStorage.setItem('copilote.ships.at', String(Date.now()));
  } catch {
    /* la liste gardée suffit ; sans elle, la soute se règle à la main */
  }
}

/** Identifiants de marchandise du jeu → noms (Star Citizen Wiki), une fois par semaine. */
async function chargerNoms() {
  if (noms.at && Date.now() - noms.at < 7 * 864e5) return;
  try {
    const m: Record<string, string> = {};
    for (let page = 1; page <= 8; page++) {
      const j = await demander<{ data?: { uuid?: string; name?: string }[]; meta?: { last_page?: number } }>(`${WIKI}commodities?page[size]=100&page[number]=${page}`);
      for (const c of j.data ?? []) if (c.uuid && c.name) m[c.uuid.toLowerCase()] = c.name;
      if (!j.meta || page >= (j.meta.last_page ?? 1)) break;
    }
    if (Object.keys(m).length > 20) {
      noms = { at: Date.now(), m };
      garder('copilote.guid', noms);
    }
  } catch {
    /* sans les noms, une marchandise est encore reconnue à son prix au terminal */
  }
}

/** Choisit le vaisseau : sa soute et sa plus grande caisse viennent d'UEX, sa vitesse quantum du Star Citizen Wiki. */
export async function choisirVaisseau(id: number | '') {
  const v = flotte.find((x) => x.id === Number(id));
  reglagesTrading.ship = v ? v.id : '';
  if (!v) return enregistrerTrading();
  const plusGrande = Math.max(...sizesOf(v.sizes));
  Object.assign(reglagesTrading, { cap: v.scu, maxbox: [32, 24, 16, 8, 4, 2, 1].find((x) => x <= plusGrande) ?? 32, shipName: v.name, qspeed: 0, spool: 0 });
  enregistrerTrading();
  try {
    const j = await demander<{ data?: { quantum?: { quantum_speed?: number; quantum_spool_time?: number } } }>(`${WIKI}vehicles/${encodeURIComponent(v.q)}`);
    const q = j.data?.quantum;
    if (q?.quantum_speed && q.quantum_speed > 0 && reglagesTrading.ship === v.id) {
      Object.assign(reglagesTrading, { qspeed: (q.quantum_speed / 1e9) * 60, spool: q.quantum_spool_time || 7 });
      enregistrerTrading();
    }
  } catch {
    /* vitesse inconnue : le calcul prend une valeur moyenne */
  }
}

/** Le vaisseau que le jeu dit piloté devient celui du calcul (une fois par changement de vaisseau). */
let dernierVu = '';
export function suivreVaisseau(classe: string | null | undefined) {
  if (!classe || classe === dernierVu || !flotte.length) return;
  dernierVu = classe;
  const v = detectShip(flotte, classe);
  if (v && v.id !== reglagesTrading.ship) void choisirVaisseau(v.id);
}

let histOccupe = false, histRepos = 0;
/** Charge l'historique des stocks et des reventes des routes données (60 couples au plus par passe). */
export async function analyserHistorique(routes: readonly Route[]) {
  if (histOccupe || Date.now() < histRepos) return;
  const vus = new Set<string>(), afaire: [number, number, string][] = [];
  for (const r of routes)
    for (const cid of [r.cid, ...(r.mix ?? []).map((m) => m.cid)])
      for (const [t, vente] of [[r.tb.id, false], [r.tv.id, true]] as const) {
        const k = t + '|' + cid;
        if (vus.has(k)) continue;
        vus.add(k);
        const h = hist[k];
        if (!h || Date.now() - h.at > HIST_FRAIS || (vente && !h.v) || !h.ps) afaire.push([t, cid, k]);
      }
  afaire.splice(60);
  if (!afaire.length) return;
  histOccupe = true;
  const neuf: HistStore = {};
  let fait = 0;
  for (const [t, c, k] of afaire) {
    marche.analyse = { fait: fait + 1, total: afaire.length };
    try {
      const d = await uex<{ price_sell: number; price_buy: number; scu_buy: number; scu_sell: number; status_sell?: number }>(`commodities_prices_history?id_terminal=${t}&id_commodity=${c}`);
      neuf[k] = {
        at: Date.now(),
        ps: d.filter((x) => x.price_sell > 0).map((x) => x.price_sell), pbs: d.filter((x) => x.price_buy > 0).map((x) => x.price_buy),
        s: d.filter((x) => x.price_buy > 0).map((x) => sane(x.scu_buy)), v: d.filter((x) => x.price_sell > 0).map((x) => [sane(x.scu_sell), x.status_sell || 0]),
      };
      fait++;
    } catch {
      histRepos = Date.now() + 5 * 60 * 1000; // UEX fatigue : on le laisse souffler cinq minutes
      break;
    }
    await new Promise((ok) => setTimeout(ok, 300));
  }
  histOccupe = false;
  marche.analyse = null;
  if (!fait) return;
  const tout = { ...hist, ...neuf };
  for (const k of Object.keys(tout)) if (Date.now() - tout[k].at > HIST_MAX) delete tout[k];
  hist = tout;
  garder('copilote.hist', tout);
}

/** Relit dans le journal de l'app les achats, les ventes, les lieux et les sauts. */
let total = -1;
async function relireJournal() {
  try {
    const stats = await api.statsJournal();
    if (stats.total === total) return;
    const lots = await Promise.all(GENRES.map((g) => api.derniersEvenements(2000, g)));
    const lus = lots.flat() as TradeEvent[];
    noterLieux(lus);
    evenements = lus;
    total = stats.total;
    top = Date.now();
    noterEnDirect();
  } catch {
    /* journal illisible un instant : on réessaie au prochain tour */
  }
}

/**
 * Le terminal UEX d'un lieu donné par la télémétrie. Le jeu écrit ses noms dans la langue installée
 * (« Porte de Terra ») : la carte du patch les ramène au nom d'origine (« Terra Gateway ») qu'UEX connaît.
 */
function terminalDuChemin(d: MarketData | null, chemin: readonly string[]) {
  const direct = terminalFromPlace(d, chemin);
  if (direct) return direct;
  const connu = lieuxPrets() ? lieuDuJoueur([...chemin]) : null;
  return connu && !connu.astre ? terminalFromPlace(d, [...chemin, connu.nom]) : null;
}

/**
 * Le lieu de chaque achat et de chaque vente, d'après le dernier lieu que la télémétrie a noté au journal avant
 * lui : le terminal s'il est connu d'UEX, sinon le nom du lieu. Vaut aussi pour les parties déjà jouées.
 */
function lieuxDuJournal(lus: readonly TradeEvent[], d: MarketData | null): { places: Record<string, number>; labels: Record<string, string> } {
  const places: Record<string, number> = {}, labels: Record<string, string> = {};
  let ici: { t: number; tid: number | null; nom: string } | null = null;
  for (const e of [...lus].sort((a, b) => a.ts_ms - b.ts_ms || a.id - b.id)) {
    if (e.genre === 'lieu') {
      const chemin = Array.isArray(e.donnees.chemin) ? (e.donnees.chemin as unknown[]).map(String) : [];
      const t = terminalDuChemin(d, chemin);
      // Un chemin réduit au système ou à la planète (en vol) ne dit pas où l'on commerce.
      ici = t ? { t: e.ts_ms, tid: t.id, nom: t.nickname ?? '' } : chemin.length >= 3 ? { t: e.ts_ms, tid: null, nom: chemin[chemin.length - 1] } : null;
    } else if ((e.genre === 'achat_marchandise' || e.genre === 'vente_marchandise') && ici && e.ts_ms - ici.t < 6 * 3600_000) {
      if (ici.tid != null) places[e.id] = ici.tid;
      else labels[e.id] = ici.nom;
    }
  }
  return { places, labels };
}

/** Un achat ou une vente qui vient d'arriver : on retient le terminal où la télémétrie voit le joueur. */
function noterLieux(lus: readonly TradeEvent[]) {
  const ici = etat.lieu ? terminalDuChemin(donnees, etat.lieu.chemin) : null;
  if (!ici) return;
  let change = false;
  for (const e of lus) {
    if ((e.genre !== 'achat_marchandise' && e.genre !== 'vente_marchandise') || Date.now() - e.ts_ms > DIRECT_MS || carnet.lieux[e.id] != null) continue;
    carnet.lieux[e.id] = ici.id;
    change = true;
  }
  if (!change) return;
  const cles = Object.keys(carnet.lieux);
  for (const k of cles.slice(0, Math.max(0, cles.length - 600))) delete carnet.lieux[k];
  garderCarnet();
}

/**
 * Pour ce qui vient d'arriver : note ce que le calcul annonçait (le profit prévu d'une vente, le prix affiché d'un achat)
 * tant que les prix UEX sont ceux du moment, et règle la prudence sur le prix réellement touché.
 */
function noterEnDirect() {
  const d = donnees;
  if (!d) return;
  const s = $state.snapshot(reglagesTrading) as Settings, tr = replay(evenements, d, noms.m, { clearedAt: carnet.videeLe, ...optionsLieux(d) }), maintenant = Date.now();
  let change = false;
  for (const p of tr.purchases) {
    // L'achat n'a pas rempli la place libre alors que l'argent ne manquait pas : le stock est vidé.
    if (maintenant - p.t <= DIRECT_MS && boughtOut(p, s.cap) && (!etat.solde || etat.solde.aUEC >= p.unit) && !carnet.vides.some((v) => v.tid === p.tid && v.cid === p.cid && v.t === p.t)) {
      carnet.vides = [...carnet.vides.filter((v) => maintenant - v.t < 24 * 3600 * 1000), { tid: p.tid as number, cid: p.cid as number, t: p.t }];
      change = true;
    }
    if (maintenant - p.t > DIRECT_MS || carnet.affiches[p.id] != null || p.tid == null || p.cid == null) continue;
    const ligne = d.prices.find((x) => x.id_terminal === p.tid && x.id_commodity === p.cid && x.price_buy > 0);
    if (ligne) { carnet.affiches[p.id] = ligne.price_buy; change = true; }
  }
  for (const j of tr.sales) {
    if (maintenant - j.t > DIRECT_MS) continue;
    if (!carnet.previsions[j.id]) {
      const f = forecastSale(j, d, s, hist);
      carnet.previsions[j.id] = f ?? { pProfit: null, pBest: null };
      change = true;
    }
    if (j.tid != null && j.cid != null && j.sellUnit && !carnet.appris.includes(j.id)) {
      carnet.appris = [...carnet.appris.slice(-500), j.id];
      change = true;
      void apprendrePrix(j.tid, j.cid, j.amount / j.qty);
    }
  }
  if (change) garderCarnet();
}

/** Où tombent les vrais prix de vente du joueur entre le plus bas et la moyenne relevés : la prudence du calcul s'y règle. */
async function apprendrePrix(tid: number, cid: number, unit: number) {
  try {
    let ps = hist[tid + '|' + cid]?.ps;
    if (!ps) ps = (await uex<{ price_sell: number }>(`commodities_prices_history?id_terminal=${tid}&id_commodity=${cid}`)).filter((x) => x.price_sell > 0).map((x) => x.price_sell);
    const p = pricePosition(unit, ps);
    if (!p) return;
    const somme = (reglagesTrading.kposSum ?? 0) + p.pos, n = (reglagesTrading.kposN ?? 0) + 1;
    Object.assign(reglagesTrading, { kposSum: somme, kposN: n, kpos: Math.max(0.1, Math.min(1, (1 + somme) / (2 + n))) });
    enregistrerTrading();
  } catch {
    /* pas d'historique : rien à apprendre de cette vente */
  }
}

let ouverts = 0, tJournal: ReturnType<typeof setInterval> | undefined, tMarche: ReturnType<typeof setInterval> | undefined;
/** À appeler quand un écran du Trading s'ouvre ; rend la fonction qui arrête les relectures à sa fermeture. */
export function ouvrirMarche(): () => void {
  if (ouverts++ === 0) {
    if (!donnees || Date.now() - (donnees.at ?? 0) > RELIRE_MS) void chargerMarche();
    void chargerFlotte();
    void chargerNoms();
    // La carte du patch sert à reconnaître les lieux nommés dans la langue du jeu ; le suivi se refait quand elle arrive.
    void chargerLieux().catch(() => {});
    void relireJournal();
    tJournal = setInterval(relireJournal, 5000);
    tMarche = setInterval(chargerMarche, RELIRE_MS);
  }
  return () => {
    if (--ouverts > 0) return;
    clearInterval(tJournal);
    clearInterval(tMarche);
  };
}

// --- Ce que les écrans lisent : tout se recalcule quand les prix, le journal ou un réglage changent. ---

/** Lieux des achats et des ventes : ceux du journal d'abord, complétés par ceux notés en direct. */
function optionsLieux(d: MarketData | null) {
  const j = lieuxDuJournal(evenements, d);
  return { places: { ...carnet.lieux, ...j.places }, labels: j.labels };
}
const suivi = $derived(replay(evenements, donnees, noms.m, { clearedAt: carnet.videeLe, ...optionsLieux(donnees) }));
/** Les prix d'UEX, corrigés par ce que le joueur a vu lui-même en achetant. */
const vus = $derived(donnees ? applyStockSeen(donnees, carnet.vides) : null);
/** Le terminal où est le joueur : celui du lieu en direct, sinon le dernier où il a ouvert l'inventaire. */
const detecte = $derived((etat.lieu ? terminalFromPlace(donnees, etat.lieu.chemin) : null) ?? suivi.loc);
const classeVaisseau = $derived(etat.vaisseau?.classe || suivi.shipClass);
const quantum = $derived(quantumSpeed(suivi.jumps, classeVaisseau));
const solde = $derived(etat.solde ? etat.solde.aUEC : (reglagesTrading.wallet ?? 0));
const base = $derived<Settings>({
  ...reglagesTrading, wallet: solde, qeff: quantum.qeff, qn: quantum.qn,
  pos: carnet.posAuto && detecte ? String(detecte.id) : reglagesTrading.pos,
});
const calibrage = $derived(calibrate(suivi.sales, donnees, base));
const effectifs = $derived<Settings>({ ...base, ktime: calibrage.ktime, kn: calibrage.kn });
const calcul = $derived(vus ? computeRoutes(vus, effectifs, top / 1000, { hist, nowMs: top }) : null);
// « Sur ma session » : l'écran reclasse lui-même les 30 meilleures par heure selon la suite qu'elles ouvrent (session-trading).
const classement = $derived(calcul ? rankRoutes(calcul, reglagesTrading.sort === 'session' ? { sort: 'eph', hidelow: reglagesTrading.hidelow, max: 30 } : { sort: reglagesTrading.sort, hidelow: reglagesTrading.hidelow }) : null);
const ventes = $derived(saleRecords(suivi.sales, calibrage, carnet.previsions));
const bilan = $derived(summarize(suivi, ventes, effectifs.cap, carnet.affiches));

/** Tout ce que les écrans du Trading lisent, en lecture seule. */
export const trading = {
  get donnees() { return vus; },
  get hist() { return hist; },
  get flotte() { return flotte; },
  /** Heure du calcul, en ms. */
  get top() { return top; },
  get suivi() { return suivi; },
  /** Terminal détecté (lieu en direct ou dernier inventaire ouvert), ou null. */
  get detecte() { return detecte; },
  get posAuto() { return carnet.posAuto; },
  /** Le solde vient du jeu : le champ de saisie est inutile. */
  get soldeDuJeu() { return !!etat.solde; },
  get quantum() { return quantum; },
  get calibrage() { return calibrage; },
  /** Les réglages tels que le calcul les voit (position, solde, vitesse et rythme mesurés compris). */
  get reglages() { return effectifs; },
  get calcul() { return calcul; },
  get classement() { return classement; },
  get ventes() { return ventes; },
  get bilan() { return bilan; },
};

/** « Je suis à » : `auto` suit la position détectée, sinon l'identifiant du terminal choisi (vide = peu importe). */
export function choisirPosition(id: string) {
  carnet.posAuto = id === 'auto';
  if (id !== 'auto') { reglagesTrading.pos = id; enregistrerTrading(); }
  garderCarnet();
}

/** Le joueur dit que sa soute est vide (cargaison perdue, vendue autrement) : les lots en cours sont oubliés. */
export function viderSoute() {
  carnet.videeLe = Date.now();
  garderCarnet();
}
