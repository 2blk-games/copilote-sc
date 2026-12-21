import { describe, expect, it } from 'vitest';
import { chercher, estVide, lireEntree } from '../src/lib/commandes';

describe('commandes', () => {
  it('lit les entrées du fichier du jeu', () => {
    expect(lireEntree('js2_button56')).toBe('Joystick 2 · bouton 56');
    expect(lireEntree('js1_hat1_up')).toBe('Joystick 1 · chapeau 1 haut');
    expect(lireEntree('js1_rotz')).toBe('Joystick 1 · axe rot Z');
    expect(estVide('js2_ ')).toBe(true);
    expect(estVide('js2_button4')).toBe(false);
  });
  it('trouve une commande par son nom français, sans accents', () => {
    const r = chercher('ejecter', new Map());
    expect(r.some((a) => a.id === 'v_eject')).toBe(true);
  });
  it('trouve une commande par la touche du joueur', () => {
    const r = chercher('bouton 56', new Map([['seat_general/v_eject', 'js2_button56']]));
    expect(r.map((a) => a.id)).toEqual(['v_eject']);
  });
});
