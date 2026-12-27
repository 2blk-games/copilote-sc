// Place les étiquettes d'un modèle 3D au plus près de ce qu'elles désignent, sans qu'elles se
// couvrent ni que leur trait barre un autre texte.
export interface Boite { x: number; y: number; l: number; h: number }
/** Un trait de rappel, de ce qu'il désigne à son étiquette. */
export interface Trait { ax: number; ay: number; bout: number; by: number }
/** `occupees` : ce qui est déjà posé là, avec ses `traits`. `modele` : la place du modèle, évitée tant que c'est possible.
 *  `partout` : sans quoi les étiquettes restent en deux colonnes, contre les bords. */
export interface Decor { occupees?: Boite[]; traits?: Trait[]; modele?: Boite; partout?: boolean }
export interface Etiquette extends Boite { cle: string; gauche: boolean; ax: number; ay: number; bout: number }

const ESPACE = 8;
/** Ce que coûte, en pixels de trait, de couvrir le modèle ou de barrer une étiquette. */
const COUT_MODELE = 450;
const COUT_BARRE = 600;
const touche = (a: Boite, b: Boite, e = ESPACE) => a.x < b.x + b.l + e && b.x < a.x + a.l + e && a.y < b.y + b.h + e && b.y < a.y + a.h + e;

/** Vrai si le segment passe par la boîte (méthode des tranches). */
export function traverse(x1: number, y1: number, x2: number, y2: number, b: Boite): boolean {
  let debut = 0, fin = 1;
  for (const [p, d, min, max] of [[x1, x2 - x1, b.x, b.x + b.l], [y1, y2 - y1, b.y, b.y + b.h]]) {
    if (d === 0) { if (p < min || p > max) return false; continue; }
    const [a, c] = [(min - p) / d, (max - p) / d];
    debut = Math.max(debut, Math.min(a, c));
    fin = Math.min(fin, Math.max(a, c));
  }
  return debut <= fin;
}

export function placer(points: { cle: string; x: number; y: number }[], cadre: { l: number; h: number }, taille: { l: number; h: number }, { occupees = [], traits = [], modele, partout = false }: Decor = {}): Etiquette[] {
  const prises = [...occupees];
  const tires = [...traits];
  const poses: Etiquette[] = [];
  const droite = cadre.l - taille.l;
  const colonnes = [0, droite];
  if (partout) for (let x = 16; x < droite; x += 16) colonnes.push(x);
  const reperes = points.map((p) => ({ x: p.x - 4, y: p.y - 4, l: 8, h: 8 }));
  for (const { cle, x: ax, y: ay } of [...points].sort((a, b) => a.y - b.y)) {
    let mieux: Etiquette | null = null;
    let cout = Infinity;
    for (const x of colonnes) {
      for (let y = 0; y <= cadre.h - taille.h; y += 4) {
        const b = { x, y, ...taille };
        if (prises.some((p) => touche(b, p)) || reperes.some((p) => touche(b, p, 4))) continue;
        // Le trait part du montant de l'étiquette, tourné vers le milieu du cadre.
        const gauche = x + taille.l / 2 < cadre.l / 2;
        const bout = gauche ? x + taille.l : x;
        const by = y + taille.h / 2;
        // Un trait qui part du mauvais côté traverserait sa propre étiquette.
        if (traverse(ax, ay, gauche ? bout + 1 : bout - 1, by, b)) continue;
        const c = Math.hypot(bout - ax, by - ay) + (modele && touche(b, modele, 0) ? COUT_MODELE : 0)
          + COUT_BARRE * (prises.filter((p) => traverse(ax, ay, bout, by, p)).length + tires.filter((t) => traverse(t.ax, t.ay, t.bout, t.by, b)).length);
        if (c < cout) { cout = c; mieux = { cle, gauche, ...b, ax, ay, bout }; }
      }
    }
    if (mieux) { poses.push(mieux); prises.push(mieux); tires.push({ ...mieux, by: mieux.y + taille.h / 2 }); }
  }
  return poses;
}
