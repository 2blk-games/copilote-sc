// La version qui tourne et l'état de la mise à jour, partagés par le menu, la bulle et Paramètres (ADR 0021).
import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { memoireEcrite, partirSansFichier, resterAvecFichier } from './memoire';
import { enregistrer, reglages } from './reglages.svelte';
import { lireConstruction, sansInterrupteur, type EtatMaj } from './version';

declare const __CONSTRUCTION__: unknown;

export const version = $state({
  /** Le numéro que Windows connaît pour l'app installée. */
  numero: '',
  construction: lireConstruction(typeof __CONSTRUCTION__ === 'undefined' ? null : __CONSTRUCTION__),
  etat: { genre: 'inconnu' } as EtatMaj,
  /** La bulle « version disponible » a été remise à plus tard. */
  bulleFermee: false,
  /** L'installation en cours : la version visée et la part reçue (0 à 1). */
  installation: null as { version: string; part: number; echec: boolean } | null,
  /** Version publique trop ancienne pour revenir en test d'un geste : le joueur confirme avant d'y aller. */
  aConfirmer: null as string | null,
});
/** Un changement de canal ou une installation est en route : on n'en lance pas un autre. */
export const occupee = () => version.etat.genre === 'verification' || (!!version.installation && !version.installation.echec);
/** La mise à jour trouvée, gardée hors de l'état réactif : c'est une ressource du greffon. */
let trouvee: Update | null = null;
export const majTrouvee = () => (version.etat.genre === 'disponible' ? trouvee : null);

export async function chargerVersion() {
  // Une version de test qui tourne reçoit les suivantes, même installée à la main après être repassé en public.
  if (reglages.versionsTest !== true && version.construction.canal === 'essai') {
    reglages.versionsTest = true;
    enregistrer();
  }
  if (!version.numero) version.numero = await getVersion().catch(() => '');
}

type Trouvee = ConstructorParameters<typeof Update>[0];

/** Rend la version trouvée. `proposer` : montre la bulle ; sinon l'appelant l'installe lui-même. */
async function demander(commande: string, proposer: boolean, params: Record<string, unknown> = {}) {
  if (occupee()) return;
  version.etat = { genre: 'verification' };
  version.aConfirmer = null;
  version.installation = null;
  try {
    const brut = await invoke<Trouvee | null>(commande, params);
    trouvee = brut ? new Update(brut) : null;
    version.bulleFermee = !proposer;
    version.etat = trouvee ? { genre: 'disponible', version: trouvee.version } : { genre: 'a_jour', vuLe: Date.now() };
  } catch (e) {
    console.warn('mise à jour non vérifiée', e);
    trouvee = null;
    version.etat = { genre: 'injoignable' };
  }
}

/** Demande à GitHub s'il existe une version plus récente, de test comprise si le joueur les reçoit. Rien n'est téléchargé ici. */
const chercher = (proposer: boolean) => demander('version_chercher', proposer, { essais: reglages.versionsTest === true });
export const verifierMaj = () => chercher(true);

/** Télécharge et installe la version trouvée ; Windows ferme l'app, puis l'installeur la rouvre. */
export async function installer(): Promise<boolean> {
  if (!trouvee || occupee()) return false;
  let recu = 0, total = 0;
  version.installation = { version: trouvee.version, part: 0, echec: false };
  version.bulleFermee = false;
  try {
    await memoireEcrite();
    await trouvee.downloadAndInstall((ev) => {
      if (ev.event === 'Started') total = ev.data.contentLength ?? 0;
      else if (ev.event === 'Progress') recu += ev.data.chunkLength;
      if (version.installation) version.installation.part = total ? Math.min(1, recu / total) : 0;
    });
    await relaunch();
    return true;
  } catch (e) {
    console.error(e);
    if (version.installation) version.installation.echec = true;
    return false;
  }
}

function suivre(test: boolean) {
  reglages.versionsTest = test;
  enregistrer();
}

/** L'interrupteur Publique / Test : un geste, puis tout se télécharge et s'installe. Un échec remet le choix d'avant. */
export async function changerCanal(test: boolean) {
  if (occupee()) return;
  const avant = reglages.versionsTest === true;
  suivre(test);
  if (test) await chercher(false);
  else await demander('version_publique', false);
  const e = version.etat;
  if (e.genre === 'injoignable') return suivre(avant);
  if (e.genre !== 'disponible') return;
  if (!test && sansInterrupteur(e.version)) {
    // Rien n'est décidé : ni bulle, ni changement de canal tant que le joueur n'a pas confirmé.
    suivre(avant);
    version.etat = { genre: 'inconnu' };
    version.aConfirmer = e.version;
    return;
  }
  if (!(await installer())) suivre(avant);
}

/** Le joueur va quand même sur une version publique sans interrupteur. */
export async function confirmerPublique() {
  if (!version.aConfirmer) return;
  version.aConfirmer = null;
  suivre(false);
  partirSansFichier();
  if (await installer()) return;
  resterAvecFichier();
  suivre(true);
}
