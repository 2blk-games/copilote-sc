// Le trajet en cours, partagé par toute l'app : tracé sur la Carte, il reste actif quand on change
// d'écran, avance avec ce que le jeu annonce, et s'affiche aussi sur le HUD et le téléphone.
// Le jeu n'accepte aucune destination d'une app (SDK 5.0) : on donne le nom à chercher et on ouvre sa
// carte, seulement sur un appui du joueur (ADR 0006 et 0022).
import { lireGuidage, planifierGuidage, type Atlas, type Guidage, type Objet, type PlanGuidage } from '@copilote/carte';
import { api } from './api';
import { etat, horloge } from './etat.svelte';

const CLE = 'copilote.trajet.v1';
/** Un trajet de la veille ne revient pas à l'ouverture de l'app. */
const PEREMPTION_MS = 12 * 3_600_000;
/** « Tu es arrivé » reste affiché ce temps, puis le trajet s'efface. */
const FIN_MS = 60_000;
/** L'action du jeu qui ouvre sa carte. */
export const CARTE_DU_JEU = 'v_starmap';

export interface TrajetEnCours { plan: PlanGuidage | null; arriveLe: number | null }

function lire(): TrajetEnCours {
  try {
    const lu = JSON.parse(localStorage.getItem(CLE) ?? 'null');
    if (lu?.plan?.etapes?.length && Date.now() - lu.poseLe < PEREMPTION_MS) return { plan: lu.plan, arriveLe: lu.arriveLe ?? null };
  } catch { /* illisible : pas de trajet */ }
  return { plan: null, arriveLe: null };
}

export const guidage: TrajetEnCours = $state(lire());

function enregistrer() {
  if (guidage.plan) localStorage.setItem(CLE, JSON.stringify({ plan: guidage.plan, arriveLe: guidage.arriveLe, poseLe: Date.now() }));
  else localStorage.removeItem(CLE);
}

// Une autre fenêtre de l'app a changé le trajet : on le reprend.
window.addEventListener('storage', (e) => { if (e.key === CLE) Object.assign(guidage, lire()); });

export function poserTrajet(atlas: Atlas, de: Objet, vers: Objet) {
  guidage.plan = planifierGuidage(atlas, de, vers);
  guidage.arriveLe = null;
  enregistrer();
}

export function effacerTrajet() {
  guidage.plan = null;
  guidage.arriveLe = null;
  enregistrer();
}

/** Où en est le trajet, d'après le dernier état du jeu ; null sans trajet. À lire dans un `$derived`. */
export function lectureGuidage(): Guidage | null {
  if (!guidage.plan) return null;
  const g = lireGuidage(guidage.plan, { chemin: etat.lieu?.chemin ?? [], quantum: etat.quantum });
  return guidage.arriveLe ? { ...g, phase: 'arrive', autre: null } : g;
}

/** À appeler une fois, dans la fenêtre principale : elle seule fait avancer le trajet. */
export function tenirGuidage() {
  $effect.root(() => {
    const g = $derived(lectureGuidage());
    // Des valeurs simples : l'état du jeu change quatre fois par seconde, pas elles.
    const index = $derived(g?.index ?? 0), hors = $derived(g?.horsTrajet ?? false), arrive = $derived(g?.phase === 'arrive');
    const lieu = $derived(etat.lieu?.chemin.join('\n') ?? '');
    $effect(() => {
      if (!guidage.plan || hors || guidage.plan.index === index) return;
      guidage.plan.index = index;
      enregistrer();
    });
    $effect(() => {
      if (arrive && guidage.arriveLe === null) { guidage.arriveLe = Date.now(); enregistrer(); }
    });
    $effect(() => { if (guidage.arriveLe !== null && horloge.maintenant - guidage.arriveLe > FIN_MS) effacerTrajet(); });
    $effect(() => {
      if (!hors || !guidage.plan) return;
      const vers = guidage.plan.vers, chemin = lieu.split('\n');
      import('./lieux.svelte').then(async (l) => {
        await l.chargerLieux();
        const t = l.departEtArrivee(chemin, vers);
        if (t && guidage.plan?.vers === vers) poserTrajet(t.atlas, t.de, t.vers);
      }).catch(() => {});
    });
  });
}

/**
 * Sur un appui du joueur : copie le nom de l'étape sur le PC et, si le jeu le permet, ouvre sa carte.
 * Rend la phrase à afficher.
 */
export async function viserEtape(nom: string, ouvrir: boolean, copier: () => Promise<unknown> = () => api.copierTexte(nom)): Promise<string> {
  const copie = await copier().then(() => true, () => false);
  const suite = copie ? `« ${nom} » est copié : colle-le dans la recherche (Ctrl+V), ou tape-le.` : `Cherche « ${nom} ».`;
  if (!ouvrir) return suite;
  const statut = await api.declencherAction(CARTE_DU_JEU).catch(() => null);
  if (statut === 'ok') return `Carte du jeu demandée. ${suite}`;
  return `${statut === null ? 'Le jeu n\'a pas répondu' : 'Le jeu n\'ouvre pas sa carte ici'} : ouvre-la toi-même. ${suite}`;
}
