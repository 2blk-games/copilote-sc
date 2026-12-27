// Un film inventé, pour découvrir l'écran avant d'avoir perdu quoi que ce soit. Il est montré comme
// tel, et ne va jamais dans le journal.
import type { Film, Point } from './film';

const entre = (t: number, a: number, b: number, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, (t - a) / (b - a)));
const arrondi = (x: number) => Math.round(x * 100) / 100;

/** Un combat perdu : bouclier arrière percé, vaisseau ralenti, missile sans leurre. */
export function exemple(): Film {
  const points: Point[] = [];
  for (let t = -60_000; t <= 5_000; t += 250) {
    const x = t / 1000;
    const perdu = t >= 0;
    const remonte = (a: number, b: number, bas: number) => (x < a ? 1 : arrondi(entre(x, b, b + 14, bas, 0.85)));
    const arriere = x < -41 ? 1 : x < -34 ? entre(x, -41, -34, 1, 0.55) : x < -27 ? entre(x, -34, -27, 0.55, 0.7) : entre(x, -27, -19, 0.7, 0);
    points.push({
      t,
      contexte: perdu ? 'eva' : 'pilote',
      ...(perdu && t > 0 ? {} : {
        coque: perdu ? 0 : arrondi(x < -14 ? 1 : x < -5 ? entre(x, -14, -5, 1, 0.52) : entre(x, -5, 0, 0.5, 0.06)),
        faces: [remonte(-37, -33, 0.62), arrondi(arriere), remonte(-31, -26, 0.4), 0.92].map((f) => (perdu ? 0 : f)),
        boucliersAllumes: true,
        mode: 'scm',
        vitesse: Math.round((x < -22 ? 205 + 28 * Math.sin(x / 2.3) : entre(x, -22, -12, 200, 62)) + 6 * Math.sin(x * 1.7)),
        g: arrondi(1.4 + 2.1 * Math.abs(Math.sin(x / 3))),
        boost: x > -33 && x < -29.5,
        missile: x > -9 && x < -4,
        impact: (x > -41 && x < -33) || x > -24,
        leurres: x < -30 ? 16 : 14,
      }),
      sante: arrondi(perdu ? 0.7 : 1),
      oxygene: 1,
      pouls: Math.round(entre(x, -41, -5, 74, 132)),
    });
  }
  return { genre: 'vaisseau', vaisseau: 'DRAK_Cutlass_Black', nom: 'Drake Cutlass Black', lieu: ['Stanton', 'Crusader', 'Yela'], marques: [{ t: 0, genre: 'vaisseau' }], note: '', epingle: false, points };
}
