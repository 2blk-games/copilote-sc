// La liaison du téléphone avec le PC : appairage par le code du QR code, flux de l'état en direct
// (événements SSE), commandes. Tout passe par l'adresse qui a servi la page, donc par le PC.
import type { Minuteur } from '@copilote/session';
import type { Pont } from '../lib/pont';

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
export const carnet = $state({ minuteurs: [] as Minuteur[], favoris: [] as string[] });

const RAISONS: Record<string, string> = {
  code_perime: 'Ce code a déjà servi, ou il a plus de dix minutes. Affiche un nouveau QR code sur le PC.',
  code_faux: 'Ce code n\'est pas le bon. Scanne le QR code affiché sur le PC.',
  ecriture: 'Le PC n\'a pas pu enregistrer ce téléphone. Regarde l\'écran Téléphone du Copilote.',
};

/** Sans nouvelles pendant ce temps (le PC en donne toutes les 4 s), la liaison est tenue pour perdue. */
const SILENCE_MS = 11_000;
const REESSAI_MS = 3_000;

const abonnes = new Map<string, Set<(donnees: never) => void>>();
let flux: EventSource | null = null;
let version: string | null = null;
let essai = false;

function recevoir(nom: string, texte: string) {
  liaison.vuLe = Date.now();
  if (nom === 'battement') return;
  const donnees = JSON.parse(texte);
  if (donnees == null) return;
  if (nom === 'infos') {
    liaison.actions = donnees.actions;
    // Le PC a été mis à jour : cette page est l'ancienne.
    if (version && version !== donnees.version) location.reload();
    version = donnees.version;
  } else if (nom === 'carnet') {
    carnet.minuteurs = donnees.minuteurs ?? [];
    carnet.favoris = donnees.favoris ?? [];
  }
  for (const f of abonnes.get(nom) ?? []) f(donnees as never);
}

function fermer(phase: Phase, raison: string | null = null) {
  flux?.close();
  flux = null;
  liaison.phase = phase;
  liaison.raison = raison;
}

function ouvrirFlux() {
  flux?.close();
  const f = (flux = new EventSource('/api/flux'));
  f.onopen = () => { liaison.phase = 'relie'; liaison.vuLe = Date.now(); };
  f.onerror = () => { if (flux === f) fermer('perdu'); };
  for (const nom of ['etat-direct', 'carnet', 'infos', 'battement']) f.addEventListener(nom, (e) => recevoir(nom, (e as MessageEvent<string>).data));
  f.addEventListener('retire', () => { if (flux === f) fermer('inconnu', 'Ce téléphone a été retiré sur le PC.'); });
}

async function joindre(chemin: string, corps?: unknown): Promise<Response> {
  return fetch(chemin, {
    method: corps === undefined ? 'GET' : 'POST',
    headers: corps === undefined ? {} : { 'content-type': 'application/json' },
    body: corps === undefined ? undefined : JSON.stringify(corps),
    signal: AbortSignal.timeout(6_000),
    cache: 'no-store',
  });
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
  if (essai || flux) return;
  essai = true;
  try {
    const { jumele } = await (await joindre('/api/session')).json();
    if (jumele) ouvrirFlux();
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
  if (/^[0-9a-f]{32}$/.test(code)) {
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
    if (flux && Date.now() - liaison.vuLe > SILENCE_MS) fermer('perdu');
    if (!flux && liaison.phase === 'perdu') rejoindre();
  }, REESSAI_MS);
  // Au retour d'une veille, inutile d'attendre le prochain tour.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (flux && Date.now() - liaison.vuLe > SILENCE_MS) fermer('perdu');
    if (!flux) rejoindre();
  });
}

/** Le pont des bibliothèques partagées : mêmes commandes que l'app du PC, celles qu'un téléphone a le droit d'appeler. */
export const pontTelephone: Pont = {
  async invoke(commande, args) {
    let r: Response;
    try {
      r = await joindre(`/api/commande/${encodeURIComponent(commande)}`, args ?? {});
    } catch {
      throw 'Le PC ne répond pas';
    }
    const v = await r.json().catch(() => null);
    if (!r.ok) throw v?.erreur ?? 'Refusé par le PC';
    return v;
  },
  async ecouter(evenement, recu) {
    const s = abonnes.get(evenement) ?? new Set();
    s.add(recu as (donnees: never) => void);
    abonnes.set(evenement, s);
    return () => s.delete(recu as (donnees: never) => void);
  },
};
