// Envoi d'actions au jeu, partagé par le menu Actions et les boutons rapides de l'écran Vol.
// Règle de la licence du SDK : une action part seulement quand le joueur appuie sur un bouton,
// jamais toute seule. Un seul verrou pour toute l'app : fermé par défaut, il s'ouvre en gardant
// le cadenas appuyé 1 s et se referme après 60 s sans appui.
import type { ActionJeu } from '@copilote/domaine';
import { api, type StatutAction } from './api';
import { etat } from './etat.svelte';
import paquet from '../../../donnees/patchs/5.0.0/raccourcis.json';

/** Les actions du jeu derrière les boutons rapides (paquet de données du patch). */
export const RACCOURCIS = paquet;
/** Durée d'appui envoyée pour les actions « maintenir » du jeu (régler au maximum). Choix de l'app. */
export const MAINTIEN_MS = 500;

export const LIBELLES_STATUT: Record<StatutAction, string> = {
  ok: 'Envoyée', inconnue: 'Inconnue du jeu', carte_inactive: 'Pas disponible ici (mauvais siège ou mode)',
  trop_rapide: 'Trop rapide, réessaie', echec: 'Refusée par le jeu', maintien_interdit: 'Ne se maintient pas',
  bloquee: 'Bloquée par le jeu',
};

export interface Retour { texte: string; ok: boolean }

export const commande = $state({
  deverrouille: false,
  /** Passe à vrai un instant quand un bouton est pressé verrou fermé : le cadenas se signale. */
  rappel: false,
  /** Les actions que le jeu accepte en ce moment. */
  actions: [] as ActionJeu[],
  /** La liste du jeu est arrivée. Tant qu'elle manque, on ne dit pas « le jeu ne la propose pas ». */
  recues: false,
  /** Dernier retour du jeu, par identifiant d'action. */
  retours: {} as Record<string, Retour>,
});

let minuteurVerrou: ReturnType<typeof setTimeout> | undefined;
let demande = 0;

/** À appeler dans un `$effect` : recharge la liste quand le jeu (ou la démo) commence à accepter les actions. */
export function suivreActions() {
  const n = ++demande;
  if (!etat.actionsDisponibles) { commande.actions = []; commande.recues = false; return; }
  let essai: ReturnType<typeof setTimeout> | undefined;
  // Une liste vide ou perdue en route se redemande : le jeu vient de dire qu'il en a une.
  const demander = () => api.actionsJeu().catch(() => [] as ActionJeu[]).then((a) => {
    if (n !== demande) return;
    if (a.length) { commande.actions = a; commande.recues = true; } else essai = setTimeout(demander, 3_000);
  });
  demander();
  return () => clearTimeout(essai);
}

/** Le jeu propose-t-il cette action en ce moment ? */
export const proposee = (nom: string | null | undefined) => !!nom && commande.actions.some((a) => a.nom === nom);

function rearmer() {
  clearTimeout(minuteurVerrou);
  minuteurVerrou = setTimeout(() => (commande.deverrouille = false), 60_000);
}

export function deverrouiller() {
  commande.deverrouille = true;
  rearmer();
}

export function verrouiller() {
  clearTimeout(minuteurVerrou);
  commande.deverrouille = false;
}

/** Sans changement d'état après ce temps, on dit que l'appui n'a rien fait (une porte met quelques secondes). */
export const DELAI_EFFET_MS = 5_000;
export const SANS_EFFET = 'Sans effet visible';
const guets = new Map<string, ReturnType<typeof setInterval>>();

/** « Envoyée » veut seulement dire que le jeu a reçu l'action. On regarde si l'état bouge, et on le dit sinon. */
function guetter(cle: string, nom: string, avant: string, lire: () => string) {
  const debut = Date.now();
  const guet = setInterval(() => {
    const change = lire() !== avant;
    if (!change && Date.now() - debut < DELAI_EFFET_MS) return;
    clearInterval(guet);
    if (guets.get(cle) === guet) guets.delete(cle);
    if (!change) montrer(nom, { texte: SANS_EFFET, ok: false });
  }, 250);
  guets.set(cle, guet);
}

function montrer(nom: string, retour: Retour) {
  commande.retours[nom] = retour;
  // L'état Svelte rend un mandataire : on compare ce qu'il garde, pas l'objet d'origine.
  const garde = commande.retours[nom];
  setTimeout(() => { if (commande.retours[nom] === garde) delete commande.retours[nom]; }, retour.ok ? 1800 : 5000);
}

/**
 * Envoie une action au jeu, sur un appui du joueur. Verrou fermé : rien ne part, le cadenas se signale.
 * `lire` donne l'état que l'action doit changer, pour dire quand elle est restée sans effet.
 */
export async function envoyer(nom: string, maintienMs?: number, cle = nom, lire?: () => string): Promise<Retour | null> {
  if (!commande.deverrouille) {
    commande.rappel = true;
    setTimeout(() => (commande.rappel = false), 900);
    return null;
  }
  rearmer();
  clearInterval(guets.get(cle));
  guets.delete(cle);
  const avant = lire?.();
  let retour: Retour;
  try {
    const statut = await api.declencherAction(nom, maintienMs);
    retour = { texte: LIBELLES_STATUT[statut] ?? statut, ok: statut === 'ok' };
  } catch (e) {
    retour = { texte: String(e), ok: false };
  }
  montrer(nom, retour);
  if (retour.ok && lire && avant !== undefined) guetter(cle, nom, avant, lire);
  return retour;
}
