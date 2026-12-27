import { describe, expect, it } from 'vitest';
import { placer, traverse } from '../src/lib/etiquettes';

const cadre = { l: 600, h: 400 }, taille = { l: 140, h: 44 };

describe('étiquettes autour d’un modèle', () => {
  it('chacune de son côté, à la hauteur de son point', () => {
    const [a, b] = placer([{ cle: 'a', x: 200, y: 100 }, { cle: 'b', x: 400, y: 300 }], cadre, taille);
    expect(a).toMatchObject({ gauche: true, x: 0, y: 76, bout: 140 });
    expect(b).toMatchObject({ gauche: false, x: 460, y: 276, bout: 460 });
  });
  it('ne se couvrent pas, ni ce qui est déjà posé, et restent dans le cadre', () => {
    const occupee = { x: 0, y: 350, l: 112, h: 44 };
    const e = placer(['a', 'b', 'c'].map((cle) => ({ cle, x: 100, y: 395 })), cadre, taille, { occupees: [occupee] });
    const tout = [occupee, ...e];
    expect(e).toHaveLength(3);
    for (const p of e) expect(p.y >= 0 && p.y + p.h <= cadre.h).toBe(true);
    tout.forEach((p, i) => tout.slice(i + 1).forEach((q) => expect(p.x + p.l <= q.x || q.x + q.l <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y).toBe(true)));
  });
  it('passe de l’autre côté quand le sien est plein, renonce quand rien ne tient', () => {
    const plein = { x: 0, y: 0, l: 140, h: 400 };
    expect(placer([{ cle: 'a', x: 10, y: 10 }], cadre, taille, { occupees: [plein] })[0].gauche).toBe(false);
    expect(placer([{ cle: 'a', x: 10, y: 10 }], { l: 600, h: 20 }, taille)).toEqual([]);
  });
  it('évite le modèle, et de barrer une étiquette posée', () => {
    const modele = { x: 80, y: 60, l: 440, h: 200 };
    const [e] = placer([{ cle: 'a', x: 120, y: 160 }], cadre, taille, { modele, partout: true });
    expect(e.y >= 260 || e.y + e.h <= 60).toBe(true);
    const prise = { x: 150, y: 60, l: 100, h: 60 };
    const [f] = placer([{ cle: 'a', x: 280, y: 90 }], cadre, taille, { occupees: [prise] });
    expect(traverse(f.ax, f.ay, f.bout, f.y + f.h / 2, prise)).toBe(false);
  });
});
