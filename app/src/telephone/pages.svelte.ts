// La page affichée par le téléphone. Elle suit la situation (règles dans @copilote/domaine,
// panneau-auto.ts) ; une page choisie à la main tient jusqu'à la situation suivante.
import { avancer, pagePour, raisonSituation, situation, SUIVI_VIDE, PAGES_PAR_DEFAUT, type ChoixPage, type Page, type SituationReglable } from '@copilote/domaine';
import type { NomIcone } from '@copilote/ui';
import { etat } from '../lib/etat.svelte';
import { liaison } from './liaison.svelte';
import { veille } from './veille.svelte';

const CLE = 'copilote.telephone.pages.v1';

/** Les pages, dans l'ordre du menu. `direct` : celles du premier onglet ; les autres ont le leur. */
export const PAGES: { id: Page; nom: string; icone: NomIcone; direct: boolean }[] = [
  { id: 'vol', nom: 'Vol', icone: 'vitesse', direct: true },
  { id: 'combat', nom: 'Combat', icone: 'armes', direct: true },
  { id: 'minage', nom: 'Minage', icone: 'minage', direct: true },
  { id: 'cargaison', nom: 'Cargaison', icone: 'commerce', direct: true },
  { id: 'pied', nom: 'À pied', icone: 'coeur', direct: true },
  { id: 'commandes', nom: 'Actions', icone: 'actions', direct: false },
  { id: 'mission', nom: 'Mission', icone: 'contrat', direct: false },
  { id: 'minuteurs', nom: 'Minuteurs', icone: 'horloge', direct: false },
];
export const pageDe = (id: Page) => PAGES.find((p) => p.id === id)!;

interface Reglage { auto: boolean; choix: Partial<Record<SituationReglable, ChoixPage>> }
function lire(): Reglage {
  try {
    const r = JSON.parse(localStorage.getItem(CLE) ?? '{}');
    const choix: Reglage['choix'] = {};
    for (const [s, p] of Object.entries(r.choix ?? {})) if (s in PAGES_PAR_DEFAUT && (p === 'rester' || PAGES.some((x) => x.id === p))) choix[s as SituationReglable] = p as ChoixPage;
    return { auto: r.auto !== false, choix };
  } catch {
    return { auto: true, choix: {} };
  }
}

export const pages = $state({
  ...lire(),
  page: 'vol' as Page,
  /** La page du premier onglet : la dernière page « directe » affichée. */
  direct: 'vol' as Page,
  /** Pourquoi la page vient de changer seule ; s'efface après quelques secondes. */
  raison: null as string | null,
  /** Le menu des pages est ouvert. */
  menu: false,
});

export function enregistrerPages() {
  try { localStorage.setItem(CLE, JSON.stringify({ auto: pages.auto, choix: pages.choix })); } catch { /* stockage refusé : le réglage tient jusqu'à la fermeture */ }
}

function montrer(p: Page) {
  pages.page = p;
  if (pageDe(p).direct) pages.direct = p;
}
let minuteurRaison: ReturnType<typeof setTimeout> | undefined;
export function ouvrirPage(p: Page) {
  montrer(p);
  pages.menu = false;
  pages.raison = null;
}

let suivi = SUIVI_VIDE;
function tour() {
  // PC muet : les valeurs sont vieilles, la page ne bouge plus.
  if (liaison.phase !== 'relie') return;
  const avant = suivi.situation;
  const maintenant = Date.now();
  suivi = avancer(suivi, situation(etat, maintenant), maintenant, veille.toucheLe);
  if (suivi.situation === avant || !suivi.situation || !pages.auto) return;
  const p = pagePour(suivi.situation, pages.choix);
  if (!p || p === pages.page) return;
  montrer(p);
  // Le menu ouvert reste ouvert (on y règle peut-être les pages), sauf en combat.
  if (suivi.situation === 'combat') pages.menu = false;
  // Au tout premier état, la page ne « change » pas : elle s'ouvre.
  if (avant === null) return;
  pages.raison = `${pageDe(p).nom} : ${raisonSituation(suivi.situation, etat)}`;
  clearTimeout(minuteurRaison);
  minuteurRaison = setTimeout(() => (pages.raison = null), 4_000);
}

/** Remet le suivi en marche : la page de la situation en cours s'ouvre tout de suite. */
export function suivreSituation(auto: boolean) {
  pages.auto = auto;
  enregistrerPages();
  if (auto) suivi = SUIVI_VIDE;
}

/** À appeler une fois. */
export function suivrePages() {
  // Quatre fois par seconde, comme l'état du jeu : les délais avancent même quand rien ne change.
  const id = setInterval(tour, 250);
  return () => clearInterval(id);
}
