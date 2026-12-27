// Le menu des actions : noms français tirés du paquet du patch, familles, recherche.
import { describe, expect, it } from 'vitest';
import { FAMILLES, filtrerActions, grouperActions, preparerActions } from '../src/lib/actions';
import paquetActions from '../../donnees/patchs/5.0.0/actions-telemetrie.json';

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

// Le regroupement des variantes d'une même fonction, sur la vraie liste que le jeu 5.0 ouvre aux applis.
describe('grouperActions', () => {
  const vraies = (paquetActions as { actions: { id: string; carte: string; maintien: boolean }[] }).actions.map((a) => ({ nom: a.id, categorie: a.carte, maintien: a.maintien }));
  const menu = preparerActions(vraies);
  const parFamille = FAMILLES.map((f) => ({ f, actions: menu.filter((a) => a.famille === f.id) })).filter((x) => x.actions.length);
  const groupeDe = (famille: string, id: string) => {
    for (const x of grouperActions(menu.filter((a) => a.famille === famille))) if ('variantes' in x && x.variantes.some((v) => v.action.nom === id)) return x;
    return null;
  };

  it('ne perd et ne double aucune action', () => {
    for (const { actions } of parFamille) {
      const vues = grouperActions(actions).flatMap((x) => ('variantes' in x ? x.variantes.map((v) => v.action.nom) : [x.nom]));
      expect([...vues].sort()).toEqual(actions.map((a) => a.nom).sort());
    }
  });
  it('ne fait pas de groupe d’une seule action, ni de variante sans mot', () => {
    for (const { actions } of parFamille) for (const x of grouperActions(actions)) if ('variantes' in x) {
      expect(x.variantes.length).toBeGreaterThan(1);
      for (const v of x.variantes) expect(v.mot.length).toBeGreaterThan(0);
    }
  });
  it('réunit activer, désactiver et ON/OFF sous le nom de la fonction', () => {
    const g = groupeDe('vol', 'v_ifcs_stability_toggle')!;
    expect(g.base).toBe('S.C.V.I. : stabilité');
    expect(g.variantes.map((v) => v.mot).sort()).toEqual(['Activer', 'Désactiver', 'ON/OFF']);
    expect(g.variantes.map((v) => v.action.nom).sort()).toEqual(['v_ifcs_stability_off', 'v_ifcs_stability_on', 'v_ifcs_stability_toggle']);
  });
  it('garde les mots du jeu, abréviation finale comprise', () => {
    expect(groupeDe('vol', 'v_master_mode_set_scm')!.variantes.map((v) => v.mot)).toContain('Activer le M.C.S.');
    expect(groupeDe('vol', 'v_ifcs_toggle_gforce_safety')!.base).toBe('Sécurité anti-G');
  });
  it('laisse seule une action qui ne partage sa fonction avec aucune autre', () => {
    const vol = grouperActions(menu.filter((a) => a.famille === 'vol'));
    expect(vol.some((x) => !('variantes' in x) && x.nom === 'v_self_destruct')).toBe(true);
    expect(groupeDe('vol', 'v_ifcs_vector_decoupling_toggle')).toBeNull();
  });
  it('rend chaque touche distincte de ses voisines', () => {
    for (const { actions } of parFamille) for (const x of grouperActions(actions)) if ('variantes' in x) {
      const mots = x.variantes.map((v) => `${v.mot}/${v.action.detail ?? ''}`);
      expect(new Set(mots).size).toBe(mots.length);
    }
  });
});
