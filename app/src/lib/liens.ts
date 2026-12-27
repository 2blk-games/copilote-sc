// L'état des liens avec le jeu, en mots : le rapport de souci et la boîte noire disent la même chose.
import type { EtatDirect } from '@copilote/domaine';

export const ETATS_LIENS: { telemetrie: Record<EtatDirect['connexions']['telemetrie'], string> } = {
  telemetrie: { inactive: 'coupée', connexion: 'en attente du jeu', connectee: 'connectée', refusee: 'mot de passe refusé', deconnectee: 'jeu fermé' },
};
