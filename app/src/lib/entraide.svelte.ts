// Repères et entraide (ADR 0034). La position vient du seul /showlocation, tapé par le joueur ; les
// repères restent sur ce PC. La télémétrie sert ici à afficher, jamais à remplir un code à partager.
// La fenêtre principale tient l'état ; le HUD le reçoit par le stockage local.
import {
  ancrer, coder, decoder, encoreValable, ephemere, memeRepere, message, revenir, surLeTrajet, DUREE_ALERTE_MS, MAX, SYSTEMES,
  type Ancre, type Lecture, type Releve, type Repere, type Retour, type Systeme, type Vec3,
} from '@copilote/entraide';
import { trajet, trouverLieu, trouverDestination, type Trajet } from '@copilote/carte';
import { api } from './api';
import { etat, horloge } from './etat.svelte';
import { guidage } from './guidage.svelte';
import { atlasDesLieux, chargerLieux } from './lieux.svelte';
import { ancreDuLieu, astreEntier, construireMonde, decrire, type Monde, type PaquetRotations } from './monde';
import { ecouter } from './pont';
import { phraseRetour, repereDeMort } from './reperes';
import { nouvelId } from './session.svelte';
import { annoncer } from './voix.svelte';

const CLE = 'copilote.reperes.v1';
interface Entraide {
  reperes: Repere[];
  /** Lire le presse-papiers de soi-même à chaque /showlocation. Coupé tant que le joueur ne l'allume pas. */
  suivre: boolean;
  /** Le repère vers lequel on revient. */
  guide: string | null;
  /** Le nom mis dans les messages, choisi par le joueur. */
  pseudo: string;
  dernier: Releve | null;
  avant: Releve | null;
  /** Le système choisi à la main pour ce dernier relevé, quand rien d'autre ne le dit. */
  systeme: Systeme | null;
  /** Dernière mort déjà traitée (ms). */
  mortVue: number;
}
const VIDE: Entraide = { reperes: [], suivre: false, guide: null, pseudo: '', dernier: null, avant: null, systeme: null, mortVue: 0 };

function lire(): Entraide {
  try {
    const lu = JSON.parse(localStorage.getItem(CLE) ?? 'null');
    if (lu && Array.isArray(lu.reperes)) return { ...VIDE, ...lu };
  } catch { /* illisible : on repart de zéro */ }
  return structuredClone(VIDE);
}
export const entraide: Entraide = $state(lire());
export const enregistrerEntraide = () => localStorage.setItem(CLE, JSON.stringify(entraide));
window.addEventListener('storage', (e) => { if (e.key === CLE) Object.assign(entraide, lire()); });

// ---- le monde du patch, chargé au premier besoin
let monde = $state.raw<Monde | null>(null);
let demande: Promise<void> | null = null;
export const chargerMonde = () => (demande ??= Promise.all([chargerLieux(), import('../../../donnees/patchs/5.0.0/rotations.json')])
  .then(([, r]) => { monde = construireMonde(atlasDesLieux()!, r.default as PaquetRotations); })
  .catch((e) => { demande = null; throw e; }));
export const mondePret = () => monde;

// ---- où est le joueur
/** `sur` : établi par les coordonnées ou choisi par le joueur, donc partageable. Sinon le système vient de la télémétrie : à afficher seulement. */
export interface Situation { ancre: Ancre; sur: boolean }
export function situation(): Situation | null {
  if (!monde || !entraide.dernier) return null;
  const seule = ancrer(entraide.dernier, monde.corps, monde.fixes, entraide.systeme);
  if (seule) return { ancre: seule, sur: true };
  const s = trouverLieu(monde.atlas, etat.lieu?.chemin ?? [])?.systeme;
  const a = s && ancrer(entraide.dernier, monde.corps, monde.fixes, s);
  return a ? { ancre: a, sur: false } : null;
}
export const direEndroit = (a: Ancre) => (monde ? (astreEntier(a) ? `Quelque part sur ${monde.corps.find((c) => c.id === a.corps)?.nom}` : decrire(monde, a)) : '');

/** Une nouvelle position donnée par le jeu. Rend faux si c'est la même qu'avant. */
export function recevoirPosition(r: Releve): boolean {
  const d = entraide.dernier;
  if (d && d.p.every((x, i) => x === r.p[i])) return false;
  entraide.avant = d;
  entraide.dernier = r;
  entraide.systeme = null;
  enregistrerEntraide();
  return true;
}
/** Sur un clic : lit la position copiée. Rend la phrase à afficher. */
export async function collerPosition(): Promise<string> {
  const r = await api.lirePosition();
  if (!r) return 'Pas de position dans le presse-papiers. Tape /showlocation dans le chat du jeu, puis reviens cliquer.';
  return recevoirPosition(r) ? 'Position lue.' : 'C\'est la même position que tout à l\'heure : retape /showlocation dans le jeu.';
}
export async function suivrePositions(actif: boolean) {
  await api.suivrePosition(actif);
  entraide.suivre = actif;
  enregistrerEntraide();
}

// ---- repères
export const actifs = () => entraide.reperes.filter((r) => encoreValable(r, horloge.maintenant));

export function ajouter(r: Omit<Repere, 'id' | 'creeLe' | 'finLe' | 'recu' | 'approximatif'>): Repere {
  const creeLe = Date.now();
  return poser({ ...r, id: nouvelId(), creeLe, finLe: ephemere(r.type) ? creeLe + DUREE_ALERTE_MS : null, recu: false, approximatif: false });
}
function poser(r: Repere): Repere {
  entraide.reperes = [r, ...entraide.reperes].slice(0, MAX.reperes);
  enregistrerEntraide();
  return r;
}
export function retirer(id: string) {
  entraide.reperes = entraide.reperes.filter((r) => r.id !== id);
  if (entraide.guide === id) entraide.guide = null;
  enregistrerEntraide();
}
export function guider(id: string | null) {
  entraide.guide = id;
  enregistrerEntraide();
}
/** Le code d'un autre joueur. Un repère déjà reçu est rendu tel quel. */
export function recevoirCode(texte: string): Lecture {
  if (!monde) return { ok: false, raison: 'absent' };
  const lu = decoder(texte, new Set(monde.corps.map((c) => c.id)), nouvelId(), Date.now());
  if (!lu.ok) return lu;
  const connu = entraide.reperes.find((r) => memeRepere(r, lu.repere));
  return { ok: true, repere: connu ?? poser(lu.repere) };
}
export const messageDe = (r: Repere) => message(r, direEndroit(r.ancre));
export const codeDe = coder;

/** Revenir à un repère depuis la dernière position ; null sans position, ou dans un autre système. */
export function retourVers(r: Repere): Retour | null {
  const ici = situation();
  if (!monde || !ici || !entraide.dernier || astreEntier(r.ancre)) return null;
  return revenir(r.ancre, entraide.dernier, ici.ancre, monde.corps, entraide.avant);
}
export const repereGuide = () => actifs().find((r) => r.id === entraide.guide) ?? null;

// ---- dangers près de la route
const enMetres = (p: Vec3): Vec3 => [p[0] * 1000, p[1] * 1000, p[2] * 1000];
export function dangersPres(t: Trajet | null): Repere[] {
  if (!monde || !t) return [];
  const segments = t.etapes.flatMap((e) => (e.type === 'vol' ? [{ systeme: e.systeme, a: enMetres(e.a.pos), b: enMetres(e.b.pos) }] : []));
  return surLeTrajet(actifs().filter((r) => r.type === 'danger'), segments, monde.corps, horloge.maintenant);
}
/** Les dangers sur la route réglée dans le jeu, sinon sur le trajet tracé dans l'app. */
export function dangersDeRoute(): Repere[] {
  if (!monde || !entraide.reperes.some((r) => r.type === 'danger')) return [];
  const { atlas } = monde, q = etat.quantum;
  const ici = trouverLieu(atlas, etat.lieu?.chemin ?? []);
  const cible = q?.destination ? trouverDestination(atlas, q.destination, ici?.systeme) : null;
  // En plein espace, le jeu ne nomme que l'étoile : partir d'elle donnerait une fausse route.
  if (cible && ici && ici.genre !== 'etoile') return dangersPres(trajet(atlas, ici, cible));
  const de = atlas.objets.get(guidage.plan?.de ?? ''), vers = atlas.objets.get(guidage.plan?.vers ?? '');
  return de && vers ? dangersPres(trajet(atlas, de, vers)) : [];
}

// ---- dernière mort
const RELEVE_MORT_MS = 15_000;
let passage: { le: number; chemin: string[] }[] = [];

async function chercherMort() {
  const [ev] = await api.derniersEvenements(1, 'mort');
  if (!ev || ev.ts_ms <= entraide.mortVue) return;
  entraide.mortVue = ev.ts_ms;
  // Une mort d'une ancienne partie, lue en important le journal, n'est pas la dernière.
  if (Date.now() - ev.ts_ms < 5 * 60_000) {
    await chargerMonde();
    const s = situation();
    const lieux = passage.map((x) => { const o = trouverLieu(monde!.atlas, x.chemin); return { le: x.le, ancre: o && ancreDuLieu(o) }; });
    const m = repereDeMort(ev.ts_ms, entraide.dernier, s?.sur ? s.ancre : null, lieux);
    if (m) {
      entraide.reperes = entraide.reperes.filter((r) => r.type !== 'mort' || r.recu);
      return void poser({ ...m, id: nouvelId(), type: 'mort', detail: null, nom: '', de: '', creeLe: ev.ts_ms, finLe: null, recu: false });
    }
  }
  enregistrerEntraide();
}

// ---- dans la fenêtre principale
/** À appeler une fois, dans la fenêtre principale. */
export function tenirEntraide() {
  if (entraide.suivre) api.suivrePosition(true).catch((e) => console.error('position', e));
  ecouter<Releve>('position-lue', async (r) => {
    if (!recevoirPosition(r)) return;
    await chargerMonde();
    const g = repereGuide(), t = g && retourVers(g);
    if (!t) annoncer('position', 'Position lue.');
    else if (t.arrive) annoncer('repere', 'Tu y es.');
    else annoncer('repere', phraseRetour(t));
  }).catch((e) => console.error('position', e));
  setInterval(() => { if (etat.contexte !== null) chercherMort().catch(() => {}); }, RELEVE_MORT_MS);
  $effect.root(() => {
    const chemin = $derived(etat.lieu?.chemin.join('\n') ?? '');
    $effect(() => { if (chemin) passage = [...passage.slice(-19), { le: Date.now(), chemin: chemin.split('\n') }]; });
    $effect(() => {
      if (!entraide.reperes.some((r) => !encoreValable(r, horloge.maintenant))) return;
      entraide.reperes = actifs();
      if (!entraide.reperes.some((r) => r.id === entraide.guide)) entraide.guide = null;
      enregistrerEntraide();
    });
    $effect(() => { if (entraide.reperes.some((r) => r.type === 'danger')) chargerMonde().catch(() => {}); });
    const dangers = $derived(dangersDeRoute().map((r) => r.id).join(' '));
    const dits = new Set<string>();
    $effect(() => {
      const neufs = dangers.split(' ').filter((id) => id && !dits.has(id));
      if (!neufs.length) return;
      for (const id of neufs) dits.add(id);
      annoncer('danger_route', 'Danger signalé sur ta route.');
    });
  });
}

export { SYSTEMES };
export { ligneRepere } from './reperes';
