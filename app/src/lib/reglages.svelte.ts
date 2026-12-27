// Préférences d'affichage propres à ce PC (panneaux masqués, onglet automatique, HUD),
// gardées dans le stockage local de la vue web. Les réglages du moteur sont dans config.json.

import { REGLAGES_DEPART, type ReglagesDepart } from '@copilote/domaine';
import { DEFAUT_BOUTONS, type ReglageBoutons } from './boutons';
import { completer } from './completer';
import type { Outils } from './outils';

const CLE = 'copilote.reglages.v1';

export interface Reglages {
  ongletAuto: boolean;
  /** Panneaux masqués, par écran. */
  masques: Record<string, string[]>;
  /** Anciens réglages des alertes vocales (avant la 0.11.13), repris une fois par voix-reglages.svelte.ts. */
  voix?: boolean;
  voixCoupees?: string[];
  volume?: number;
  /** HUD posé sur le jeu : affiché ou non, coin de l'écran, écart au bord (px), forme. */
  hud: { actif: boolean; ancre: string; marge: number; forme: 'complet' | 'bande'; /** Dernier appui sur le raccourci : le HUD confirme un instant qu'il est là. */ confirmeLe?: number; /** Hauteur, train et posé, près du sol ; coupé seulement par `false`. */ approche?: boolean; /** Ce qui manque avant de décoller ; coupé seulement par `false`. */ depart?: boolean };
  /** Raccourcis en jeu changés par le joueur (voir raccourcis.ts) : touche par raccourci, vide = coupé. Absent = touche d'origine. */
  raccourcis: Record<string, string>;
  /** Boutons de sticks qui ouvrent les pages du Copilote (voir boutons.ts). */
  boutons: ReglageBoutons;
  /** Ce que le joueur utilise (joysticks, webcam, voix) : le reste de l'app s'y adapte. */
  outils: Outils;
  /** Recevoir les versions de test (ADR 0037). null = jamais choisi : oui dans une version de test, non sinon. */
  versionsTest: boolean | null;
  /** Ce que l'app vérifie avant un départ, et si elle décoche la liste du joueur une fois en l'air. */
  depart: ReglagesDepart & { decocher: boolean };
  /** Écrans retirés du menu. */
  horsMenu: string[];
  /** Ce que l'app fait d'elle-même, chacun débrayable. */
  auto: { /** Chercher une nouvelle version à l'ouverture. */ maj: boolean; /** Se contrôler après une mise à jour du jeu. */ controle: boolean; /** Prendre les raccourcis clavier à Windows. */ raccourcis: boolean; /** Chercher les nouvelles versions de Joystick Gremlin et de HidHide. */ outils: boolean };
  /** Couleur d'accent : `glacier` (d'origine), `vaisseau` (suit la marque du vaisseau), ou le code d'une marque, gardé tout le temps. */
  couleur: string;
}

const DEFAUT: Reglages = { ongletAuto: true, masques: {}, hud: { actif: false, ancre: 'haut-droite', marge: 32, forme: 'complet' }, raccourcis: {}, boutons: DEFAUT_BOUTONS, outils: { sticks: null, webcam: null, voix: null }, horsMenu: [], auto: { maj: true, controle: true, raccourcis: true, outils: true }, couleur: 'glacier', versionsTest: null, depart: { ...REGLAGES_DEPART, decocher: true } };

function lire(): Reglages {
  try {
    return completer(DEFAUT, JSON.parse(localStorage.getItem(CLE) ?? '{}'));
  } catch {
    return structuredClone(DEFAUT);
  }
}

export const reglages: Reglages = $state(lire());

export function enregistrer() {
  localStorage.setItem(CLE, JSON.stringify(reglages));
}

// Une autre fenêtre de l'app a changé un réglage : on le reprend.
window.addEventListener('storage', (e) => {
  if (e.key === CLE) Object.assign(reglages, lire());
});

export function estMasque(ecran: string, panneau: string) {
  return reglages.masques[ecran]?.includes(panneau) ?? false;
}

export function basculerMasque(ecran: string, panneau: string) {
  const liste = reglages.masques[ecran] ?? [];
  reglages.masques[ecran] = liste.includes(panneau) ? liste.filter((p) => p !== panneau) : [...liste, panneau];
  enregistrer();
}
