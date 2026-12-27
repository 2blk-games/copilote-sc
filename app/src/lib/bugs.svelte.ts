// Les bugs du jeu reconnus par CIG : la liste (livrée avec l'app, relue en ligne si une plus récente existe),
// ceux qui concernent le joueur maintenant, et ce qu'il a choisi de ne plus voir. Rien du joueur n'est envoyé.
import brut from '../../../donnees/patchs/5.0.0/bugs-connus.json';
import { detourEtoile, traverseEtoile, trajetRestant } from '@copilote/carte';
import { bugsAPrevenir, bugsPour, lirePaquetBugs, type BugConnu, type PaquetBugs, type SituationBugs } from '@copilote/domaine';
import { etat } from './etat.svelte';
import { guidage } from './guidage.svelte';
import { atlasDesLieux, chargerLieux, lieuDuJoueur, lieuVise } from './lieux.svelte';
import { invoke } from './pont';
import { annoncer } from './voix.svelte';

const livree = brut as unknown as PaquetBugs;
const CLE = 'copilote.bugs.v1';
const CLE_LISTE = 'copilote.bugs.liste';
/** Le moment du dernier avertissement, lu par la fenêtre du HUD. */
const CLE_DERNIER = 'copilote.bugs.dernier';
const ADRESSE = `https://raw.githubusercontent.com/2blk-games/copilote-sc/main/donnees/patchs/${livree.version_jeu}/bugs-connus.json`;
const JOUR_MS = 24 * 3_600_000;
const DUREE_HUD_MS = 15_000;

interface ReglagesBugs {
  /** Montrer les bugs sur les écrans. */
  actif: boolean;
  /** Prévenir au bon moment : bulle, HUD et voix. */
  prevenir: boolean;
  /** Relire la liste en ligne une fois par jour. */
  enLigne: boolean;
  /** Bugs que le joueur ne veut plus voir. */
  masques: string[];
}
const DEFAUT: ReglagesBugs = { actif: true, prevenir: true, enLigne: true, masques: [] };
function lire<T>(cle: string, defaut: T): T {
  try {
    const lu = JSON.parse(localStorage.getItem(cle) ?? 'null');
    return lu && typeof lu === 'object' ? { ...defaut, ...lu } : defaut;
  } catch { return defaut; }
}
export const reglagesBugs: ReglagesBugs = $state(lire(CLE, { ...DEFAUT, masques: [] }));
export const enregistrerBugs = () => localStorage.setItem(CLE, JSON.stringify(reglagesBugs));

function plusRecente(): PaquetBugs {
  try {
    const p = lirePaquetBugs(JSON.parse(localStorage.getItem(CLE_LISTE) ?? 'null')?.paquet, livree.version_jeu);
    return p && Date.parse(p.lu_le) > Date.parse(livree.lu_le) ? p : livree;
  } catch { return livree; }
}
let liste = $state.raw<PaquetBugs>(plusRecente());
export const listeBugs = () => liste;
export const relecture = $state<{ etat: 'repos' | 'encours' | 'erreur'; le: number | null }>({ etat: 'repos', le: lire<{ le: number | null }>(CLE_LISTE, { le: null }).le });

/** Relit la liste publique du projet. Une réponse qui sort du cadre est ignorée : celle d'avant reste. */
export async function relireListe(forcer = false) {
  if (relecture.etat === 'encours' || (!forcer && (!reglagesBugs.enLigne || Date.now() - (relecture.le ?? 0) < JOUR_MS))) return;
  relecture.etat = 'encours';
  try {
    const r = await fetch(ADRESSE, { cache: 'no-store', credentials: 'omit' });
    if (!r.ok) throw new Error(`réponse ${r.status}`);
    const p = lirePaquetBugs(await r.json(), livree.version_jeu);
    if (!p) throw new Error('liste illisible');
    relecture.le = Date.now();
    localStorage.setItem(CLE_LISTE, JSON.stringify({ le: relecture.le, paquet: p }));
    liste = plusRecente();
    relecture.etat = 'repos';
  } catch (e) {
    console.warn('bugs connus : liste en ligne non lue', e);
    relecture.etat = 'erreur';
  }
}

window.addEventListener('storage', (e) => {
  if (e.key === CLE) Object.assign(reglagesBugs, lire(CLE, { ...DEFAUT, masques: [] }));
  if (e.key === CLE_LISTE) liste = plusRecente();
});

export function masquerBug(id: string) {
  if (!reglagesBugs.masques.includes(id)) reglagesBugs.masques.push(id);
  if (bulle.bug?.id === id) bulle.bug = null;
  enregistrerBugs();
}
export function remontrerBug(id: string) {
  reglagesBugs.masques = reglagesBugs.masques.filter((x) => x !== id);
  enregistrerBugs();
}

/** Les titres de missions dans la langue du jeu installé, pour reconnaître un contrat traduit. */
let textes = $state.raw<Record<string, string>>({});
let demandees = '';
function lireTextes() {
  const cles = liste.bugs.flatMap((b) => b.quand?.missions?.cles ?? []);
  if (!cles.length || cles.join() === demandees) return;
  demandees = cles.join();
  invoke<Record<string, string>>('noms_du_jeu', { cles }).then((t) => (textes = t ?? {}), () => {});
}

/** Le vol en cours de préparation ou tracé sur la Carte passe-t-il par l'étoile ? Avec l'étape qui l'évite. */
export function etoileSurLaRoute(): { par: string | null } | null {
  const atlas = atlasDesLieux(), q = etat.quantum;
  if (!atlas) return null;
  const ici = lieuDuJoueur(etat.lieu?.chemin ?? []);
  const dire = (a: Parameters<typeof detourEtoile>[1], b: typeof a) => (traverseEtoile(atlas, a, b) ? { par: detourEtoile(atlas, a, b)?.par.nom ?? null } : null);
  if (ici && q?.destination && q.etat !== 'voyage') {
    const vers = lieuVise(q.destination, ici.systeme);
    const r = vers && dire(ici, vers);
    if (r) return r;
  }
  const p = guidage.plan, de = p && atlas.objets.get(p.de), vers = p && atlas.objets.get(p.vers);
  if (!de || !vers || ici === vers || q?.etat === 'voyage') return null;
  for (const e of trajetRestant(atlas, de, vers, ici)?.etapes ?? []) {
    const r = e.type === 'vol' ? dire(e.a, e.b) : null;
    if (r) return r;
  }
  return null;
}

export const situationBugs = (): SituationBugs => ({ etat, etoile: !!etoileSurLaRoute(), textes });
export const bugsDeLEcran = (ecran: string) => (reglagesBugs.actif ? bugsPour(liste, ecran, situationBugs(), reglagesBugs.masques) : { actuels: [], autres: [] });
/** La parade, précisée quand l'app sait mieux : l'étape qui contourne l'étoile. */
export function paradeDe(b: BugConnu): string {
  const r = b.quand?.moment === 'etoile' ? etoileSurLaRoute() : null;
  return r?.par ? `Passe par ${r.par} : les deux vols restent loin de l'étoile.` : b.parade;
}

/** L'avertissement affiché en bas de l'écran. */
export const bulle = $state<{ bug: BugConnu | null }>({ bug: null });

/** À appeler une fois, dans la fenêtre principale : prévient quand un bug devient actuel, une fois par partie. */
export function suivreBugs() {
  void chargerLieux().catch(() => {});
  void relireListe();
  setInterval(() => void relireListe(), JOUR_MS / 4);
  const dits = new Set<string>();
  $effect.root(() => {
    $effect(() => { void liste; void etat.connexions.telemetrie; lireTextes(); });
    // Des identifiants : l'état change quatre fois par seconde, pas eux.
    const enPartie = $derived(etat.contexte !== null && !etat.menuOuvert);
    const actuels = $derived(reglagesBugs.actif && reglagesBugs.prevenir && enPartie ? bugsAPrevenir(liste, situationBugs(), reglagesBugs.masques).map((b) => b.id).join(' ') : '');
    $effect(() => {
      const ids = actuels.split(' ').filter(Boolean);
      // Une route corrigée puis refaite de travers mérite un nouveau mot ; un vaisseau ou un lieu, non.
      if (!ids.includes('route-etoile')) dits.delete('route-etoile');
      // Parti d'ici, descendu du vaisseau, mission rendue : l'avertissement n'a plus lieu d'être.
      if (enPartie && bulle.bug && !ids.includes(bulle.bug.id)) bulle.bug = null;
      const nouveaux = ids.filter((id) => !dits.has(id));
      if (!nouveaux.length) return;
      nouveaux.forEach((id) => dits.add(id));
      // Un seul à la fois : la route d'abord, elle peut détruire le vaisseau.
      const b = liste.bugs.find((x) => x.id === (nouveaux.includes('route-etoile') ? 'route-etoile' : nouveaux[0]));
      if (!b) return;
      bulle.bug = b;
      if (b.court) {
        localStorage.setItem(CLE_DERNIER, JSON.stringify({ texte: b.court.replace(/\.$/, ''), le: Date.now() }));
        annoncer('bug_connu', b.court);
      }
    });
  });
}

/** Pour le HUD : le dernier avertissement, tant qu'il est frais. */
let dernier = $state.raw<{ texte: string; le: number } | null>(null);
window.addEventListener('storage', (e) => {
  if (e.key !== CLE_DERNIER || !e.newValue) return;
  try { dernier = JSON.parse(e.newValue); } catch { /* illisible : rien à montrer */ }
});
export const ligneBug = (maintenant: number) => (dernier && maintenant - dernier.le < DUREE_HUD_MS ? { cle: 'Bug connu', texte: dernier.texte } : null);
