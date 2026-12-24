// Mise en forme des valeurs affichées. Fonctions pures, testées avec Vitest.

const ESPACE_FINE = '\u202f';

const MOINS = '\u2212';

/** Entier lisible : 186400 → « 186 400 », -43200 → « −43 200 » (espaces fines, vrai signe moins). */
export function formatNombre(n: number): string {
  // Le vrai signe moins (U+2212) : de la largeur du « + », à la hauteur des chiffres.
  const signe = n < 0 ? MOINS : '';
  const chiffres = Math.abs(Math.round(n)).toString();
  return signe + chiffres.replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_FINE);
}

/** Écart signé : 186400 → « +186 400 », -500 → « −500 », 0 → « 0 ». */
export function formatEcart(n: number): string {
  return (n > 0 ? '+' : '') + formatNombre(n);
}

/**
 * Jour court pour dater une source : « 22 déc. », avec l'année si ce n'est pas celle en cours (« 3 janv. 2025 »).
 * Une date illisible donne une chaîne vide.
 */
export function formatJour(date: string | number | Date, maintenant: Date = new Date()): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(d.getFullYear() === maintenant.getFullYear() ? {} : { year: 'numeric' }) });
}

/** Durée lisible sur le second écran : 108 → « 1 min 48 », 42 → « 42 s », 3700 → « 1 h 01 ». */
export function formatDuree(secondes: number): string {
  const s = Math.max(0, Math.round(secondes));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
  return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
}

/** Durée compacte pour le HUD : 108 → « 1:48 », 3700 → « 1:01:40 ». */
export function formatChrono(secondes: number): string {
  const s = Math.max(0, Math.round(secondes));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Distance : 850 → « 850 m », 41800000 → « 41 800 km », 2.5e9 → « 2,5 Gm ». */
export function formatDistance(metres: number): string {
  const m = Math.abs(metres);
  if (m < 1000) return `${Math.round(m)} m`;
  if (m < 1e9) return `${formatNombre(m / 1000)} km`;
  return `${(m / 1e9).toFixed(1).replace('.', ',')} Gm`;
}

/** Part entre 0 et 1, bornée, pour une jauge. Un total nul donne 0. */
export function part(faits: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(1, Math.max(0, faits / total));
}
