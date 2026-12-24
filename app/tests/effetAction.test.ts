import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/etat.svelte', () => ({ etat: {} }));
const declencherAction = vi.fn(async () => 'ok');
vi.mock('../src/lib/api', () => ({ api: { declencherAction } }));
const { commande, DELAI_EFFET_MS, deverrouiller, envoyer, SANS_EFFET } = await import('../src/lib/commande.svelte');

describe("effet d'une action", () => {
  beforeEach(() => { vi.useFakeTimers(); commande.retours = {}; deverrouiller(); });
  afterEach(() => vi.useRealTimers());

  it('prévient quand le jeu répond ok sans que rien ne bouge', async () => {
    await envoyer('a', undefined, 'couple', () => 'Couplé');
    expect(commande.retours.a.texte).toBe('Envoyée');
    await vi.advanceTimersByTimeAsync(DELAI_EFFET_MS - 500);
    expect(commande.retours.a).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(commande.retours.a).toMatchObject({ texte: SANS_EFFET, ok: false });
    await vi.advanceTimersByTimeAsync(6_000);
    expect(commande.retours.a).toBeUndefined();
  });
  it('ne dit rien quand l\'état a changé, même revenu depuis à sa valeur de départ', async () => {
    let mot = 'Fermées';
    await envoyer('b', undefined, 'portes', () => mot);
    await vi.advanceTimersByTimeAsync(3_000);
    mot = 'Ouvertes';
    await vi.advanceTimersByTimeAsync(500);
    mot = 'Fermées';
    await vi.advanceTimersByTimeAsync(3_000);
    expect(commande.retours.b).toBeUndefined();
  });
  it('sans état à surveiller, n\'invente aucun avis', async () => {
    await envoyer('c');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(commande.retours.c).toBeUndefined();
  });
});
