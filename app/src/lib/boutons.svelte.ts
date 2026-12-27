// Les boutons des sticks, côté effet : dire à l'app lesquels lire, et répondre à un appui. Fenêtre principale seulement.
import { emitTo } from '@tauri-apps/api/event';
import { ecran } from '../commandes/etat.svelte';
import { api } from './api';
import { boutonsPoses, effetDe, type Appui, type Sticks } from './boutons';
import { paquetCommandes } from './commandes';
import { etat } from './etat.svelte';
import { aller, nav } from './navigation.svelte';
import { utilise } from './outils';
import { ecouter } from './pont';
import { basculerHud, type Recherche } from './raccourcis.svelte';
import { reglages } from './reglages.svelte';
import { suivreTouches } from './touchesJeu.svelte';

/** Le raccourci dont on attend le nouveau bouton, et ce qui n'a pas marché. */
export const lecture = $state<{ attente: string | null; erreur: string | null }>({ attente: null, erreur: null });

/** Les sticks du joueur, une fois ses fichiers lus. */
export const sticks = (): Sticks | null => (ecran.brut ? { montage: ecran.montage, liaisons: ecran.actuel?.liaisons ?? [], actions: paquetCommandes.actions } : null);
export const solr2 = () => ecran.montage.gremlin || (ecran.brut?.materiel.sticksThrustmaster ?? 0) > 0;

/** Sans réponse au bout de ce temps, le réglage s'arrête : les autres boutons se taisent pendant qu'il attend. */
const ATTENTE_MS = 15_000;
let minuteur: ReturnType<typeof setTimeout> | undefined;
let choisi: ((bouton: string) => void) | null = null;

/** Attend un bouton du joueur pour ce raccourci. */
export function attendreBouton(id: string, recu: (bouton: string) => void) {
  clearTimeout(minuteur);
  choisi = recu;
  lecture.attente = id;
  minuteur = setTimeout(cesser, ATTENTE_MS);
}
export function cesser() {
  clearTimeout(minuteur);
  choisi = null;
  lecture.attente = null;
}

/** À appeler une fois au lancement. `recherche` : la palette, à fermer quand une page s'ouvre. */
export async function suivreBoutons(recherche: () => Recherche | undefined) {
  await ecouter<Appui>('bouton', (appui) => {
    const e = effetDe(appui, nav.module, etat, Date.now());
    if (e.type === 'rien') return;
    if (e.type === 'hud') return void basculerHud();
    if (e.type === 'second') return void emitTo('f-ecran', 'ecran-demande', e.ecran).catch((x) => console.error('2e écran', x));
    recherche()?.fermer();
    if (e.type === 'retour') return void api.revenirAuJeu().catch((x) => console.error('retour au jeu', x));
    if (e.page) aller(e.page);
    void api.poserSurLeJeu().catch((x) => console.error('pose sur le jeu', x));
  });

  // Sans HidHide, un appui arrive deux fois : du stick et de vJoy. Le jeu lit vJoy, on garde celui-là.
  let candidat: string | null = null;
  await ecouter<string>('bouton-choisi', (bouton) => {
    if (candidat) { if (bouton.startsWith('js')) candidat = bouton; return; }
    candidat = bouton;
    setTimeout(() => { const b = candidat!; candidat = null; choisi?.(b); }, 150);
  });

  $effect.root(() => {
    const joue = $derived(utilise(reglages.outils, 'sticks'));
    // Les fichiers du joueur disent quels boutons d'origine sont émis et libres chez lui.
    $effect(() => { if (joue && reglages.boutons.actif) suivreTouches(); });
    const voulu = $derived(JSON.stringify({ boutons: joue ? boutonsPoses(reglages.boutons, sticks()) : [], capture: lecture.attente !== null }));
    // L'un après l'autre : le dernier réglage doit gagner.
    let precedent = Promise.resolve();
    $effect(() => {
      const { boutons, capture } = JSON.parse(voulu);
      precedent = precedent.then(() => api.reglerBoutons(boutons, capture)).then(() => { lecture.erreur = null; }, (x) => { console.error('boutons', x); lecture.erreur = String(x); });
    });
  });
}
