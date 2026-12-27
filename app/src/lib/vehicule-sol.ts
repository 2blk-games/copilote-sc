// Les mots pour un véhicule au sol que le jeu ne transmet pas : son nom vient du siège occupé, le reste manque.
import type { EtatDirect } from '@copilote/domaine';

export const NON_TRANSMIS = 'Le jeu ne transmet ni la vitesse, ni le carburant, ni la coque de ce véhicule.';

/** Le véhicule au sol dont le jeu n'envoie rien ; null à pied, ou quand le vaisseau (ou le véhicule) est transmis. */
export function vehiculeMuet(e: Pick<EtatDirect, 'vaisseau' | 'vehiculeSol'>): { nom: string; role: string | null; minage: boolean } | null {
  const v = e.vehiculeSol;
  return !v || e.vaisseau ? null : { nom: v.nom ?? 'Véhicule non reconnu', role: v.role, minage: v.minage };
}

/** « Au volant » plutôt que « Pilote » dans un véhicule à roues. */
export const auVolant = (e: Pick<EtatDirect, 'contexte' | 'vehiculeSol'>) => e.contexte === 'pilote' && !!e.vehiculeSol;
