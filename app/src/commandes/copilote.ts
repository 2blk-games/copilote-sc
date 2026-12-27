// Ce que le Copilote fait des boutons d'une commande (ADR 0031), pour l'écran Commandes.
import type { Emission } from '@copilote/commandes';
import { BOUTONS, boutonsPoses, type Bouton } from '../lib/boutons';
import { sticks } from '../lib/boutons.svelte';
import { reglages } from '../lib/reglages.svelte';

export function duCopilote(emissions: Emission[]): Bouton[] {
  const poses = boutonsPoses(reglages.boutons, sticks()).filter((p) => emissions.some((e) => e.entree === p.bouton));
  // « Parler » n'est montré que là où il se règle : il ne fait rien tant que la voix est coupée.
  return BOUTONS.filter((b) => !b.ailleurs && poses.some((p) => p.id === b.id));
}
