// Minuteurs du joueur (raffinage, réclamation d'un vaisseau, rendez-vous…). Fonctions pures.
// Le jeu n'annonce ni la durée ni la fin d'un raffinage : le joueur recopie la durée lue au
// terminal, l'app fait le compte à rebours, même fermée (seule l'heure de fin est gardée).

export type GenreMinuteur = 'raffinage' | 'vaisseau' | 'rendezvous' | 'autre';

export const GENRES_MINUTEUR: { id: GenreMinuteur; nom: string }[] = [
  { id: 'raffinage', nom: 'Raffinage' },
  { id: 'vaisseau', nom: 'Vaisseau' },
  { id: 'rendezvous', nom: 'Rendez-vous' },
  { id: 'autre', nom: 'Autre' },
];

export interface Minuteur {
  id: string;
  genre: GenreMinuteur;
  nom: string;
  lieu: string;
  /** ms depuis l'époque Unix. */
  debut: number;
  fin: number;
  /** La fin a déjà été annoncée (voix, voyant). */
  annonce: boolean;
  /** La phrase à dire à la fin, quand l'app a posé elle-même le minuteur. */
  phrase?: string;
}

/**
 * Lit une durée tapée par le joueur, en secondes. Accepte « 90 » (minutes), « 1h30 », « 1 h 30 min »,
 * « 2j 4h », « 45m », « 30s », « 1:30:00 », « 12:30 » (heures:minutes), « 1,5 h ». null si illisible.
 */
export function lireDuree(saisie: string): number | null {
  const t = saisie.trim().toLowerCase().replace(/,/g, '.');
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return secondes(Number(t) * 60);
  const h = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(t);
  if (h) return secondes(Number(h[1]) * 3600 + Number(h[2]) * 60 + Number(h[3] ?? 0));
  const UNITES: Record<string, number> = { j: 86400, d: 86400, h: 3600, m: 60, s: 1 };
  const motif = /(\d+(?:\.\d+)?)\s*(jours?|j|d|heures?|h|minutes?|min|mn|m|secondes?|sec|s)?/gy;
  let total = 0;
  let derniere = 0;
  let pos = 0;
  let vu = false;
  while (pos < t.length) {
    while (t[pos] === ' ') pos++;
    if (pos >= t.length) break;
    motif.lastIndex = pos;
    const m = motif.exec(t);
    if (!m) return null;
    // Un nombre sans unité après une unité prend l'unité du dessous : « 1h30 » = 1 h 30 min.
    const u = m[2] ? UNITES[m[2][0]] : derniere === 86400 ? 3600 : derniere === 3600 ? 60 : derniere === 60 ? 1 : 0;
    if (!u) return null;
    total += Number(m[1]) * u;
    derniere = u;
    vu = true;
    pos = motif.lastIndex;
  }
  return vu ? secondes(total) : null;
}

const secondes = (s: number) => (Number.isFinite(s) && s > 0 ? Math.round(s) : null);

export function creerMinuteur(id: string, genre: GenreMinuteur, nom: string, lieu: string, dureeS: number, maintenant: number): Minuteur {
  return { id, genre, nom: nom.trim(), lieu: lieu.trim(), debut: maintenant, fin: maintenant + dureeS * 1000, annonce: false };
}

export interface EtatMinuteur {
  restantS: number;
  /** Avancement de 0 à 1. */
  part: number;
  fini: boolean;
}

export function etatMinuteur(m: Minuteur, maintenant: number): EtatMinuteur {
  const total = Math.max(1, m.fin - m.debut);
  const restant = m.fin - maintenant;
  return { restantS: Math.max(0, Math.ceil(restant / 1000)), part: Math.min(1, Math.max(0, (maintenant - m.debut) / total)), fini: restant <= 0 };
}

/** Ceux qui tournent d'abord, le plus proche de la fin en tête ; puis les finis, le plus récent en tête. */
export function trierMinuteurs(liste: Minuteur[], maintenant: number): Minuteur[] {
  const enCours = liste.filter((m) => m.fin > maintenant).sort((a, b) => a.fin - b.fin);
  const finis = liste.filter((m) => m.fin <= maintenant).sort((a, b) => b.fin - a.fin);
  return [...enCours, ...finis];
}

/** Les minuteurs arrivés à leur fin et pas encore annoncés. */
export const aAnnoncer = (liste: Minuteur[], maintenant: number) => liste.filter((m) => !m.annonce && m.fin <= maintenant);

/** La phrase dite à la fin d'un minuteur. */
export function phraseFin(m: Minuteur): string {
  if (m.phrase) return m.phrase;
  const quoi = m.nom || GENRES_MINUTEUR.find((g) => g.id === m.genre)?.nom || 'Minuteur';
  if (m.genre === 'raffinage') return `Raffinage terminé${m.lieu ? ' à ' + m.lieu : ''}${m.nom ? ' : ' + m.nom : ''}`;
  if (m.genre === 'vaisseau') return `${m.nom || 'Ton vaisseau'} est prêt${m.lieu ? ' à ' + m.lieu : ''}`;
  return `${quoi} : c'est l'heure`;
}
