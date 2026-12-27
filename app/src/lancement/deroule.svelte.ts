// Où en est la séquence. Gardé hors de l'écran : on peut changer de page pendant qu'elle tourne.
import { aller } from '../lib/navigation.svelte';
import { lancement } from './etat.svelte';
import { etapes as etapesUtiles } from './etapes';
import { derouler, messageDe, preparerEtape, verifier, type Constat, type Correction, type Etape } from './sequence';

class Deroule {
  constats = $state.raw<Record<string, Constat>>({});
  /** Étapes en train de se vérifier ou de se régler. */
  encours = $state<string[]>([]);
  tourne = $state(false);
  bilan = $state.raw<{ arret: string | null } | null>(null);

  #poser(id: string, c: Constat | null) {
    if (c) this.constats = { ...this.constats, [id]: c };
    this.encours = c ? this.encours.filter((x) => x !== id) : [...this.encours, id];
  }

  /** Relit toutes les étapes sans rien changer. */
  async verifierTout() {
    if (this.tourne || this.encours.length) return;
    this.tourne = true;
    try {
      // L'une après l'autre : les étapes se servent de ce que les précédentes ont lu.
      for (const e of etapesUtiles().filter((x) => !lancement.saute(x.id))) { this.#poser(e.id, null); this.#poser(e.id, await verifier(e)); }
    } finally { this.tourne = false; }
  }

  async tout(auto = false) {
    if (this.tourne) return;
    this.tourne = true;
    this.bilan = null;
    lancement.recommencerEssai();
    try {
      const etapes = etapesUtiles().filter((e) => !lancement.saute(e.id) && (e.id !== 'jeu' || lancement.reglages.lanceur));
      const arret = await derouler(etapes, { auto, suivre: (id, c) => this.#poser(id, c) });
      this.bilan = { arret: arret?.nom ?? null };
    } finally { this.tourne = false; }
  }

  async une(e: Etape) {
    if (this.tourne) return;
    this.tourne = true;
    this.#poser(e.id, null);
    try { this.#poser(e.id, await preparerEtape(e)); } finally { this.tourne = false; }
  }

  /** Le joueur ne veut plus d'une étape, ou la reprend. */
  sauter(id: string, oui: boolean) {
    if (this.tourne) return;
    lancement.sauter(id, oui);
    if (oui) { const { [id]: _, ...reste } = this.constats; this.constats = reste; }
    else void this.geste(id, () => {});
  }

  /** Un geste du joueur dans une étape, puis sa relecture. */
  async geste(id: string, faire: Correction['faire']): Promise<boolean> {
    if (this.tourne) return false;
    this.tourne = true;
    this.#poser(id, null);
    try {
      await faire();
      this.#poser(id, await verifier(etapesUtiles().find((x) => x.id === id)!));
    } catch (e) {
      this.#poser(id, { statut: 'probleme', resume: messageDe(e) });
    } finally { this.tourne = false; }
    return true;
  }
}

export const deroule = new Deroule();

/** À l'ouverture de l'app, si le joueur l'a demandé, et jamais pendant une partie. */
export async function preparerAOuverture() {
  if (!lancement.reglages.auto) return;
  if ((await lancement.lireJeu()).lance) return;
  aller('lancement');
  await deroule.tout(true);
}
