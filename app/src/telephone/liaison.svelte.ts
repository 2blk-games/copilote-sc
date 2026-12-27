// La liaison du téléphone avec le PC : appairage par le code du QR code, flux de l'état en direct
// et commandes. Le chemin (liaison directe ou HTTPS) est l'affaire de canal.ts.
import type { FicheCourte } from '../lib/missions.svelte';
import type { Minuteur } from '@copilote/session';
import type { BilanRoche } from '../lib/minage-bilan';
import type { RecolteIci } from '../lib/recolte-sol';
import type { TenueTelephone } from '../lib/telephone.svelte';
import type { Pont } from '../lib/pont';
import { guidage } from '../lib/guidage.svelte';
import { poserAccent } from '../lib/couleurs.svelte';
import { canal, directe, joindre } from './canal';

/** `ouverture` : on demande au PC ; `inconnu` : pas (ou plus) appairé ; `relie` ; `perdu` : le PC ne répond plus. */
export type Phase = 'ouverture' | 'inconnu' | 'relie' | 'perdu';

export const liaison = $state({
  phase: 'ouverture' as Phase,
  /** Pourquoi le téléphone n'est pas appairé. */
  raison: null as string | null,
  /** Le PC accepte les actions envoyées par ce téléphone. */
  actions: true,
  /** Dernier signe de vie du PC (ms). */
  vuLe: Date.now(),
});

/** Ce que le PC partage de son carnet. */
export const carnet = $state({ minuteurs: [] as Minuteur[], favoris: [] as string[], roche: null as BilanRoche | null, fiches: [] as FicheCourte[], tenue: null as TenueTelephone | null, recolte: null as RecolteIci | null });

const RAISONS: Record<string, string> = {
  code_perime: 'Ce code a déjà servi, ou il a plus de dix minutes. Affiche un nouveau QR code sur le PC.',
  code_faux: 'Ce code n\'est pas le bon. Scanne le QR code affiché sur le PC.',
  ecriture: 'Le PC n\'a pas pu enregistrer ce téléphone. Regarde l\'écran Téléphone du Copilote.',
};

/** Sans nouvelles pendant ce temps (le PC en donne toutes les 4 s), la liaison est tenue pour perdue. */
const SILENCE_MS = 11_000;
const REESSAI_MS = 3_000;

const abonnes = new Map<string, Set<(donnees: never) => void>>();
/** Arrête le suivi en cours ; null quand rien ne suit le PC. */
let arreter: (() => void) | null = null;
let version: string | null = null;
let essai = false;

function recevoir(nom: string, donnees: any) {
  liaison.vuLe = Date.now();
  liaison.phase = 'relie';
  if (nom === 'retire') return fermer('inconnu', 'Ce téléphone a été retiré sur le PC.');
  if (nom === 'battement' || donnees == null) return;
  if (nom === 'infos') {
    liaison.actions = donnees.actions;
    // Le PC a été mis à jour : cette page est l'ancienne.
    if (version && version !== donnees.version) canal.relancer();
    version = donnees.version;
  } else if (nom === 'carnet') {
    carnet.minuteurs = donnees.minuteurs ?? [];
    carnet.favoris = donnees.favoris ?? [];
    carnet.roche = donnees.roche ?? null;
    guidage.plan = donnees.trajet ?? null;
    guidage.arriveLe = donnees.arriveLe ?? null;
    carnet.fiches = donnees.fiches ?? [];
    carnet.tenue = donnees.tenue ?? null;
    carnet.recolte = donnees.recolte ?? null;
    // La couleur choisie sur le PC ; un PC d'avant cette option n'en envoie pas.
    poserAccent(donnees.accent ?? null);
  }
  for (const f of abonnes.get(nom) ?? []) f(donnees as never);
}

function fermer(phase: Phase, raison: string | null = null) {
  arreter?.();
  arreter = null;
  liaison.phase = phase;
  liaison.raison = raison;
}

function suivre() {
  arreter?.();
  liaison.vuLe = Date.now();
  // Un suivi remplacé par un autre ne doit plus rien changer.
  const moi = canal.suivre((nom, d) => { if (arreter === moi) recevoir(nom, d); }, () => { if (arreter === moi) fermer('perdu'); });
  arreter = moi;
}

/** Le modèle du téléphone quand le navigateur le donne (Chrome sur Android), sinon un nom simple. */
async function nomAppareil(): Promise<string> {
  const ua = (navigator as { userAgentData?: { getHighEntropyValues(l: string[]): Promise<{ model?: string }> } }).userAgentData;
  const modele = await ua?.getHighEntropyValues(['model']).then((v) => v.model, () => '');
  if (modele) return modele;
  if (/iPad/.test(navigator.userAgent)) return 'iPad';
  if (/iPhone/.test(navigator.userAgent)) return 'iPhone';
  return /Android/.test(navigator.userAgent) ? 'Téléphone Android' : 'Navigateur';
}

/** Reprend la liaison : le PC nous connaît-il toujours ? */
async function rejoindre() {
  if (essai || arreter) return;
  essai = true;
  try {
    if (await canal.jumele()) suivre();
    else fermer('inconnu', liaison.raison);
  } catch {
    if (liaison.phase !== 'inconnu') liaison.phase = 'perdu';
  } finally {
    essai = false;
  }
}

/** À appeler une fois : consomme le code du QR code s'il y en a un, puis suit le PC. */
export async function relier() {
  const code = location.hash.slice(1);
  // Par la liaison directe, l'écran d'attente a déjà fait l'appairage.
  if (!directe && /^[0-9a-f]{32}$/.test(code)) {
    // Le code ne reste ni dans l'adresse ni dans l'historique.
    history.replaceState(null, '', location.pathname);
    try {
      const r = await joindre('/api/jumeler', { code, nom: await nomAppareil() });
      if (!r.ok) liaison.raison = RAISONS[(await r.json()).erreur] ?? 'Le PC a refusé ce téléphone.';
    } catch {
      liaison.raison = 'Le PC n\'a pas répondu pendant l\'appairage. Rescanne le QR code.';
    }
  }
  await rejoindre();
  setInterval(() => {
    if (arreter && Date.now() - liaison.vuLe > SILENCE_MS) fermer('perdu');
    if (!arreter && liaison.phase === 'perdu') rejoindre();
  }, REESSAI_MS);
  // Au retour d'une veille, inutile d'attendre le prochain tour.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (arreter && Date.now() - liaison.vuLe > SILENCE_MS) fermer('perdu');
    if (!arreter) rejoindre();
  });
}

/** Le pont des bibliothèques partagées : mêmes commandes que l'app du PC, celles qu'un téléphone a le droit d'appeler. */
export const pontTelephone: Pont = {
  async invoke(commande, args) {
    try {
      return (await canal.commande(commande, args ?? {})) as never;
    } catch (e) {
      throw (e as { refus?: string })?.refus ?? 'Le PC ne répond pas';
    }
  },
  async ecouter(evenement, recu) {
    const s = abonnes.get(evenement) ?? new Set();
    s.add(recu as (donnees: never) => void);
    abonnes.set(evenement, s);
    return () => s.delete(recu as (donnees: never) => void);
  },
};
