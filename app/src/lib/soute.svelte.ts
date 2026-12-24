// La soute du vaisseau choisi au Trading, case par case : grilles lues dans le paquet du patch (fichiers du
// jeu), caisses lues dans le journal quand l'achat les donne, sinon supposées. Le jeu ne dit pas où chaque
// caisse est posée : le rangement affiché est celui d'un chargement ordonné, donc une estimation.
import { loadHold, shapesFrom, sizesOf, type BoxShape, type HoldGrid, type HoldLot, type HoldState } from '@copilote/trading';
import { trading } from './marche.svelte';

interface Paquet {
  version_jeu: string;
  lu_le: string;
  caisses: { scu: number; metres: number[] }[];
  grilles: Record<string, { cases: number[] }>;
  vaisseaux: { id: string; nom: string; soutes: [string, string][] }[];
}

let paquet = $state.raw<Paquet | null>(null);
let demande: Promise<void> | null = null;

/** Charge le paquet des soutes (une seule fois, à la première vue qui en a besoin). */
export function chargerSoutes() {
  demande ??= import('../../../donnees/patchs/5.0.0/soutes.json').then((m) => { paquet = m.default as unknown as Paquet; }).catch(() => { demande = null; });
}

const simple = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Nom d'une grille d'après son port (« hardpoint_cargo_left_hermes » → « gauche »). */
function nomGrille(port: string, i: number, n: number): string {
  const p = port.toLowerCase();
  const cote = /left/.test(p) ? 'gauche' : /right/.test(p) ? 'droite' : /rear|back/.test(p) ? 'arrière' : /nose|front/.test(p) ? 'avant' : /cent(er|re)|main|mid/.test(p) ? 'centrale' : '';
  return n === 1 ? 'Soute' : cote ? `Grille ${cote}` : `Grille ${i + 1}`;
}

const formes = $derived<BoxShape[]>(paquet ? shapesFrom(paquet.caisses) : []);

/** Les grilles du vaisseau choisi ; null si le paquet ne le connaît pas ou ne donne pas la même contenance. */
const grilles = $derived.by<HoldGrid[] | null>(() => {
  if (!paquet) return null;
  const s = trading.reglages, v = trading.flotte.find((x) => String(x.id) === String(s.ship));
  const noms = [s.shipName, v?.name, v?.q].filter(Boolean).map((x) => simple(String(x)));
  if (!noms.length) return null;
  const fiche = paquet.vaisseaux.find((x) => noms.includes(simple(x.nom))) ?? paquet.vaisseaux.find((x) => noms.some((n) => n.length > 3 && simple(x.nom).endsWith(n)));
  if (!fiche) return null;
  const g = fiche.soutes.map(([port, c], i) => ({ name: nomGrille(port, i, fiche.soutes.length), w: paquet!.grilles[c].cases[0], l: paquet!.grilles[c].cases[1], h: paquet!.grilles[c].cases[2] }));
  // Les noms répétés (deux grilles « gauche ») se numérotent.
  const vus = new Map<string, number>();
  for (const x of g) vus.set(x.name, (vus.get(x.name) ?? 0) + 1);
  const rang = new Map<string, number>();
  for (const x of g) if ((vus.get(x.name) ?? 0) > 1) { const k = (rang.get(x.name) ?? 0) + 1; rang.set(x.name, k); x.name = `${x.name} ${k}`; }
  const cases = g.reduce((a, x) => a + x.w * x.l * x.h, 0);
  return s.cap > 0 && Math.abs(cases - s.cap) > 0.5 ? null : g;
});

/** Les lots en soute, dans l'ordre des achats, avec leurs caisses si le journal les a données. */
const lots = $derived<(HoldLot & { name: string })[]>(trading.suivi.cargo.filter((l) => l.qty >= 1).map((l) => {
  const ligne = trading.donnees?.prices.find((p) => p.id_terminal === l.tid && p.id_commodity === l.cid);
  const max = trading.reglages.maxbox || 32;
  return { key: l.cid != null ? 'c' + l.cid : 'g' + l.guid, name: l.name, qty: l.qty, boxes: l.boxes, sizes: sizesOf(ligne?.container_sizes).filter((x) => x <= max) };
}));

const etatSoute = $derived<HoldState | null>(grilles && formes.length ? loadHold(grilles, lots, formes) : null);

export const soute = {
  /** Le paquet est chargé. */
  get pret() { return !!paquet; },
  get version() { return paquet?.version_jeu ?? ''; },
  get grilles() { return grilles; },
  get formes() { return formes; },
  get lots() { return lots; },
  /** Le rangement estimé ; null tant que le vaisseau n'a pas de grille connue. */
  get etat() { return etatSoute; },
};
