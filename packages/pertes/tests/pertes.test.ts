import { describe, expect, it } from 'vitest';
import { exemple, lire, plages, releveA, suites, type Film, type Point } from '../src';

const film = (points: Point[], genre: Film['genre'] = 'vaisseau', marques: Film['marques'] = [{ t: 0, genre }]): Film => ({ genre, vaisseau: 'X', nom: 'X', lieu: [], marques, note: '', epingle: false, points });
/** Quatre relevés par seconde sur la minute. */
const minute = (f: (x: number) => Partial<Point>, fin = 0): Point[] => Array.from({ length: (60 + fin) * 4 + 1 }, (_, i) => ({ t: i * 250 - 60_000, ...f(i / 4 - 60) }));
const textes = (f: Film) => lire(f).faits.map((x) => x.texte);

describe('relevés', () => {
  it('rend le relevé en vigueur, rien avant ni dans un trou', () => {
    const p: Point[] = [{ t: -1000 }, { t: -750 }, { t: 5000 }];
    expect(releveA(p, -2000)).toBeNull();
    expect(releveA(p, -800)?.t).toBe(-1000);
    expect(releveA(p, 0)?.t).toBe(-750);
    expect(releveA(p, 2000)).toBeNull();
    expect(releveA([], 0)).toBeNull();
  });
  it('coupe les lignes aux trous et aux valeurs absentes', () => {
    const p: Point[] = [{ t: 0, coque: 1 }, { t: 250, coque: 0.9 }, { t: 500 }, { t: 750, coque: 0.8 }, { t: 9000, coque: 0.7 }];
    expect(suites(p, (x) => x.coque).map((l) => l.length)).toEqual([2, 1, 1]);
  });
  it('fond un voyant qui clignote en une seule alerte', () => {
    const p = [0, 250, 500, 1000, 5000].map((t) => ({ t, missile: t !== 250 }));
    expect(plages(p, (x) => x.missile)).toEqual([{ de: 0, a: 1000 }, { de: 5000, a: 5000 }]);
  });
});

describe('ce qui s\'est passé', () => {
  it('raconte le combat de l\'exemple', () => {
    const l = lire(exemple());
    const t = l.faits.map((f) => f.texte);
    expect(t[0]).toBe('Premier coup reçu');
    expect(t).toContain('Bouclier arrière tombé, jamais remonté');
    expect(t.some((x) => /^Alerte missile pendant 5 secondes, aucun leurre lâché$/.test(x))).toBe(true);
    expect(t.some((x) => x.startsWith('Tu avais ralenti'))).toBe(true);
    expect(t.at(-1)).toBe('Coque à zéro');
    expect(l.conclusion).toBe('Bouclier arrière tombé, puis la coque a perdu 100 % en 14 secondes, avec une alerte missile.');
    expect(t.join()).not.toContain('Bouclier avant tombé');
    expect(l.faits.map((f) => f.t)).toEqual([...l.faits.map((f) => f.t)].sort((a, b) => a - b));
  });
  it('reconnaît une collision, sans parler de tirs', () => {
    const f = film(minute((x) => ({ coque: x < 0 ? 1 : 0, faces: [1, 1], boost: false, vitesse: 180, sol: Math.max(12, Math.round(-x * 100)) })));
    expect(lire(f).conclusion).toContain('collision');
    expect(textes(f).join()).not.toContain('boost');
  });
  it('ne parle pas de collision en plein espace', () => {
    expect(lire(film(minute((x) => ({ coque: x < 0 ? 1 : 0, faces: [1, 1], vitesse: 180 })))).conclusion).not.toContain('collision');
  });
  it('des boucliers coupés par le joueur ne sont pas un coup reçu', () => {
    const f = film(minute((x) => ({ coque: x < -2 ? 1 : 1 - (x + 2) * 0.4, faces: [x < -30 ? 1 : 0], boucliersAllumes: x < -30, mode: 'nav' })));
    const l = lire(f);
    expect(l.faits[0].t).toBeGreaterThan(-3000);
    expect(textes(f)).toContain('Les boucliers étaient éteints');
    expect(textes(f)).toContain('Tu étais en mode navigation');
  });
  it('compte les leurres lâchés, et se tait quand le jeu n\'en dit rien', () => {
    const scene = (leurres: (x: number) => number | undefined) => film(minute((x) => ({ coque: 1, missile: x > -20 && x < -15, ...(leurres(x) === undefined ? {} : { leurres: leurres(x) }) })));
    expect(textes(scene((x) => (x < -17 ? 8 : 6)))).toContain('Alerte missile pendant 5 secondes, 2 leurres lâchés');
    expect(textes(scene(() => 0)).join()).toContain('plus de leurres à bord');
    expect(textes(scene(() => undefined)).join()).not.toContain('leurre');
  });
  it('à pied : l\'oxygène d\'abord, puis la santé', () => {
    const f = film(minute((x) => ({ contexte: 'eva', oxygene: Math.max(0, -x / 60 - 0.3), sante: x < -5 ? 1 : -x / 5 })), 'mort');
    expect(lire(f).conclusion).toBe('Tu n\'avais plus d\'oxygène.');
    const g = film(minute((x) => ({ contexte: 'pied', oxygene: 1, sante: x < 0 ? 1 : 0 })), 'mort');
    expect(lire(g).conclusion).toBe('Ta santé est tombée d\'un coup.');
  });
  it('vaisseau perdu puis mort : la chute de la coque reste la conclusion', () => {
    const f = film(minute((x) => (x <= 0 ? { coque: x < -4 ? 1 : -x / 4, faces: [x < -8 ? 1 : 0], sante: 1 } : { sante: x < 20 ? 1 : 0 }), 20), 'mort', [{ t: 0, genre: 'vaisseau' }, { t: 20_000, genre: 'mort' }]);
    expect(lire(f).conclusion).toMatch(/^Bouclier tombé, puis la coque a perdu 100 % en 4 secondes/);
    expect(textes(f).at(-1)).toBe('Mort');
  });
  it('sans rien de net, ne conclut pas', () => {
    expect(lire(film([], 'mort')).conclusion).toBeNull();
    expect(lire(film(minute(() => ({})), 'mort')).conclusion).toBeNull();
    expect(lire(film(minute(() => ({ coque: 1 })), 'gardee'))).toEqual({ conclusion: null, faits: [] });
  });
});
