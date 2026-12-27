import { describe, expect, it } from 'vitest';
import brut from '../../../donnees/patchs/5.0.0/hangars-executifs.json';
import { cycleDe, etatHangars, etatsVisibles, ouvertures, recaler, type PaquetHangars } from '../src/hangars';
import { creerMinuteur, phraseFin } from '../src/minuteurs';

const p = brut as PaquetHangars;
const c = cycleDe(p);
const O = Date.parse(p.ancre.ouverture);
const MIN = 60_000;
const vues = (t: number) => etatHangars(c, O, t);
const compte = (t: number) => { const l = vues(t).lampes; return [l.filter((x) => x === 'verte').length, l.filter((x) => x === 'rouge').length, l.filter((x) => x === 'eteinte').length]; };

describe('cycle des hangars exécutifs', () => {
  it('fait 185 minutes, dont une heure d’ouverture', () => {
    expect(Math.round(c.total / MIN)).toBe(185);
    expect(Math.round(c.ouvert / MIN)).toBe(60);
  });
  it('allume les lampes comme en jeu', () => {
    expect(compte(O)).toEqual([5, 0, 0]);
    expect(compte(O + 13 * MIN)).toEqual([4, 0, 1]);
    expect(compte(O + 59 * MIN)).toEqual([1, 0, 4]);
    expect(compte(O + 61 * MIN)).toEqual([0, 0, 5]);
    expect(compte(O + 66 * MIN)).toEqual([0, 5, 0]);
    expect(compte(O + 90 * MIN)).toEqual([1, 4, 0]);
    expect(compte(O + 184 * MIN)).toEqual([4, 1, 0]);
  });
  it('donne la même chose avant et après l’ancre, à un cycle près', () => {
    for (const k of [-3, 1, 40]) expect(etatHangars(c, O, O + 30 * MIN + k * c.total).phase).toBe('ouvert');
  });
  it('annonce la prochaine ouverture et le prochain changement de lampe', () => {
    const e = vues(O + 90 * MIN);
    expect(e.phase).toBe('ferme');
    expect(e.ouverture).toBe(O + c.total);
    expect(e.prochaineLampe).toBeGreaterThan(O + 90 * MIN);
    expect(etatHangars(c, O, e.prochaineLampe + 1).lampes.filter((x) => x === 'verte')).toHaveLength(2);
  });
  it('liste les ouvertures à venir', () => {
    const l = ouvertures(c, O, O + 10 * MIN, 3);
    expect(l.map((x) => x.debut)).toEqual([O, O + c.total, O + 2 * c.total]);
  });
});

describe('recalage aux lampes', () => {
  // Le vrai cycle est décalé de l'ancre publiée : le joueur regarde les lampes à un instant quelconque.
  const vuesA = (vrai: number, t: number) => {
    const l = etatHangars(c, vrai, t).lampes;
    return { vertes: l.filter((x) => x === 'verte').length, autres: l.includes('rouge') ? 'rouges' as const : 'eteintes' as const };
  };
  const dephasage = (a: number, b: number) => { const d = (((a - b) % c.total) + c.total) % c.total; return Math.min(d, c.total - d); };

  it('est exact quand une lampe vient de changer', () => {
    for (const decale of [-80, -17, 3, 45, 88]) {
      const vrai = O + decale * MIN;
      const t = etatHangars(c, vrai, O + 200 * MIN).prochaineLampe;
      const r = recaler(c, O, t, vuesA(vrai, t + 1), true);
      expect(dephasage(r.ouverture, vrai), String(decale)).toBeLessThan(10);
      expect(r.marge).toBe(0);
    }
  });
  it('tient sa marge quand on ne sait pas depuis quand la lampe a changé', () => {
    for (let decale = -90; decale <= 90; decale += 7) for (let min = 0; min < 185; min += 11) {
      const vrai = O + decale * MIN, t = O + min * MIN;
      const v = vuesA(vrai, t);
      const r = recaler(c, O, t, v, false);
      expect(dephasage(r.ouverture, vrai), `${decale} ${min}`).toBeLessThanOrEqual(r.marge + 10);
      expect(vuesA(r.ouverture, t)).toEqual(v);
    }
  });
  it('ne bouge rien si les lampes confirment', () => {
    const t = O + 30 * MIN;
    expect(recaler(c, O, t, vuesA(O, t), false).decalage).toBe(0);
  });
  it('couvre tous les états visibles', () => {
    expect(etatsVisibles(5)).toHaveLength(11);
  });
});

it('dit la phrase posée par l’app à la fin du minuteur', () => {
  expect(phraseFin({ ...creerMinuteur('a', 'rendezvous', 'Hangars', '', 60, 0), phrase: 'Les hangars exécutifs ouvrent' })).toBe('Les hangars exécutifs ouvrent');
});
