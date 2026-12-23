// Le menu des actions : noms français tirés du paquet du patch, familles, recherche.
import { describe, expect, it } from 'vitest';
import { FAMILLES, filtrerActions, preparerActions } from '../src/lib/actions';

const jeu = [
  { nom: 'v_lights', categorie: 'lights_controller', maintien: false },
  { nom: 'v_lights_on', categorie: 'lights_controller', maintien: false },
  { nom: 'v_lights_off', categorie: 'lights_controller', maintien: false },
  { nom: 'v_self_destruct', categorie: 'spaceship_general', maintien: true },
  { nom: 'v_flightready', categorie: 'Vaisseau', maintien: false },
  { nom: 'x_action_inconnue', categorie: 'carte_inconnue', maintien: false },
];

describe('preparerActions', () => {
  const menu = preparerActions(jeu);
  const de = (nom: string) => menu.find((a) => a.nom === nom)!;

  it('donne le nom français du jeu et la famille de la carte', () => {
    expect(de('v_lights').libelle).toBe('Phares (ON/OFF)');
    expect(de('v_lights').famille).toBe('energie');
    expect(de('v_self_destruct').libelle).toBe('Autodestruction');
    expect(de('v_self_destruct').famille).toBe('vol');
    expect(de('v_self_destruct').maintien).toBe(true);
  });
  it('retrouve la carte par l’identifiant quand la catégorie n’est pas une carte du jeu', () => {
    expect(de('v_flightready').famille).toBe('vol');
    expect(de('v_flightready').libelle).toBe('Préparation systèmes de vol');
  });
  it('distingue deux actions au même nom français', () => {
    expect(de('v_lights_on').libelle).toBe(de('v_lights_off').libelle);
    expect(de('v_lights_on').detail).not.toBe(de('v_lights_off').detail);
    expect(de('v_lights').detail).toBeNull();
  });
  it('range une action inconnue dans Autres avec un nom lisible', () => {
    expect(de('x_action_inconnue').famille).toBe('autres');
    expect(de('x_action_inconnue').libelle).toBe('X action inconnue');
  });
  it('prend la traduction de l’app quand le jeu n’a pas de français, et reste cherchable en anglais', () => {
    const [a] = preparerActions([{ nom: 'v_toggle_flight_mode', categorie: 'seat_general', maintien: false }]);
    expect(a.libelle).toBe('Mode Vol (ON/OFF)');
    expect(filtrerActions([a], 'toggle flight operator')).toEqual([a]);
  });
  it('chaque famille du menu est connue', () => {
    const ids = new Set(FAMILLES.map((f) => f.id));
    for (const a of menu) expect(ids.has(a.famille)).toBe(true);
  });
});

describe('filtrerActions', () => {
  const menu = preparerActions(jeu);
  it('cherche sans accent ni casse, sur le nom et le groupe', () => {
    expect(filtrerActions(menu, 'PHARES').map((a) => a.nom)).toEqual(['v_lights']);
    expect(filtrerActions(menu, 'lumieres').length).toBe(3);
    expect(filtrerActions(menu, '').length).toBe(menu.length);
  });
});
