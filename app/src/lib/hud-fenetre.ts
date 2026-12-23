// Le réglage de la fenêtre HUD : où elle se pose, et l'envoi au moteur.
import { api } from './api';
import { reglages } from './reglages.svelte';

export const ANCRES_HUD: { id: string; nom: string }[] = [
  { id: 'haut-gauche', nom: 'En haut à gauche' }, { id: 'haut-centre', nom: 'En haut au centre' }, { id: 'haut-droite', nom: 'En haut à droite' },
  { id: 'milieu-gauche', nom: 'Au milieu à gauche' }, { id: 'milieu-droite', nom: 'Au milieu à droite' },
  { id: 'bas-gauche', nom: 'En bas à gauche' }, { id: 'bas-centre', nom: 'En bas au centre' }, { id: 'bas-droite', nom: 'En bas à droite' },
];

/** Taille de la fenêtre pour chaque forme, en pixels : cinq lignes au plus, ou une seule longue ligne. */
export const TAILLES_HUD: Record<string, [number, number]> = { complet: [400, 240], bande: [900, 46] };

/** Envoie les réglages du HUD au moteur : crée, déplace ou masque sa fenêtre. */
export function appliquerHud() {
  const [largeur, hauteur] = TAILLES_HUD[reglages.hud.forme] ?? TAILLES_HUD.complet;
  return api.reglerHud(reglages.hud.actif, reglages.hud.ancre, reglages.hud.marge, largeur, hauteur);
}

