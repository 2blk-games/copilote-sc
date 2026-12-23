// Garder l'écran du téléphone allumé (Screen Wake Lock), sans le vider pour rien :
// - tant que le PC répond, l'écran reste allumé ;
// - jeu fermé et personne ne touche l'écran depuis 3 min : une horloge sombre remplace le panneau ;
// - PC muet depuis 5 min : on rend la main au téléphone, qui se met en veille comme d'habitude.
// Le navigateur ne donne le verrou que sur une page chiffrée (https) et visible.
import { etat, horloge } from '../lib/etat.svelte';
import { liaison } from './liaison.svelte';

const REPOS_MS = 3 * 60_000;
const ABANDON_MS = 5 * 60_000;

export const veille = $state({
  /** L'écran est tenu allumé en ce moment. */
  tenu: false,
  /** Pourquoi il ne l'est pas, si on l'a demandé en vain. */
  refus: null as string | null,
  /** Le message est à l'écran ; ensuite il ne reste qu'un picto à toucher. */
  direRefus: false,
  toucheLe: Date.now(),
});

let verrou: WakeLockSentinel | null = null;
let demande = false;
let minuteurRefus: ReturnType<typeof setTimeout> | undefined;

/** Montre pourquoi l'écran n'est pas tenu allumé, quelques secondes. */
export function direRefus() {
  veille.direRefus = true;
  clearTimeout(minuteurRefus);
  minuteurRefus = setTimeout(() => (veille.direRefus = false), 9_000);
}
function refuser(texte: string) {
  const nouveau = veille.refus !== texte;
  veille.refus = texte;
  if (nouveau) direRefus();
}

/** Le jeu tourne (ou la démo). */
export const enJeu = () => etat.mode === 'demo' || etat.connexions.telemetrie === 'connectee';
/** L'heure à partir de laquelle rien ne se passe : dernier toucher, ou dernier instant de jeu. */
let jeuLe = Date.now();

export function auRepos(): boolean {
  if (enJeu()) jeuLe = horloge.maintenant;
  return !enJeu() && horloge.maintenant - Math.max(jeuLe, veille.toucheLe) > REPOS_MS;
}

const voulu = () => liaison.phase === 'relie' || Date.now() - liaison.vuLe < ABANDON_MS;

async function tenir() {
  if (verrou || demande || document.hidden || !voulu()) return;
  if (!('wakeLock' in navigator)) {
    refuser('Ce navigateur ne sait pas garder l\'écran allumé. Ouvre la page dans Chrome, ou allonge la mise en veille dans les réglages du téléphone.');
    return;
  }
  demande = true;
  try {
    const v = await navigator.wakeLock.request('screen');
    verrou = v;
    veille.tenu = true;
    veille.refus = null;
    v.addEventListener('release', () => { if (verrou === v) { verrou = null; veille.tenu = false; } });
  } catch {
    refuser('Le téléphone refuse de garder l\'écran allumé. Coupe l\'économiseur de batterie, ou branche-le.');
  } finally {
    demande = false;
  }
}

/** À appeler une fois. Le verrou saute à chaque passage en arrière-plan : on le reprend au retour. */
export function garderAllume() {
  tenir();
  document.addEventListener('visibilitychange', tenir);
  document.addEventListener('pointerdown', () => { veille.toucheLe = Date.now(); tenir(); }, { capture: true });
  setInterval(() => { if (voulu()) tenir(); else verrou?.release(); }, 10_000);
}
