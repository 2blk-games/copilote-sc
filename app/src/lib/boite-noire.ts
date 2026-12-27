// La boîte noire (ADR 0042) : les dernières minutes de l'app elle-même, gardées en mémoire pour un rapport
// de souci. Elle retient les écrans ouverts, les erreurs et l'état des liens, jamais un relevé du jeu :
// un objet passé à la console n'est pas recopié, seulement les textes.
export type Sorte = 'ecran' | 'lien' | 'reglage' | 'souci' | 'avis' | 'erreur';
export interface Fait { t: number; sorte: Sorte; texte: string; /** Répété à la suite. */ fois?: number }

export const DUREE_MS = 15 * 60_000;
const FAITS_MAX = 250, TEXTE_MAX = 400;

export class BoiteNoire {
  #faits: Fait[] = [];

  noter(sorte: Sorte, texte: string, t = Date.now()) {
    const court = texte.replace(/\s+/g, ' ').trim().slice(0, TEXTE_MAX);
    if (!court) return;
    const dernier = this.#faits.at(-1);
    // La même erreur en boucle ne chasse pas ce qui l'a précédée.
    if (dernier?.sorte === sorte && dernier.texte === court) { dernier.fois = (dernier.fois ?? 1) + 1; dernier.t = t; return; }
    this.#faits.push({ t, sorte, texte: court });
    if (this.#faits.length > FAITS_MAX) this.#faits.shift();
  }

  /** Une copie des faits des quinze minutes qui précèdent `maintenant`. */
  extraire(maintenant = Date.now()): Fait[] {
    return this.#faits.filter((f) => f.t > maintenant - DUREE_MS).map((f) => ({ ...f }));
  }
}

/** Ce qu'on peut écrire d'une valeur passée à la console. Un objet peut porter un relevé du jeu : il reste dehors. */
export function dire(x: unknown): string {
  if (typeof x === 'string') return x;
  if (x instanceof Error) {
    const lieu = x.stack?.split('\n').map((l) => l.trim()).find((l) => /^at |@/.test(l) && !l.includes(x.message));
    return `${x.name} : ${x.message}${lieu ? ` (${lieu.replace(/https?:\/\/[^/]+\//, '')})` : ''}`;
  }
  if (typeof x === 'number' || typeof x === 'boolean' || x === null) return String(x);
  return x === undefined ? '' : '[objet]';
}

export const boite = new BoiteNoire();
/** Les autres fenêtres de l'app (HUD, 2e écran) versent leurs erreurs dans la boîte de la principale. */
const CANAL = 'copilote.boite-noire';
let envoyer: ((sorte: Sorte, texte: string) => void) | null = null;
export const noter = (sorte: Sorte, texte: string) => (envoyer ? envoyer(sorte, texte) : boite.noter(sorte, texte));

/** À appeler une fois, avant de charger l'app. `fenetre` : vide pour la principale, sinon son nom. */
export function brancherBoite(fenetre: string) {
  const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CANAL);
  if (fenetre) envoyer = (sorte, texte) => canal?.postMessage({ sorte, texte: `${fenetre} : ${texte}` });
  else if (canal) canal.onmessage = (e) => boite.noter(e.data.sorte, String(e.data.texte));
  for (const [methode, sorte] of [['error', 'erreur'], ['warn', 'avis']] as const) {
    const origine = console[methode].bind(console);
    console[methode] = (...args: unknown[]) => { noter(sorte, args.map(dire).join(' ')); origine(...args); };
  }
  window.addEventListener('error', (e) => noter('erreur', dire(e.error ?? e.message)));
  window.addEventListener('unhandledrejection', (e) => noter('erreur', `promesse : ${dire(e.reason)}`));
}
