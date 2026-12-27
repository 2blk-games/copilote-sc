// Le bilan d'une session de jeu, calculé sur le journal d'événements. Fonctions pures.
// Une session commence à l'arrivée dans l'univers (`entree_univers`) ou après deux heures sans rien,
// et finit à son dernier événement : le temps jeu fermé n'est jamais compté comme du jeu.
// Chaque changement de solde vu par la télémétrie est un événement `solde` avec son écart :
// c'est le livre de comptes. Le jeu ne dit pas pourquoi le solde bouge, on le déduit de
// l'événement du Game.log le plus proche (mission terminée, achat, vente).

/** Ce qu'il faut d'un événement du journal (même forme que `EvenementJournal` du domaine). */
export interface Ev {
  id: number;
  ts_ms: number;
  source: string;
  genre: string;
  donnees: Record<string, unknown>;
}

export interface SessionJeu {
  /** Arrivée dans l'univers, ou premier événement connu si l'arrivée manque. */
  debut: number;
  /** Dernier événement de la session ; null si elle est en cours (elle court jusqu'à maintenant). */
  fin: number | null;
  evenements: Ev[];
  /** Une partie de ses événements n'a pas été lue : ses totaux sont partiels. */
  tronquee?: boolean;
}

export type Motif = 'mission' | 'vente' | 'achat' | 'boutique' | 'recette' | 'depense';

export interface Mouvement {
  ts_ms: number;
  ecart: number;
  solde: number;
  motif: Motif;
  /** Titre de la mission, boutique… quand on a pu le déduire. */
  detail: string | null;
}

export interface Bilan {
  debut: number;
  fin: number;
  dureeS: number;
  soldeDebut: number | null;
  soldeFin: number | null;
  recettes: number;
  depenses: number;
  net: number;
  /** aUEC gagnés par heure de jeu ; null sous cinq minutes de session. */
  parHeure: number | null;
  parMotif: Record<Motif, number>;
  mouvements: Mouvement[];
  missions: { reussies: number; autres: number; titres: string[] };
  contratsAcceptes: number;
  plans: string[];
  lieux: string[];
  sauts: number;
  tronquee: boolean;
}

const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const texte = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** Sans aucun événement pendant ce temps, on considère que le joueur avait arrêté. */
export const COUPURE_MS = 2 * 3600 * 1000;
/** Sans télémétrie, le jeu est tenu pour ouvert pendant ce temps après le dernier événement. */
export const REPLI_EN_JEU_MS = 30 * 60 * 1000;

/** Écrits au lancement du jeu, avant l'arrivée dans l'univers : ils n'appartiennent à aucune partie. */
const EN_TETES = new Set(['version_jeu', 'branche_jeu']);

export interface OptionsDecoupe {
  /** La dernière session est en train d'être jouée (voir `enPartie`). */
  enCours?: boolean;
  /** Le journal n'a été lu en entier qu'à partir de cet instant (voir `lectureComplete`). */
  completDepuis?: number | null;
}

/** Range les événements par session, de la plus ancienne à la plus récente. */
export function decouperSessions(evenements: Ev[], { enCours = false, completDepuis = null }: OptionsDecoupe = {}): SessionJeu[] {
  const tries = evenements.filter((e) => !EN_TETES.has(e.genre)).sort((a, b) => a.ts_ms - b.ts_ms || a.id - b.id);
  const sessions: SessionJeu[] = [];
  for (const e of tries) {
    const s = sessions[sessions.length - 1];
    if (!s || e.genre === 'entree_univers' || e.ts_ms - s.fin! > COUPURE_MS) {
      sessions.push({ debut: e.ts_ms, fin: e.ts_ms, evenements: [e], tronquee: completDepuis !== null && e.ts_ms < completDepuis });
    } else {
      s.evenements.push(e);
      s.fin = e.ts_ms;
    }
  }
  if (enCours && sessions.length) sessions[sessions.length - 1].fin = null;
  return sessions;
}

/** L'heure du dernier événement de jeu, en-têtes de lancement exclus. */
export function dernierEvenement(evenements: Ev[]): number | null {
  let dernier: number | null = null;
  for (const e of evenements) if (!EN_TETES.has(e.genre) && (dernier === null || e.ts_ms > dernier)) dernier = e.ts_ms;
  return dernier;
}

/**
 * Le joueur est-il en train de jouer la dernière session ? `contexte` et `telemetrie` viennent de
 * l'état en direct. Quand la télémétrie ne parle pas, on se fie à l'âge du dernier événement.
 */
export function enPartie(contexte: string | null, telemetrie: string, dernier: number | null, maintenant: number): boolean {
  if (dernier === null || maintenant - dernier > COUPURE_MS) return false;
  if (contexte !== null) return true;
  if (telemetrie === 'connectee' || telemetrie === 'deconnectee') return false; // au menu, ou jeu fermé
  return maintenant - dernier < REPLI_EN_JEU_MS;
}

/** Les événements dont dépendent les chiffres du bilan. */
const GENRES_BILAN = new Set([
  'entree_univers', 'solde', 'lieu', 'contrat_accepte', 'mission_terminee', 'plan_recu', 'quantum_arrivee', 'saut_quantique',
  'vente_marchandise', 'achat_marchandise', 'achat_boutique',
]);

/**
 * Le journal se lit par lots bornés, un par genre. Rend l'instant depuis lequel tout ce qui compte
 * pour le bilan a été lu, ou null si rien ne manque.
 */
export function lectureComplete(lots: { genre: string; total: number; lus: Ev[] }[]): number | null {
  let depuis: number | null = null;
  for (const l of lots) {
    if (!GENRES_BILAN.has(l.genre) || l.total <= l.lus.length || !l.lus.length) continue;
    const plusAncien = l.lus.reduce((m, e) => Math.min(m, e.ts_ms), Infinity);
    depuis = Math.max(depuis ?? plusAncien, plusAncien);
  }
  return depuis;
}

/** Ajoute les événements pas encore connus ; rend la même liste s'il n'y a rien de neuf. */
export function fusionner(connus: Ev[], lus: Ev[]): Ev[] {
  const vus = new Set(connus.map((e) => e.id));
  const neufs = lus.filter((e) => !vus.has(e.id) && vus.add(e.id));
  return neufs.length ? [...connus, ...neufs] : connus;
}

/** Écart de temps toléré entre un changement de solde et l'événement qui l'explique. */
export const FENETRE_MOTIF_MS = 20_000;

/** Les changements de solde d'une suite d'événements, chacun avec son motif probable. */
export function mouvements(evenements: Ev[]): Mouvement[] {
  const titres = new Map<string, string>();
  for (const e of evenements) {
    const id = texte(e.donnees.mission_id);
    const titre = texte(e.donnees.titre);
    if (e.genre === 'contrat_accepte' && id && titre) titres.set(id, titre);
  }
  const indices = evenements.filter((e) => ['mission_terminee', 'vente_marchandise', 'achat_marchandise', 'achat_boutique'].includes(e.genre));
  const pris = new Set<number>();
  const liste: Mouvement[] = [];
  for (const e of evenements) {
    if (e.genre !== 'solde') continue;
    const ecart = nombre(e.donnees.ecart);
    const solde = nombre(e.donnees.aUEC);
    if (!ecart || solde === null) continue;
    // L'indice le plus proche dans le temps, du bon signe, pas déjà attribué.
    let meilleur: Ev | null = null;
    for (const i of indices) {
      if (pris.has(i.id)) continue;
      const gain = i.genre === 'mission_terminee' || i.genre === 'vente_marchandise';
      if (gain !== ecart > 0) continue;
      if (i.genre === 'mission_terminee' && i.donnees.issue !== 'Complete') continue;
      const d = Math.abs(i.ts_ms - e.ts_ms);
      if (d <= FENETRE_MOTIF_MS && (!meilleur || d < Math.abs(meilleur.ts_ms - e.ts_ms))) meilleur = i;
    }
    let motif: Motif = ecart > 0 ? 'recette' : 'depense';
    let detail: string | null = null;
    if (meilleur) {
      pris.add(meilleur.id);
      if (meilleur.genre === 'mission_terminee') {
        motif = 'mission';
        detail = titres.get(texte(meilleur.donnees.mission_id) ?? '') ?? null;
      } else if (meilleur.genre === 'vente_marchandise') {
        motif = 'vente';
        detail = texte(meilleur.donnees.boutique);
      } else if (meilleur.genre === 'achat_marchandise') {
        motif = 'achat';
        detail = texte(meilleur.donnees.boutique);
      } else {
        motif = 'boutique';
        detail = texte(meilleur.donnees.article);
      }
    }
    liste.push({ ts_ms: e.ts_ms, ecart, solde, motif, detail });
  }
  return liste;
}

export function bilan(session: SessionJeu, maintenant: number): Bilan {
  const evs = session.evenements;
  const fin = session.fin ?? Math.max(maintenant, session.debut);
  const dureeS = Math.max(0, Math.round((fin - session.debut) / 1000));
  const mvts = mouvements(evs);
  const parMotif: Record<Motif, number> = { mission: 0, vente: 0, achat: 0, boutique: 0, recette: 0, depense: 0 };
  let recettes = 0;
  let depenses = 0;
  for (const m of mvts) {
    parMotif[m.motif] += m.ecart;
    if (m.ecart > 0) recettes += m.ecart;
    else depenses -= m.ecart;
  }
  const soldes = evs.filter((e) => e.genre === 'solde' && nombre(e.donnees.aUEC) !== null);
  const premier = soldes[0];
  const soldeDebut = premier ? (nombre(premier.donnees.aUEC) as number) - (nombre(premier.donnees.ecart) ?? 0) : null;
  const soldeFin = soldes.length ? (nombre(soldes[soldes.length - 1].donnees.aUEC) as number) : null;

  const titres = new Map<string, string>();
  for (const e of evs) if (e.genre === 'contrat_accepte') titres.set(String(e.donnees.mission_id), String(e.donnees.titre ?? ''));
  const terminees = evs.filter((e) => e.genre === 'mission_terminee');
  const reussies = terminees.filter((e) => e.donnees.issue === 'Complete');

  const lieux: string[] = [];
  for (const e of evs) {
    if (e.genre !== 'lieu' || !Array.isArray(e.donnees.chemin)) continue;
    const nom = texte(e.donnees.chemin[e.donnees.chemin.length - 1]);
    if (nom && lieux[lieux.length - 1] !== nom) lieux.push(nom);
  }
  const net = recettes - depenses;
  return {
    debut: session.debut,
    fin,
    dureeS,
    soldeDebut,
    soldeFin,
    recettes,
    depenses,
    net,
    parHeure: dureeS >= 300 ? Math.round((net * 3600) / dureeS) : null,
    parMotif,
    mouvements: mvts,
    missions: {
      reussies: reussies.length,
      autres: terminees.length - reussies.length,
      titres: reussies.map((e) => titres.get(String(e.donnees.mission_id)) ?? '').filter(Boolean),
    },
    contratsAcceptes: evs.filter((e) => e.genre === 'contrat_accepte').length,
    plans: evs.filter((e) => e.genre === 'plan_recu').map((e) => texte(e.donnees.nom) ?? '').filter(Boolean),
    lieux: [...new Set(lieux)],
    // Le jeu n'écrit pas toujours l'arrivée d'un saut, et la télémétrie peut être coupée : la source qui
    // en a vu le plus est la plus complète.
    sauts: Math.max(...['quantum_arrivee', 'saut_quantique'].map((g) => evs.filter((e) => e.genre === g).length)),
    tronquee: !!session.tronquee,
  };
}

const milliers = (n: number) => Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const signe = (n: number) => (n > 0 ? '+' : n < 0 ? '-' : '') + milliers(n);
const duree = (s: number) => (s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`);

/** Le bilan en quelques lignes de texte simple, à coller dans une discussion. */
export function resumeTexte(b: Bilan): string {
  const jour = new Date(b.debut).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const lignes = [`Session Star Citizen du ${jour} : ${duree(b.dureeS)} de jeu`];
  if (b.tronquee) lignes.push('Début de session non lu : chiffres partiels');
  lignes.push(`Résultat : ${signe(b.net)} aUEC` + (b.parHeure !== null ? ` (${signe(b.parHeure)} par heure)` : ''));
  if (b.recettes || b.depenses) lignes.push(`Recettes ${milliers(b.recettes)} aUEC, dépenses ${milliers(b.depenses)} aUEC`);
  if (b.missions.reussies) lignes.push(`Missions réussies : ${b.missions.reussies}` + (b.missions.titres.length ? ` (${[...new Set(b.missions.titres)].slice(0, 5).join(', ')})` : ''));
  if (b.plans.length) lignes.push(`Plans reçus : ${b.plans.join(', ')}`);
  if (b.sauts) lignes.push(`Sauts quantiques : ${b.sauts}`);
  if (b.soldeFin !== null) lignes.push(`Solde : ${milliers(b.soldeFin)} aUEC`);
  return lignes.join('\n');
}
