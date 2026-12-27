// Pose l'accent choisi sur la fenêtre et le tient à jour quand le joueur change de vaisseau (ADR 0039).
import { teinte } from '../carte/teinte';
import { accentVoulu, enRvb, GLACIER, MARQUES, variables } from './couleurs';
import { etat } from './etat.svelte';
import { reglages } from './reglages.svelte';

/** Le code de la marque affichée ; null : bleu glacier. Partagé avec le téléphone. */
export const accent = $state({ code: null as string | null });

/** Descendre un instant, ou une trame perdue, ne doit pas faire clignoter l'app. */
const RETOUR_MS = 4000;

export function poserAccent(code: string | null) {
  const style = document.documentElement.style;
  const marque = code ? MARQUES[code] : undefined;
  for (const [nom, valeur] of Object.entries(variables(marque?.teinte ?? GLACIER))) {
    if (marque) style.setProperty(nom, valeur);
    else style.removeProperty(nom);
  }
  teinte.accent = enRvb(marque?.teinte ?? GLACIER);
}

/** À appeler une fois par fenêtre de l'app. Le téléphone reçoit le code du PC et appelle `poserAccent`. */
export function tenirCouleur() {
  return $effect.root(() => {
    const voulu = $derived(accentVoulu(reglages.couleur, etat.vaisseau?.classe));
    $effect(() => {
      const code = voulu;
      if (code || reglages.couleur !== 'vaisseau') { accent.code = code; return; }
      const retour = setTimeout(() => (accent.code = null), RETOUR_MS);
      return () => clearTimeout(retour);
    });
    $effect(() => poserAccent(accent.code));
  });
}
