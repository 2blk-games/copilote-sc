// La version qui tourne et l'état de la mise à jour, partagés par le menu, la bulle et Paramètres (ADR 0021).
import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { Update } from '@tauri-apps/plugin-updater';
import { enregistrer, reglages } from './reglages.svelte';
import { lireConstruction, type EtatMaj } from './version';

declare const __CONSTRUCTION__: unknown;

export const version = $state({
  /** Le numéro que Windows connaît pour l'app installée. */
  numero: '',
  construction: lireConstruction(typeof __CONSTRUCTION__ === 'undefined' ? null : __CONSTRUCTION__),
  etat: { genre: 'inconnu' } as EtatMaj,
  /** La bulle « version disponible » a été remise à plus tard. */
  bulleFermee: false,
});
/** La mise à jour trouvée, gardée hors de l'état réactif : c'est une ressource du greffon. */
let trouvee: Update | null = null;
export const majTrouvee = () => (version.etat.genre === 'disponible' ? trouvee : null);

export async function chargerVersion() {
  // Qui installe une version de test reçoit les suivantes, même après être passé par une version publique.
  if (reglages.versionsTest === null && version.construction.canal === 'essai') {
    reglages.versionsTest = true;
    enregistrer();
  }
  if (!version.numero) version.numero = await getVersion().catch(() => '');
}

type Trouvee = ConstructorParameters<typeof Update>[0];

async function demander(commande: string, retour: boolean, params: Record<string, unknown> = {}) {
  if (version.etat.genre === 'verification') return;
  version.etat = { genre: 'verification' };
  try {
    const brut = await invoke<Trouvee | null>(commande, params);
    trouvee = brut ? new Update(brut) : null;
    version.etat = trouvee ? { genre: 'disponible', version: trouvee.version, retour } : { genre: 'a_jour', vuLe: Date.now() };
    if (trouvee) version.bulleFermee = false;
  } catch (e) {
    console.warn('mise à jour non vérifiée', e);
    trouvee = null;
    version.etat = { genre: 'injoignable' };
  }
}

/** Demande à GitHub s'il existe une version plus récente, de test comprise si le joueur les reçoit. Rien n'est téléchargé ici. */
export const verifierMaj = () => demander('version_chercher', false, { essais: reglages.versionsTest === true });

/** Recevoir ou non les versions de test, puis chercher de nouveau avec ce choix. */
export function choisirEssais(oui: boolean) {
  reglages.versionsTest = oui;
  enregistrer();
  return verifierMaj();
}

/** Propose la version publique, même plus ancienne que l'essai installé, et n'annonce plus les essais. */
export function revenirPublique() {
  reglages.versionsTest = false;
  enregistrer();
  return demander('version_publique', true);
}
