// Rangement de la soute, vérifié sur le paquet du patch et sur la partie du 24 décembre 2026 (Hermes, 288 SCU).
import { describe, expect, it } from 'vitest';
import soutes from '../../../donnees/patchs/5.0.0/soutes.json';
import { advise, boxText, emptyHold, fill, largestFit, loadHold, place, replay, shapesFrom, terminalFromPlace, type HoldGrid, type MarketData, type UexTerminal } from '../src';

const formes = shapesFrom(soutes.caisses);
function grillesDe(nom: string): HoldGrid[] {
  const v = soutes.vaisseaux.find((x) => x.nom === nom)!;
  const g = soutes.grilles as Record<string, { cases: number[] }>;
  return v.soutes.map(([port, c]) => ({ name: String(port), w: g[String(c)].cases[0], l: g[String(c)].cases[1], h: g[String(c)].cases[2] }));
}
const hermes = grillesDe('RSI Hermes');

describe('paquet des soutes', () => {
  it('donne les sept tailles de caisse en cases entières', () => {
    expect(formes.map((f) => f.scu)).toEqual([32, 24, 16, 8, 4, 2, 1]);
    expect(formes.find((f) => f.scu === 16)).toEqual({ scu: 16, w: 2, l: 4, h: 2 });
  });
  it('donne au Hermes deux grilles de 4 × 18 × 2, soit 288 SCU', () => {
    expect(hermes.map((g) => [g.w, g.l, g.h])).toEqual([[4, 18, 2], [4, 18, 2]]);
  });
});

describe('rangement', () => {
  it('une grille du Hermes prend neuf caisses de 16, la dernière en travers', () => {
    const h = emptyHold([hermes[0]]), s16 = formes.find((f) => f.scu === 16)!;
    let n = 0, derniere = null;
    for (let b = place(h, s16, 'a'); b; b = place(h, s16, 'a')) { n++; derniere = b; }
    expect(n).toBe(9);
    expect([derniere!.w, derniere!.l]).toEqual([4, 2]);
  });
  it('retrouve la soute de la partie (10 × 16, 1 × 8) et dit comment finir avec 120 SCU', () => {
    const e = loadHold(hermes, [
      { key: 'medical', qty: 160, boxes: [[16, 10]] },
      { key: 'hephaestanite', qty: 8, boxes: [[8, 1]] },
    ], formes);
    expect(e.used).toBe(168);
    expect(e.lots.every((l) => l.known && l.left === 0)).toBe(true);
    // L'hydrogène se vend en caisses de 8, 16, 24 et 32 : il reste 120 SCU de place.
    // Ce que le joueur a pris : 7 × 16 et 1 × 8. Ça tient.
    const pris = advise(e.hold, 120, formes, [8, 16]);
    expect(boxText(pris.counts)).toEqual(['7 × 16', '1 × 8']);
    expect(pris.left).toBe(0);
    // Avec les grandes caisses, quatre suffisent.
    const c = advise(e.hold, 120, formes, [8, 16, 24, 32]);
    expect(boxText(c.counts)).toEqual(['3 × 32', '1 × 24']);
    expect(c.left).toBe(0);
    expect(e.used).toBe(168); // le conseil ne touche pas à la soute
  });
  it('ne pose rien en l\'air et dit ce qui ne rentre pas', () => {
    const h = emptyHold([{ name: 'g', w: 2, l: 2, h: 2 }]);
    const r = fill(h, 12, formes, 'a');
    expect(r.loaded).toBe(8);
    expect(r.left).toBe(4);
    expect(largestFit(h, formes)).toBe(0);
  });
  it('sans les caisses de l\'achat, suppose les plus grandes que le vendeur propose', () => {
    const e = loadHold(hermes, [{ key: 'a', qty: 100, sizes: [1, 2, 4, 8, 16] }], formes);
    expect(e.lots[0].known).toBe(false);
    expect(boxText(e.lots[0].counts)).toEqual(['6 × 16', '1 × 4']);
  });
});

describe('caisses lues dans le journal', () => {
  it('un achat garde ses caisses', () => {
    const tr = replay([{ id: 1, ts_ms: 1000, genre: 'achat_marchandise', donnees: { boutique: 'X', total: 1000, guid: 'g', quantite_scu: 120, caisses: [[16, 7], [8, 1]] } }], null, {});
    expect(tr.cargo[0].boxes).toEqual([[16, 7], [8, 1]]);
  });
});

describe('lieu d\'un achat', () => {
  const achat = { id: 2, ts_ms: 2000, genre: 'achat_marchandise', donnees: { boutique: 'SCShop_Admin_lt_base_g', total: 1000, guid: 'g', quantite_scu: 10 } };
  const vieux = { id: 1, ts_ms: 1000, genre: 'lieu_inventaire', donnees: { code: 'TheCollectorAsteroid_Stanton4' } };
  it('sans lieu de télémétrie, garde le dernier inventaire ouvert', () => {
    expect(replay([vieux, achat], null, {}).purchases[0].where).toBe('TheCollectorAsteroid_Stanton4');
  });
  it('le lieu donné par la télémétrie passe avant un vieil inventaire', () => {
    expect(replay([vieux, achat], null, {}, { labels: { 2: 'Porte de Terra' } }).purchases[0].where).toBe('Porte de Terra');
  });
  it('reconnaît une station de point de Lagrange à son code, quelle que soit la langue du jeu', () => {
    const t = { id: 7, nickname: 'HUR-L5', space_station_name: 'HUR-L5 High Course Station', is_available_live: 1 } as unknown as UexTerminal;
    const data = { terms: new Map([[7, t]]), comms: new Map(), prices: [] } as unknown as MarketData;
    expect(terminalFromPlace(data, ['Stanton', 'Stanton', 'Station HUR-L5 High Course'])?.id).toBe(7);
    expect(terminalFromPlace(data, ['Stanton', 'Stanton', 'Porte de Terra'])).toBeNull();
  });
  it('reconnaît une station de portail, qu\'UEX range par système', () => {
    const t = (id: number, sys: string) => ({ id, nickname: `Terra Gateway (${sys})`, space_station_name: `Terra Gateway (${sys})`, star_system_name: sys, is_available_live: 1 }) as unknown as UexTerminal;
    const data = { terms: new Map([[251, t(251, 'Stanton')], [900, t(900, 'Terra')]]), comms: new Map(), prices: [] } as unknown as MarketData;
    expect(terminalFromPlace(data, ['Stanton', 'Stanton', 'Porte de Terra', 'Terra Gateway'])?.id).toBe(251);
  });
});
