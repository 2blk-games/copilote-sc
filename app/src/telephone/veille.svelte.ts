// Garder l'écran du téléphone allumé, comme pendant une vidéo, sans le vider pour rien :
// - tant que le PC répond, l'écran reste allumé, par deux moyens à la fois : le verrou d'écran du
//   navigateur (Screen Wake Lock) et une vidéo muette derrière le panneau (video.ts) ;
// - un verrou rendu par le téléphone est repris aussitôt, au plus tard au tour suivant (3 s) ;
// - jeu fermé et personne ne touche l'écran depuis 3 min : une horloge sombre remplace le panneau ;
// - PC muet depuis 10 min : on rend la main au téléphone, qui se met en veille comme d'habitude.
// Le navigateur ne donne le verrou que sur une page chiffrée (https) et visible.
import { etat, horloge } from '../lib/etat.svelte';
import { liaison } from './liaison.svelte';
import { videoVeille, type VideoVeille } from './video';

const REPOS_MS = 3 * 60_000;
const ABANDON_MS = 10 * 60_000;
const TOUR_MS = 3_000;

export const veille = $state({
  /** L'écran est tenu allumé en ce moment, par le verrou ou par la vidéo. */
  tenu: false,
  /** Lequel des deux moyens tient. */
  verrou: false,
  video: false,
  /** Pourquoi il ne l'est pas, si on l'a demandé en vain. */
  refus: null as string | null,
  /** Le message est à l'écran ; ensuite il ne reste qu'un picto à toucher. */
  direRefus: false,
  toucheLe: Date.now(),
});

let video: VideoVeille | null = null;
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

/** Relit ce qui tient l'écran ; prévient seulement quand plus rien ne le tient. */
function constater() {
  veille.verrou = !!verrou;
  veille.video = video?.avance() ?? false;
  veille.tenu = veille.verrou || veille.video;
  if (veille.tenu) { veille.refus = null; veille.direRefus = false; }
}

async function tenir() {
  if (document.hidden || !voulu()) return;
  video?.jouer();
  if (verrou || demande) return constater();
  let refus: string;
  if (!('wakeLock' in navigator)) {
    refus = 'Ce navigateur ne sait pas garder l\'écran allumé. Ouvre la page dans Chrome, ou allonge la mise en veille dans les réglages du téléphone.';
  } else {
    demande = true;
    try {
      const v = await navigator.wakeLock.request('screen');
      verrou = v;
      v.addEventListener('release', () => {
        if (verrou !== v) return;
        verrou = null;
        constater();
        // Rendu page visible : c'est le téléphone qui l'a repris. On le redemande sans attendre.
        if (!document.hidden) setTimeout(tenir, 250);
      });
      return constater();
    } catch {
      refus = 'Le téléphone refuse de garder l\'écran allumé. Touche le panneau une fois, coupe l\'économiseur de batterie, ou branche-le.';
    } finally {
      demande = false;
    }
  }
  // La vidéo met un instant à partir : on ne crie pas avant de savoir.
  await new Promise((ok) => setTimeout(ok, 1_500));
  constater();
  if (!veille.tenu && !document.hidden) refuser(refus);
}

function lacher() {
  video?.arreter();
  verrou?.release();
  constater();
}

/** À appeler une fois. Tout s'arrête quand la page passe en arrière-plan : on le reprend au retour. */
export function garderAllume() {
  video = videoVeille(constater);
  tenir();
  document.addEventListener('visibilitychange', tenir);
  document.addEventListener('pointerdown', () => { veille.toucheLe = Date.now(); }, { capture: true });
  // La lecture d'une vidéo se débloque sur un geste terminé, pas sur le premier contact.
  document.addEventListener('click', tenir, { capture: true });
  document.addEventListener('pointerup', tenir, { capture: true });
  setInterval(() => { if (voulu()) tenir(); else lacher(); }, TOUR_MS);
}
