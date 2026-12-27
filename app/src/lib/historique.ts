// Le fil des écrans visités, pour revenir en arrière comme dans un navigateur (boutons de côté de la
// souris, Alt + flèche). Sans rien de Svelte : la navigation lui dit où l'on est, il rend où retourner.

export interface Lieu { module: string; vue?: string }

const pareil = (a: Lieu, b: Lieu) => a.module === b.module && a.vue === b.vue;

export class Historique {
  private passe: Lieu[] = [];
  private avenir: Lieu[] = [];
  /** Le lieu vers lequel un retour est en cours : son arrivée ne compte pas comme une nouvelle visite. */
  private attendu: Lieu | null = null;

  constructor(private ici: Lieu, private readonly longueur = 50) {}

  /** L'écran affiché a changé : une visite s'ajoute au fil, sauf si c'est l'arrivée d'un retour. */
  noter(lieu: Lieu) {
    if (pareil(lieu, this.ici)) return;
    if (this.attendu && pareil(lieu, this.attendu)) {
      this.attendu = null;
    } else {
      this.attendu = null;
      this.passe.push(this.ici);
      if (this.passe.length > this.longueur) this.passe.shift();
      this.avenir = [];
    }
    this.ici = lieu;
  }

  /** Où aller pour reculer (-1) ou avancer (1) d'une visite ; null au bout du fil. */
  aller(sens: -1 | 1): Lieu | null {
    const [de, vers] = sens < 0 ? [this.passe, this.avenir] : [this.avenir, this.passe];
    const cible = de.pop();
    if (!cible) return null;
    vers.push(this.ici);
    this.ici = cible;
    this.attendu = cible;
    return cible;
  }
}
