import { describe, expect, it } from 'vitest';
import { filtrerChoix } from './recherche';

const choix = ['Autre vaisseau (soute réglée à la main)', 'Aegis Hammerhead · 40 SCU', 'Anvil Carrack · 456 SCU', 'Drake Clipper · 12 SCU', 'RSI Hermes · 288 SCU', 'RSI Zeus Mk II CL · 128 SCU']
  .map((nom, i) => ({ id: String(i), nom }));
const noms = (texte: string) => filtrerChoix(choix, texte).map((c) => c.nom);

describe('filtrerChoix', () => {
  it('trouve un vaisseau avec ou sans accent, sans tenir compte des majuscules', () => {
    for (const t of ['Hermès', 'hermes', 'HERM', ' herm ']) expect(noms(t)).toEqual(['RSI Hermes · 288 SCU']);
  });
  it('accepte plusieurs mots dans le désordre', () => expect(noms('mk zeus')).toEqual(['RSI Zeus Mk II CL · 128 SCU']));
  it('met devant les noms dont un mot commence par le texte', () => {
    // « ra » est au début d'un mot de Raft, au milieu de Carrack, pourtant plus haut dans la liste.
    const l = [{ id: 'a', nom: 'Anvil Carrack' }, { id: 'b', nom: 'ARGO RAFT' }];
    expect(filtrerChoix(l, 'ra').map((c) => c.id)).toEqual(['b', 'a']);
    expect(noms('rack')).toEqual(['Anvil Carrack · 456 SCU']);
  });
  it('rend toute la liste sans texte, et rien quand aucun nom ne va', () => {
    expect(noms('  ')).toHaveLength(choix.length);
    expect(noms('xyz')).toEqual([]);
  });
});
