// Les vivres sur le paquet du patch.
import { describe, expect, it } from 'vitest';
import { dureeEffets, effetsConnus, estGenant, filtrerVivres, nomEffet, type PaquetVivres } from '../src/vivres';
import paquetJson from '../../../donnees/patchs/5.0.0/vivres.json';

const paquet = paquetJson as unknown as PaquetVivres;
const vivre = (id: string) => paquet.vivres.find((v) => v.id === id)!;

describe('vivres du patch 5.0.0', () => {
  it('retrouve les chiffres que le jeu écrit dans ses descriptions', () => {
    // « NDR: 20, Effects: Hypertrophic » pour la barre Cal-O-Meal ; « NDR: 25, HEI: 10 » pour le pitambu.
    const barre = vivre('food_bar_com_01_a');
    expect(barre.faim).toBe(20);
    expect(barre.effets.map((e) => e.type)).toEqual(['Hypertrophic']);
    const pitambu = vivre('harvestable_pitambu');
    expect([pitambu.faim, pitambu.soif]).toEqual([25, 10]);
    expect(new Set(paquet.vivres.map((v) => v.nom)).size).toBe(paquet.vivres.length);
  });

  it('nomme tous les effets du paquet', () => {
    for (const e of effetsConnus(paquet)) expect(nomEffet(e), e).not.toBe(e);
  });

  it('trie par faim rendue et écarte les effets gênants', () => {
    const l = filtrerVivres(paquet, { genre: 'nourriture', sansGene: true });
    expect(l.length).toBeGreaterThan(10);
    expect(l[0].faim).toBeGreaterThanOrEqual(l[1].faim);
    expect(l.every((v) => !estGenant(v))).toBe(true);
    expect(estGenant(vivre('drink_bottle_beer_01_smoltz_a'))).toBe(true);
  });

  it('filtre par effet, par texte sans accent, et trie par durée', () => {
    const l = filtrerVivres(paquet, { effet: 'CognitiveBoost', tri: 'duree' });
    expect(l.length).toBeGreaterThan(3);
    expect(dureeEffets(l[0])).toBeGreaterThanOrEqual(dureeEffets(l[l.length - 1]));
    expect(filtrerVivres(paquet, { texte: 'ragout' }).some((v) => v.id === 'food_tin_mre_01_a')).toBe(true);
    expect(filtrerVivres(paquet, { genre: 'boisson', tri: 'soif' })[0].soif).toBe(Math.max(...paquet.vivres.map((v) => v.soif)));
  });
});
