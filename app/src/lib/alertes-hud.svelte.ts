// Les alertes que le HUD écrit sur le jeu : les mêmes conditions que les annonces de la voix, qu'elle parle ou non.
import type { EtatDirect } from '@copilote/domaine';
import { ANNONCES, fiche } from '@copilote/voix';
import { reglages } from './reglages.svelte';
import { alerteTenue } from './tenue.svelte';

export interface AlerteHud { id: string; phrase: string; condition: (e: EtatDirect) => boolean }

const texte = (id: string) => fiche(id)!.exemple.complet.replace(/\.$/, '');
const deLaVoix = (id: string, phrase = texte(id)): AlerteHud => {
  const quand = ANNONCES.find((a) => a.id === id)!.quand!;
  return { id, phrase, condition: (e) => quand(e, 0) !== null };
};

/** Ce que l'app calcule elle-même à partir de la tenue portée, au format du veilleur. */
export const annoncesTenue = () => {
  const a = alerteTenue();
  // À pied, sur une mesure du jeu ; en route, une seule fois par destination, sur une estimation ou un relevé.
  return [{ id: 'tenue', vrai: a?.origine === 'mesure' }, { id: 'tenue_avant', vrai: !!a && a.origine !== 'mesure' }];
};

export const ALERTES_HUD: AlerteHud[] = [
  ...['missile', 'boucliers', 'coque', 'oxygene', 'sante'].map((id) => deLaVoix(id)),
  // Le temps qu'il reste change à chaque seconde : il s'écrit dans la ligne « Oxygène » du HUD.
  deLaVoix('oxygene_baisse', 'Ton oxygène baisse'),
  { id: 'tenue', phrase: texte('tenue'), condition: () => annoncesTenue()[0].vrai },
  { id: 'tenue_avant', phrase: texte('tenue_avant'), condition: () => annoncesTenue()[1].vrai },
  deLaVoix('hydrogene'),
  ...['train_oublie', 'trop_vite'].map((id) => deLaVoix(id)).map((a) => ({ ...a, condition: (e: EtatDirect) => reglages.hud.approche !== false && a.condition(e) })),
];
