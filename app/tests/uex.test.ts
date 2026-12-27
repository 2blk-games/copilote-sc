// La mise en forme des réponses d'UEX : lignes inventées à la forme de l'API 2.0 (aucun vrai prix ici).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { demanderPrix, lieuTerminal, versReleves } from '../src/lib/uex';

const terminaux = [
  { id: 1, star_system_name: 'Stanton', planet_name: 'ArcCorp', city_name: 'Area 18' },
  { id: 2, star_system_name: 'Stanton', planet_name: 'Hurston', space_station_name: 'Everus Harbor', city_name: null },
];

describe('relevés UEX', () => {
  it('écrit le lieu d’un terminal sans répétition ni vide', () => {
    expect(lieuTerminal(terminaux[0])).toBe('Stanton · ArcCorp · Area 18');
    expect(lieuTerminal(terminaux[1])).toBe('Stanton · Hurston · Everus Harbor');
    expect(lieuTerminal({})).toBe('');
  });
  it('garde les objets en vente, avec l’identifiant du jeu quand UEX le donne', () => {
    const r = versReleves({
      objets: [
        { id_terminal: 1, item_uuid: 'abc', item_name: 'Canon', terminal_name: 'Centermass', price_buy: 4200, price_sell: 0, date_modified: 1797638400 },
        { id_terminal: 2, item_uuid: '', item_name: 'Canon', terminal_name: 'Dumper', price_buy: 0, price_sell: 100 },
        { id_terminal: 9, item_uuid: null, item_name: 'Casque', terminal_name: 'Ailleurs', price_buy: '300' },
      ],
      achats: [], locations: [], terminaux, vehicules: [],
    });
    expect(r).toEqual([
      { uuid: 'abc', nom: 'Canon', terminal: 'Centermass', lieu: 'Stanton · ArcCorp · Area 18', prix_achat: 4200, lu_le: '2026-12-19T00:00:00.000Z', source: 'UEX' },
      { uuid: null, nom: 'Casque', terminal: 'Ailleurs', lieu: undefined, prix_achat: 300, lu_le: undefined, source: 'UEX' },
    ]);
  });
  it('sépare l’achat et la location d’un vaisseau', () => {
    const r = versReleves({
      objets: [], terminaux,
      achats: [{ id_vehicle: 5, id_terminal: 1, vehicle_name: 'Cutlass Black', terminal_name: 'Astro Armada', price_buy: 1000 }],
      locations: [{ id_vehicle: 5, id_terminal: 2, vehicle_name: 'Cutlass Black', terminal_name: 'Loueur', price_rent: 50 }],
      vehicules: [{ id: 5, uuid: 'v-5' }],
    });
    expect(r.map((x) => [x.uuid, x.prix_achat, x.prix_location, x.vehicule])).toEqual([['v-5', 1000, undefined, true], ['v-5', undefined, 50, true]]);
  });
});

describe('demande à UEX', () => {
  afterEach(() => void vi.unstubAllGlobals());
  it('n’attend pas sans fin et le dit clairement', async () => {
    const fetch = vi.fn((_url: string, _options: RequestInit) => Promise.reject(new DOMException('signal timed out', 'TimeoutError')));
    vi.stubGlobal('fetch', fetch);
    await expect(demanderPrix()).rejects.toThrow(/pas répondu en 20 secondes/);
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
  it('laisse passer les autres erreurs', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 503 })));
    await expect(demanderPrix()).rejects.toThrow('UEX a répondu 503');
  });
});
