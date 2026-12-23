// Le bilan d'une session de jeu, calculé sur le journal d'événements. Fonctions pures.
// Une session commence à l'arrivée dans l'univers (`entree_univers`) et finit à la suivante.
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
  /** Début de la session suivante ; null pour la dernière. */
  fin: number | null;
  evenements: Ev[];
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
}

const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const texte = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** Range les événements par session, de la plus ancienne à la plus récente. */
export function decouperSessions(evenements: Ev[]): SessionJeu[] {
  const tries = [...evenements].sort((a, b) => a.ts_ms - b.ts_ms || a.id - b.id);
  const sessions: SessionJeu[] = [];
  for (const e of tries) {
    if (e.genre === 'entree_univers' || sessions.length === 0) {
      const precedente = sessions[sessions.length - 1];
      if (precedente) precedente.fin = e.ts_ms;
      sessions.push({ debut: e.ts_ms, fin: null, evenements: [] });
    }
    sessions[sessions.length - 1].evenements.push(e);
  }
  return sessions;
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
    sauts: evs.filter((e) => e.genre === 'quantum_arrivee').length,
  };
}

const milliers = (n: number) => Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const signe = (n: number) => (n > 0 ? '+' : n < 0 ? '-' : '') + milliers(n);
const duree = (s: number) => (s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`);

/** Le bilan en quelques lignes de texte simple, à coller dans une discussion. */
export function resumeTexte(b: Bilan): string {
  const jour = new Date(b.debut).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const lignes = [`Session Star Citizen du ${jour} : ${duree(b.dureeS)} de jeu`];
  lignes.push(`Résultat : ${signe(b.net)} aUEC` + (b.parHeure !== null ? ` (${signe(b.parHeure)} par heure)` : ''));
  if (b.recettes || b.depenses) lignes.push(`Recettes ${milliers(b.recettes)} aUEC, dépenses ${milliers(b.depenses)} aUEC`);
  if (b.missions.reussies) lignes.push(`Missions réussies : ${b.missions.reussies}` + (b.missions.titres.length ? ` (${[...new Set(b.missions.titres)].slice(0, 5).join(', ')})` : ''));
  if (b.plans.length) lignes.push(`Plans reçus : ${b.plans.join(', ')}`);
  if (b.sauts) lignes.push(`Sauts quantiques : ${b.sauts}`);
  if (b.soldeFin !== null) lignes.push(`Solde : ${milliers(b.soldeFin)} aUEC`);
  return lignes.join('\n');
}
