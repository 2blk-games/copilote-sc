// Ce que le joueur utilise pour jouer (ADR 0018). Ce qui n'est pas coché disparaît de l'app :
// écrans, étapes du lancement, réglages. Rien n'est lu ni écrit ici : tout se teste.
export type Outil = 'sticks' | 'webcam' | 'voix';

/** `null` : la question n'a pas encore été posée. */
export type Outils = Record<Outil, boolean | null>;

export const OUTILS: { id: Outil; nom: string; montre: string; sans: string }[] = [
  {
    id: 'sticks', nom: 'Un joystick, un HOTAS ou deux sticks',
    montre: 'L\'écran Commandes, Joystick Gremlin et ses profils, HidHide et l\'essai des sticks avant de jouer.',
    sans: 'Clavier, souris ou manette : rien de tout cela n\'est affiché.',
  },
  {
    id: 'webcam', nom: 'Une webcam pour la FOIP ou le suivi de la tête',
    montre: 'Les réglages FOIP du jeu, l\'essai de la webcam et sa vérification avant de jouer.',
    sans: 'Aucun réglage de webcam n\'est affiché.',
  },
  {
    id: 'voix', nom: 'La voix du Copilote',
    montre: 'Il annonce les dangers à voix haute. Tu pourras le rendre plus bavard, choisir chaque annonce, et lui parler.',
    sans: 'Elle peut annoncer les dangers et répondre quand tu lui parles. Sans elle, rien ne se dit et le micro reste fermé.',
  },
];

/** La voix, venue après, ne repose pas la question à ceux qui ont déjà répondu. */
export const choixFait = (o: Outils) => o.sticks !== null && o.webcam !== null;
/** Tant que rien n'est choisi, rien n'est caché. */
export const utilise = (o: Outils, outil?: Outil) => !outil || o[outil] !== false;

/** Les écrans et les vues qui n'ont de sens qu'avec un outil. */
const OUTIL_DE: Record<string, Outil> = { commandes: 'sticks', visage: 'webcam', voix: 'voix' };
export const outilDe = (ecran: string): Outil | undefined => OUTIL_DE[ecran];

export interface Trouves {
  thrustmaster: number;
  manettes: number;
  vjoy: boolean;
  gremlin: boolean;
  /** `null` : Windows n'a pas répondu. */
  webcam: boolean | null;
  /** Une webcam est déjà choisie dans les réglages du jeu. */
  foip: boolean;
}

/** Les cases cochées d'avance. Une manette de jeu seule, ou la webcam d'un portable, ne prouve rien. */
export const proposer = (t: Trouves): Record<Exclude<Outil, 'voix'>, boolean> => ({
  sticks: t.thrustmaster > 0 || t.vjoy || t.gremlin,
  webcam: t.foip && t.webcam !== false,
});

/** Ce que l'app a vu sur le PC, en une phrase, pour aider à répondre. */
export function indices(t: Trouves): Record<Exclude<Outil, 'voix'>, string> {
  const s = (n: number) => (n > 1 ? 's' : '');
  return {
    sticks: t.thrustmaster ? `${t.thrustmaster} stick${s(t.thrustmaster)} Thrustmaster branché${s(t.thrustmaster)}`
      : t.gremlin ? 'Joystick Gremlin est installé'
      : t.vjoy ? 'vJoy est installé'
      : t.manettes ? `${t.manettes} manette${s(t.manettes)} ou stick${s(t.manettes)} branché${s(t.manettes)}`
      : 'Rien de branché pour l\'instant',
    webcam: t.webcam === null ? '' : !t.webcam ? 'Pas de webcam branchée' : t.foip ? 'Webcam branchée et choisie dans le jeu' : 'Webcam branchée, pas encore choisie dans le jeu',
  };
}
