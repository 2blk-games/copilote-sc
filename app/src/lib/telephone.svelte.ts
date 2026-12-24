// Ce que la fenêtre principale partage avec le téléphone (ADR 0020) : les minuteurs du carnet, les
// actions favorites et le verdict du calculateur de minage. Le téléphone peut aussi demander d'ajouter ou de retirer un minuteur ; c'est
// cette fenêtre qui tient le carnet, donc elle qui le fait.
import { creerMinuteur } from '@copilote/session';
import { api } from './api';
import { etat } from './etat.svelte';
import { bilanRoche } from './minage-bilan';
import { ecouter } from './pont';
import type { AlerteTenue, BilanTenue } from '@copilote/equipement';
import { alerteTenue, maTenue } from './tenue.svelte';
import { carnet, enregistrerCarnet, nouvelId } from './session.svelte';

export const CLE_FAVORIS = 'copilote.actions.favoris';
/** Émis par l'écran Actions quand une étoile change dans cette fenêtre. */
export const FAVORIS_CHANGES = 'copilote:favoris';

function lireFavoris(): string[] {
  try {
    const f = JSON.parse(localStorage.getItem(CLE_FAVORIS) ?? '[]');
    return Array.isArray(f) ? f.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Ce que le téléphone montre de la tenue. */
export interface TenueTelephone {
  plage: BilanTenue['plage'];
  /** Part des dégâts arrêtée (balles), de la zone la moins protégée à la mieux protégée. */
  arret: [number, number] | null;
  radiation: BilanTenue['radiation'];
  alerte: AlerteTenue | null;
}
function tenueTelephone(): TenueTelephone | null {
  const b = maTenue();
  if (!b) return null;
  const a = b.zones.filter((z) => !z.inconnue).map((z) => z.arret.physique ?? 0);
  return { plage: b.plage, arret: a.length ? [Math.min(...a), Math.max(...a)] : null, radiation: b.radiation, alerte: alerteTenue() };
}

export type DemandeMinuteur = { genre: 'ajouter'; nom: string; dureeS: number } | { genre: 'retirer'; id: string };

export function appliquerMinuteur(d: DemandeMinuteur, maintenant = Date.now()) {
  if (d.genre === 'ajouter') carnet.minuteurs = [...carnet.minuteurs, creerMinuteur(nouvelId(), 'autre', d.nom, '', d.dureeS, maintenant)];
  else carnet.minuteurs = carnet.minuteurs.filter((m) => m.id !== d.id);
  enregistrerCarnet();
}

/** À appeler une fois, dans la fenêtre principale. */
export function partagerAvecTelephone() {
  let favoris = $state(lireFavoris());
  const relire = () => (favoris = lireFavoris());
  window.addEventListener(FAVORIS_CHANGES, relire);
  window.addEventListener('storage', (e) => { if (e.key === CLE_FAVORIS) relire(); });
  $effect.root(() => {
    // Le nom seul : l'état du jeu change quatre fois par seconde, pas le vaisseau.
    const vaisseau = $derived(etat.vaisseau?.nom ?? null);
    const roche = $derived(bilanRoche(vaisseau));
    // Le téléphone n'a pas les fiches des armures : le PC lui envoie le résultat.
    const tenue = $derived(tenueTelephone());
    $effect(() => { api.telephoneCarnet({ minuteurs: $state.snapshot(carnet.minuteurs), favoris: $state.snapshot(favoris), roche, tenue }).catch(() => {}); });
  });
  ecouter<DemandeMinuteur>('telephone-minuteur', (d) => appliquerMinuteur(d));
}
