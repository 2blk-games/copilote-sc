// La version qui tourne et l'état de la mise à jour, partagés par le menu, la bulle et Paramètres (ADR 0021).
import { getVersion } from '@tauri-apps/api/app';
import { check, type Update } from '@tauri-apps/plugin-updater';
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
  if (!version.numero) version.numero = await getVersion().catch(() => '');
}

/** Demande à GitHub s'il existe une version publiée plus récente. Rien n'est téléchargé ici. */
export async function verifierMaj() {
  if (version.etat.genre === 'verification') return;
  version.etat = { genre: 'verification' };
  try {
    trouvee = await check();
    version.etat = trouvee ? { genre: 'disponible', version: trouvee.version } : { genre: 'a_jour', vuLe: Date.now() };
    if (trouvee) version.bulleFermee = false;
  } catch (e) {
    console.warn('mise à jour non vérifiée', e);
    trouvee = null;
    version.etat = { genre: 'injoignable' };
  }
}
