// Les raccourcis en jeu, côté effet : les remettre à Windows, et répondre à un appui. Fenêtre principale seulement.
import { api } from './api';
import { appliquerHud } from './hud-fenetre';
import { aller, nav } from './navigation.svelte';
import { ecouter } from './pont';
import { raccourcisPoses } from './raccourcis';
import { enregistrer, reglages } from './reglages.svelte';
import { noterSouci } from './souci.svelte';

/** Pourquoi un raccourci ne marche pas, par identifiant. */
export const refus = $state<{ raisons: Record<string, string> }>({ raisons: {} });

const RAISONS = { prise: 'Un autre programme se sert déjà de cette touche.', refusee: 'Windows refuse cette touche.' };

/** Ceux que Windows doit prendre ; aucun si le joueur les a coupés. */
export const raccourcisVoulus = () => (reglages.auto.raccourcis ? raccourcisPoses(reglages.raccourcis) : []);

export async function appliquerRaccourcis() {
  try {
    const liste = await api.reglerRaccourcis(raccourcisVoulus());
    refus.raisons = Object.fromEntries(liste.map((r) => [r.id, RAISONS[r.raison]]));
  } catch (e) {
    console.error('raccourcis', e);
    refus.raisons = Object.fromEntries(raccourcisVoulus().map((r) => [r.id, `Raccourci non posé : ${e}`]));
  }
}

/** Le temps de choisir une touche : sinon Windows la prendrait avant l'écran de réglage. */
export const suspendreRaccourcis = () => api.reglerRaccourcis([]).then(() => {}, (e) => console.error('raccourcis', e));

export async function basculerHud() {
  reglages.hud.actif = !reglages.hud.actif;
  // Le HUD se tait quand il n'a rien à dire : après un appui, il confirme qu'il est là.
  reglages.hud.confirmeLe = Date.now();
  enregistrer();
  try {
    await appliquerHud();
  } catch (e) {
    console.error('HUD', e);
    reglages.hud.actif = false;
    enregistrer();
  }
}

export interface Recherche { ouvrir: () => void; fermer: () => void; estOuverte: () => boolean }

/** À appeler une fois au lancement. `recherche` : la palette, absente pendant les questions du premier démarrage. */
export async function suivreRaccourcis(recherche: () => Recherche | undefined) {
  await ecouter<{ id: string; devant: boolean }>('raccourci', ({ id, devant }) => {
    const p = recherche();
    // Le même appui une seconde fois rend le jeu.
    const revenir = () => { p?.fermer(); void api.revenirAuJeu().catch((e) => console.error('retour au jeu', e)); };
    if (id === 'hud') void basculerHud();
    else if (id === 'souci') noterSouci();
    else if (id === 'copilote') { if (devant) revenir(); }
    else if (id === 'recherche') { if (devant && p?.estOuverte()) revenir(); else p?.ouvrir(); }
    else if (id === 'carte') {
      if (devant && nav.module === 'carte' && !p?.estOuverte()) revenir();
      else { p?.fermer(); aller('carte'); }
    }
  });
  await appliquerRaccourcis();
}
