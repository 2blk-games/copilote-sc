// Les hangars exécutifs de Pyro : le cycle publié, recalé par ce que le joueur a vu aux lampes, et les alertes.
// Le recalage est gardé sur ce PC tant que la version du jeu ne change pas : une mise à jour peut décaler le cycle.
import brut from '../../../donnees/patchs/5.0.0/hangars-executifs.json';
import { creerMinuteur, cycleDe, etatHangars, ouvertures, recaler, type LampesVues, type PaquetHangars } from '@copilote/session';
import { api } from './api';
import { etat, horloge } from './etat.svelte';
import { carnet, enregistrerCarnet } from './session.svelte';

export const paquetHangars = brut as PaquetHangars;
export const cycle = cycleDe(paquetHangars);
const PUBLIEE = Date.parse(paquetHangars.ancre.ouverture);

const CLE = 'copilote.hangars.v1';
const MIN = 60_000;
/** Avances proposées pour l'alerte (minutes) ; un choix de l'app, pas une valeur du jeu. */
export const AVANCES = [5, 15, 30];

interface ReglagesHangars {
  /** Ce que le joueur a vu : l'ouverture recalée, la marge qui reste, quand, et dans quelle version du jeu. */
  vu: { ouverture: number; marge: number; le: number; version: string | null } | null;
  avance: number;
  /** Prévenir à chaque ouverture tant que le joueur est à Pyro. Éteint au départ. */
  suivre: boolean;
  /** La tuile est repliée : une ligne au lieu de tout. */
  replie: boolean;
}
const DEFAUT: ReglagesHangars = { vu: null, avance: 15, suivre: false, replie: false };
function lire(): ReglagesHangars {
  try { return { ...DEFAUT, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') }; } catch { return { ...DEFAUT }; }
}
export const hangars: ReglagesHangars = $state(lire());
export const enregistrerHangars = () => localStorage.setItem(CLE, JSON.stringify(hangars));
window.addEventListener('storage', (e) => { if (e.key === CLE) Object.assign(hangars, lire()); });

/** Le numéro exact du jeu installé (« 5.0.205.51942 »), lu une fois. */
let installee = $state<string | null>(null);
let demandee = false;
export function lireVersionInstallee() {
  if (demandee) return;
  demandee = true;
  api.lireControle().then((f) => (installee = f.installe?.version ?? null)).catch(() => {});
}

/** Le recalage du joueur vaut-il encore ? Pas après une mise à jour du jeu. */
const vuValable = () => (hangars.vu && !(hangars.vu.version && installee && hangars.vu.version !== installee) ? hangars.vu : null);

/** L'ouverture qui sert d'ancre, d'où elle vient et ce qu'elle vaut. */
export function ancre() {
  const vu = vuValable();
  return vu ? { ouverture: vu.ouverture, origine: 'joueur' as const, marge: vu.marge, le: vu.le } : { ouverture: PUBLIEE, origine: 'publiee' as const, marge: null, le: PUBLIEE };
}
export const perime = () => !!hangars.vu && !vuValable();
export const etatDesHangars = (t = horloge.maintenant) => etatHangars(cycle, ancre().ouverture, t);
export const prochaines = (nombre: number, t = horloge.maintenant) => ouvertures(cycle, ancre().ouverture, t, nombre);

const PREFIXE = 'hangars-exec-';
const idDe = (ouverture: number) => `${PREFIXE}${Math.round(ouverture / MIN)}`;
/** L'alerte déjà posée pour cette ouverture, même si un recalage l'a déplacée de quelques minutes. */
export const alertePour = (ouverture: number) => carnet.minuteurs.find((m) => m.id.startsWith(PREFIXE) && Math.abs(Number(m.id.slice(PREFIXE.length)) * MIN - ouverture) < 30 * MIN) ?? null;

export function basculerAlerte(ouverture: number) {
  const deja = alertePour(ouverture);
  if (deja) carnet.minuteurs = carnet.minuteurs.filter((m) => m.id !== deja.id);
  else poserAlerte(ouverture);
  enregistrerCarnet();
}
function poserAlerte(ouverture: number) {
  const t = Date.now(), reste = Math.round((ouverture - t) / MIN), avance = Math.min(hangars.avance, reste);
  const s = Math.max(1, Math.round((ouverture - avance * MIN - t) / 1000));
  carnet.minuteurs.push({
    ...creerMinuteur(idDe(ouverture), 'autre', 'Hangars exécutifs', 'Pyro', s, t),
    phrase: avance > 0 ? `Les hangars exécutifs ouvrent dans ${avance} minute${avance > 1 ? 's' : ''}` : 'Les hangars exécutifs ouvrent',
  });
}

/** Le joueur dit ce qu'il voit aux lampes. Les alertes déjà posées suivent le nouveau calage. */
export function calerSurLampes(vues: LampesVues, vientDeChanger: boolean) {
  const t = Date.now(), r = recaler(cycle, ancre().ouverture, t, vues, vientDeChanger);
  hangars.vu = { ouverture: r.ouverture, marge: r.marge, le: t, version: installee };
  enregistrerHangars();
  if (Math.abs(r.decalage) >= 1000) {
    for (const m of carnet.minuteurs.filter((x) => x.id.startsWith(PREFIXE) && x.fin > t)) {
      m.id = idDe(Number(m.id.slice(PREFIXE.length)) * MIN + r.decalage);
      m.fin += r.decalage;
    }
    enregistrerCarnet();
  }
  return r;
}
export function oublierCalage() {
  hangars.vu = null;
  enregistrerHangars();
}

/** À appeler une fois, dans la fenêtre principale : pose l'alerte de la prochaine ouverture si le joueur suit le cycle et se trouve à Pyro. */
export function suivreHangars() {
  lireVersionInstallee();
  let faite = 0;
  $effect.root(() => {
    $effect(() => {
      if (!hangars.suivre || etat.contexte === null || etat.lieu?.chemin[0]?.toLowerCase() !== 'pyro') return;
      const suivante = prochaines(2).find((o) => o.debut - hangars.avance * MIN > horloge.maintenant)?.debut;
      // Une seule fois par ouverture : une alerte retirée à la main ne revient pas.
      if (!suivante || Math.abs(suivante - faite) < 30 * MIN) return;
      faite = suivante;
      if (!alertePour(suivante)) { poserAlerte(suivante); enregistrerCarnet(); }
    });
  });
}
