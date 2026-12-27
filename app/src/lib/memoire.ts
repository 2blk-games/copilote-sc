// Les choix du joueur, gardés en double (ADR 0036). La vue web range tout dans son stockage local, qu'elle
// n'écrit sur le disque qu'au bout de quelques secondes : fermer l'app ou la mettre à jour juste après un
// réglage pouvait le perdre. Chaque choix part donc aussi, tout de suite, dans `preferences.json`.
import { noter as noterFait } from './boite-noire';
import { invoke } from './pont';

/** Ce qui se retrouve tout seul : prix et listes d'UEX, bugs relus en ligne, mot du HUD, moments d'un souci. Inutile de le garder deux fois. */
const PASSAGERS = new Set(['copilote.data', 'copilote.hist', 'copilote.guid', 'copilote.ships', 'copilote.ships.at', 'copilote.voix.hud', 'copilote.outils.versions.v1', 'copilote.soucis.v1', 'copilote.bugs.liste', 'copilote.bugs.dernier', 'copilote.parti.v1']);
export const aGarder = (cle: string) => cle.startsWith('copilote.') && !PASSAGERS.has(cle);

/** Posé en partant vers une version qui ne connaît pas `preferences.json` : au retour, ses réglages à elle sont les bons. */
const PARTI = 'copilote.parti.v1';
export const partirSansFichier = () => localStorage.setItem(PARTI, '1');
export const resterAvecFichier = () => localStorage.removeItem(PARTI);

export interface Reprise { rendre: [string, string][]; noter: [string, string][] }
/** Au démarrage : le fichier a raison sur le stockage local ; ce qu'il ne connaît pas encore y entre.
 *  Au retour d'une version qui n'écrivait pas le fichier, c'est l'inverse : le stockage local est plus récent. */
export function reprendre(fichier: Record<string, string>, local: Record<string, string>): Reprise {
  const retour = PARTI in local;
  return {
    rendre: Object.entries(fichier).filter(([c, v]) => aGarder(c) && (retour ? !(c in local) : local[c] !== v)),
    noter: Object.entries(local).filter(([c, v]) => aGarder(c) && (retour ? fichier[c] !== v : !(c in fichier))),
  };
}

/** Les réglages dont le changement aide à comprendre un souci ; les carnets de la partie n'en sont pas. */
const SUIVIS: Record<string, string> = { 'copilote.reglages.v1': 'fonctions et affichage', 'copilote.voix.v1': 'voix', 'copilote.lancement.v1': 'lancement' };

let enRoute: Promise<unknown> = Promise.resolve();
function noter(cle: string, valeur: string | null) {
  const ecrit = invoke('garder_preference', { cle, valeur }).catch((e) => console.error('choix non gardé', cle, e));
  enRoute = Promise.all([enRoute, ecrit]);
}
/** Attend que chaque choix soit sur le disque : à faire avant de relancer l'app. */
export const memoireEcrite = () => enRoute;
const DELAI_MS = 3000;

/** À appeler avant de charger l'app : ses modules lisent leurs réglages dès leur chargement.
 *  `rendre` : dans la fenêtre principale seulement, les autres s'ouvrent après elle. */
export async function brancherMemoire(rendre: boolean) {
  const { setItem, removeItem } = Storage.prototype;
  if (rendre) {
    try {
      const fichier = await Promise.race([
        invoke<Record<string, string>>('lire_preferences'),
        new Promise<never>((_, non) => setTimeout(() => non(new Error('pas de réponse')), DELAI_MS)),
      ]);
      const r = reprendre(fichier, { ...localStorage });
      for (const [c, v] of r.rendre) setItem.call(localStorage, c, v);
      for (const [c, v] of r.noter) noter(c, v);
      // Une fois le fichier à jour, il redevient la référence.
      if (PARTI in localStorage) void memoireEcrite().then(resterAvecFichier);
    } catch (e) {
      console.error('préférences', e);
    }
  }
  // Pris à la source plutôt que dans chaque écran : un réglage ajouté demain est gardé sans y penser.
  Storage.prototype.setItem = function (cle: string, valeur: string) {
    const change = this === localStorage && aGarder(cle) && this.getItem(cle) !== valeur;
    // Le fichier d'abord : un stockage local plein ne doit pas faire perdre le choix.
    if (change) { noter(cle, String(valeur)); if (SUIVIS[cle]) noterFait('reglage', SUIVIS[cle]); }
    setItem.call(this, cle, valeur);
  };
  Storage.prototype.removeItem = function (cle: string) {
    if (this === localStorage && aGarder(cle)) noter(cle, null);
    removeItem.call(this, cle);
  };
}
