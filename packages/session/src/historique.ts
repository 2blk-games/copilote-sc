// L'historique du pilote : les parties du journal, sur des semaines ou des mois. Fonctions pures.
// Une valeur inconnue reste inconnue : une partie sans télémétrie n'a pas de gain, elle n'en a pas zéro.
import { bilan, decouperSessions, type Bilan, type Ev, type SessionJeu } from './comptes';

/** Les genres d'événements dont l'historique a besoin. */
export const GENRES_HISTORIQUE = [
  'entree_univers', 'solde', 'lieu', 'lieu_inventaire', 'juridiction', 'contrat_accepte', 'mission_terminee', 'plan_recu',
  'quantum_route', 'quantum_arrivee', 'saut_quantique', 'vente_marchandise', 'achat_marchandise', 'achat_boutique',
  'vaisseau_quitte', 'pilotage', 'perte', 'mort', 'corps_recree', 'armistice',
];

/** Déconnexion, retour au menu, serveur planté : revenir dans ce délai, c'est la même partie. */
export const MEME_PARTIE_MS = 15 * 60_000;
/** Une mort s'écrit par la télémétrie et par le Game.log : c'est la même si elles sont proches. */
const MEME_MORT_MS = 120_000;

export interface Vol {
  vaisseau: string;
  nom: string;
  /** Temps aux commandes. */
  s: number;
  /** Mesuré par la télémétrie ; sinon déduit des sauts et de la sortie du siège : un minimum. */
  mesure: boolean;
  sauts: number;
  perdus: number;
}

export interface Partie {
  debut: number;
  fin: number;
  dureeS: number;
  enCours: boolean;
  session: SessionJeu;
  bilan: Bilan;
  /** Faux : aucun solde reçu pendant cette partie, ses gains sont inconnus. */
  soldeConnu: boolean;
  morts: number[];
  perdus: { ts_ms: number; vaisseau: string; nom: string }[];
  vols: Vol[];
}

const texte = (v: unknown) => (typeof v === 'string' && v ? v : null);
const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** « DRAK_Clipper » → « DRAK Clipper », faute du nom du jeu. */
const lisible = (classe: string) => classe.replaceAll('_', ' ');

/** Les morts, comptées une fois chacune. */
function lesMorts(evs: Ev[]): number[] {
  const l: number[] = [];
  for (const e of evs) {
    if (e.genre !== 'mort' && !(e.genre === 'perte' && e.donnees.quoi === 'mort')) continue;
    if (!l.length || e.ts_ms - l[l.length - 1] >= MEME_MORT_MS) l.push(e.ts_ms);
  }
  return l;
}

function lesVols(evs: Ev[]): Vol[] {
  const vols = new Map<string, Vol & { deduit: number }>();
  const vol = (classe: string) => {
    let v = vols.get(classe);
    if (!v) vols.set(classe, (v = { vaisseau: classe, nom: lisible(classe), s: 0, mesure: false, sauts: 0, perdus: 0, deduit: 0 }));
    return v;
  };
  // Déduit : du premier au dernier signe d'un même vaisseau, sans rien entre les deux qui dise le contraire.
  let tenu = null as { classe: string; depuis: number } | null;
  const sauts = new Map<string, { log: number; tele: number }>();
  for (const e of evs) {
    const classe = texte(e.donnees.vaisseau);
    if (!classe) continue;
    if (e.genre === 'pilotage') {
      const v = vol(classe);
      v.s += nombre(e.donnees.duree_s);
      v.mesure = true;
      v.nom = texte(e.donnees.nom) ?? v.nom;
    } else if (e.genre === 'perte') {
      const v = vol(classe);
      v.nom = texte(e.donnees.nom) ?? v.nom;
      if (e.donnees.quoi === 'vaisseau') v.perdus++;
    } else if (['quantum_route', 'quantum_arrivee', 'saut_quantique', 'vaisseau_quitte'].includes(e.genre)) {
      const v = vol(classe);
      if (tenu?.classe === classe) v.deduit += (e.ts_ms - tenu.depuis) / 1000;
      tenu = e.genre === 'vaisseau_quitte' ? null : { classe, depuis: e.ts_ms };
      const s = sauts.get(classe) ?? { log: 0, tele: 0 };
      if (e.genre === 'quantum_arrivee') s.log++;
      // Un saut d'une seconde est un raté de la télémétrie à l'arrivée, pas un trajet.
      if (e.genre === 'saut_quantique' && nombre(e.donnees.duree_s) > 1) s.tele++;
      sauts.set(classe, s);
    }
  }
  return [...vols.values()].map(({ deduit, ...v }) => {
    const s = sauts.get(v.vaisseau);
    // L'app ouverte en cours de vol n'en mesure que la fin : le plus grand des deux est le plus juste.
    const mieux = deduit > v.s;
    return { ...v, s: Math.round(mieux ? deduit : v.s), mesure: v.mesure && !mieux, sauts: s ? Math.max(s.log, s.tele) : 0 };
  });
}

export interface OptionsParties { maintenant: number; enCours?: boolean }

/** Les parties, de la plus ancienne à la plus récente. */
export function parties(evenements: Ev[], { maintenant, enCours = false }: OptionsParties): Partie[] {
  const suites: SessionJeu[] = [];
  for (const s of decouperSessions(evenements)) {
    const d = suites[suites.length - 1];
    if (d && s.debut - d.fin! <= MEME_PARTIE_MS) {
      d.evenements = [...d.evenements, ...s.evenements];
      d.fin = s.fin;
    } else suites.push({ ...s });
  }
  // Un écran de connexion refermé aussitôt n'est pas une partie.
  return suites.filter((s) => s.fin! - s.debut >= 60_000 || (enCours && s === suites[suites.length - 1])).map((s, i, l) => {
    const courante = enCours && i === l.length - 1;
    const session: SessionJeu = courante ? { ...s, fin: null } : s;
    const b = bilan(session, maintenant);
    return {
      debut: b.debut, fin: b.fin, dureeS: b.dureeS, enCours: courante, session, bilan: b,
      soldeConnu: b.soldeFin !== null,
      morts: lesMorts(s.evenements),
      perdus: s.evenements.filter((e) => e.genre === 'perte' && e.donnees.quoi === 'vaisseau').map((e) => ({ ts_ms: e.ts_ms, vaisseau: texte(e.donnees.vaisseau) ?? '', nom: texte(e.donnees.nom) ?? lisible(texte(e.donnees.vaisseau) ?? 'Vaisseau') })),
      vols: lesVols(s.evenements),
    };
  });
}

// ---- périodes
export type Pas = 'semaine' | 'mois';
export interface Tranche { debut: number; fin: number; parties: Partie[] }

/** Le début de la semaine (lundi) ou du mois, à minuit, heure du PC. */
export function debutDe(ms: number, pas: Pas): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  if (pas === 'mois') d.setDate(1);
  else d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
/** Le même point `n` pas plus loin. Par le calendrier : une semaine de changement d'heure fait 167 ou 169 heures. */
export function decaler(ms: number, pas: Pas, n: number): number {
  const d = new Date(ms);
  if (pas === 'mois') d.setMonth(d.getMonth() + n);
  else d.setDate(d.getDate() + 7 * n);
  return d.getTime();
}

/** `n` tranches qui finissent avec celle de `maintenant`, vides comprises. Une partie compte là où elle commence. */
export function trancher(liste: Partie[], pas: Pas, n: number, maintenant: number): Tranche[] {
  const fin = debutDe(maintenant, pas);
  return Array.from({ length: n }, (_, i) => {
    const debut = decaler(fin, pas, i - n + 1), apres = decaler(debut, pas, 1);
    return { debut, fin: apres, parties: liste.filter((p) => p.debut >= debut && p.debut < apres) };
  });
}

// ---- totaux
export interface Totaux {
  parties: number;
  dureeS: number;
  /** Résultat des parties au solde connu ; null si aucune ne l'est. */
  net: number | null;
  parHeure: number | null;
  sansSolde: number;
  missions: number;
  sauts: number;
  morts: number;
  perdus: number;
}

export function totaliser(liste: Partie[]): Totaux {
  const connues = liste.filter((p) => p.soldeConnu);
  const somme = (l: Partie[], f: (p: Partie) => number) => l.reduce((n, p) => n + f(p), 0);
  const net = connues.length ? somme(connues, (p) => p.bilan.net) : null;
  const temps = somme(connues, (p) => p.dureeS);
  return {
    parties: liste.length,
    dureeS: somme(liste, (p) => p.dureeS),
    net,
    parHeure: net !== null && temps >= 1800 ? Math.round((net * 3600) / temps) : null,
    sansSolde: liste.length - connues.length,
    missions: somme(liste, (p) => p.bilan.missions.reussies),
    sauts: somme(liste, (p) => p.vols.reduce((n, v) => n + v.sauts, 0)),
    morts: somme(liste, (p) => p.morts.length),
    perdus: somme(liste, (p) => p.perdus.length),
  };
}

export interface UsageVaisseau extends Vol { parties: number; dernier: number }

/** Les vaisseaux pilotés, du plus au moins longtemps. */
export function vaisseaux(liste: Partie[]): UsageVaisseau[] {
  const m = new Map<string, UsageVaisseau>();
  for (const p of liste) for (const v of p.vols) {
    const u = m.get(v.vaisseau);
    if (!u) m.set(v.vaisseau, { ...v, parties: 1, dernier: p.debut });
    else {
      u.s += v.s; u.sauts += v.sauts; u.perdus += v.perdus; u.parties++;
      u.mesure &&= v.mesure;
      u.dernier = Math.max(u.dernier, p.debut);
      // Le nom du jeu vaut mieux que la classe, quelle que soit la partie qui le donne.
      if (v.nom !== lisible(v.vaisseau)) u.nom = v.nom;
    }
  }
  return [...m.values()].sort((a, b) => b.s - a.s || b.sauts - a.sauts || b.dernier - a.dernier);
}

export interface Rapport { quoi: 'mission' | 'commerce' | 'autres'; nom: string; fois: number; total: number; moyenne: number }

/** Ce qui a rapporté : chaque mission par son titre, le commerce achats déduits, et le reste sans motif connu. */
export function rapports(liste: Partie[]): Rapport[] {
  const missions = new Map<string, { fois: number; total: number }>();
  let commerce = 0, ventes = 0, autres = 0, fois = 0;
  for (const p of liste) for (const m of p.bilan.mouvements) {
    if (m.motif === 'mission') {
      const nom = m.detail ?? 'Mission sans titre';
      const x = missions.get(nom) ?? { fois: 0, total: 0 };
      x.fois++; x.total += m.ecart;
      missions.set(nom, x);
    } else if (m.motif === 'vente' || m.motif === 'achat') {
      commerce += m.ecart;
      if (m.motif === 'vente') ventes++;
    } else if (m.motif === 'recette') { autres += m.ecart; fois++; }
  }
  const l: Rapport[] = [...missions].map(([nom, x]) => ({ quoi: 'mission', nom, ...x, moyenne: Math.round(x.total / x.fois) }));
  if (ventes || commerce) l.push({ quoi: 'commerce', nom: 'Commerce de marchandises', fois: ventes, total: commerce, moyenne: ventes ? Math.round(commerce / ventes) : 0 });
  if (fois) l.push({ quoi: 'autres', nom: 'Recettes sans motif connu', fois, total: autres, moyenne: Math.round(autres / fois) });
  return l.sort((a, b) => b.total - a.total);
}

/** Le Copilote suivait-il les pertes pendant cette partie ? Les parties plus anciennes n'en disent rien. */
export const pertesSuivies = (p: Partie) => p.morts.length > 0 || p.session.evenements.some((e) => e.genre === 'pilotage' || e.genre === 'perte');

/** Ce que le solde a fait entre deux parties suivies : joué sans le Copilote, ou remis à zéro par le jeu. */
export function horsSuivi(liste: Partie[]): number {
  let total = 0, avant: number | null = null;
  for (const p of liste) {
    if (!p.soldeConnu) continue;
    if (avant !== null) total += p.bilan.soldeDebut! - avant;
    avant = p.bilan.soldeFin;
  }
  return total;
}

export interface Exploit {
  id: 'longue' | 'gain' | 'horaire' | 'coup' | 'missions' | 'saut' | 'survie';
  valeur: number;
  partie: Partie;
  detail: string | null;
}

/** Tes records. `survie` : le plus long temps de jeu d'affilée sans mourir ; seulement si une mort est connue. */
export function records(liste: Partie[]): Exploit[] {
  const l: Exploit[] = [];
  const meilleur = (id: Exploit['id'], f: (p: Partie) => { valeur: number; detail?: string | null } | null) => {
    let r: Exploit | null = null;
    for (const partie of liste) {
      const x = f(partie);
      if (x && x.valeur > (r?.valeur ?? 0)) r = { id, valeur: x.valeur, detail: x.detail ?? null, partie };
    }
    if (r) l.push(r);
  };
  meilleur('gain', (p) => (p.soldeConnu ? { valeur: p.bilan.net } : null));
  // Sous une demi-heure, vendre une cargaison achetée la veille donnerait un record qui ne veut rien dire.
  meilleur('horaire', (p) => (p.soldeConnu && p.dureeS >= 1800 ? { valeur: p.bilan.parHeure ?? 0 } : null));
  meilleur('coup', (p) => p.bilan.mouvements.reduce<{ valeur: number; detail: string | null } | null>((m, x) => (x.ecart > (m?.valeur ?? 0) ? { valeur: x.ecart, detail: x.motif === 'mission' ? x.detail : x.motif === 'vente' ? 'Vente de marchandise' : null } : m), null));
  meilleur('longue', (p) => ({ valeur: p.dureeS }));
  meilleur('missions', (p) => ({ valeur: p.bilan.missions.reussies }));
  meilleur('saut', (p) => p.session.evenements.reduce<{ valeur: number; detail: string | null } | null>((m, e) => {
    const s = e.genre === 'saut_quantique' ? nombre(e.donnees.duree_s) : 0;
    return s > (m?.valeur ?? 1) ? { valeur: s, detail: texte(e.donnees.destination) } : m;
  }, null));
  // Avant la première partie où les pertes sont suivies, « pas de mort » veut seulement dire « pas vue ».
  const suivies = liste.slice(Math.max(0, liste.findIndex(pertesSuivies)));
  if (liste.some((p) => p.morts.length)) {
    let serie = 0, r: Exploit | null = null;
    for (const p of suivies) {
      let depuis = p.debut;
      for (const m of [...p.morts, p.fin]) {
        serie += Math.max(0, m - depuis) / 1000;
        if (serie > (r?.valeur ?? 0)) r = { id: 'survie', valeur: Math.round(serie), partie: p, detail: null };
        if (m !== p.fin || p.morts.includes(m)) serie = 0;
        depuis = m;
      }
    }
    if (r) l.push(r);
  }
  return l;
}
