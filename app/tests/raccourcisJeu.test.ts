// Les raccourcis clavier en jeu : touches d'origine libres dans le jeu, lecture d'un appui, avertissements.
import { describe, expect, it } from 'vitest';
import type { ActionJeu } from '@copilote/commandes';
import paquet from '../../donnees/patchs/5.0.0/commandes.json';
import { lireAppui, nomRaccourci, RACCOURCIS_JEU, raccourcisPoses, usageJeu } from '../src/lib/raccourcis';
import { confirmationHud } from '../src/lib/hud';

const actions = paquet.actions as unknown as ActionJeu[];
const appui = (code: string, key: string, ...tenues: ('alt' | 'ctrl' | 'maj')[]) =>
  lireAppui({ code, key, altKey: tenues.includes('alt'), ctrlKey: tenues.includes('ctrl'), shiftKey: tenues.includes('maj'), metaKey: false });

describe('raccourcis en jeu', () => {
  it('ont des touches d\'origine dont le jeu ne se sert pas', () => {
    const poses = raccourcisPoses({});
    expect(poses.map((r) => r.id)).toEqual(['copilote', 'hud', 'recherche', 'souci']);
    for (const r of poses) expect(usageJeu(r.touche, actions, []), r.touche).toBeNull();
    expect(new Set(poses.map((r) => r.touche)).size).toBe(poses.length);
  });
  it('ont des touches d\'origine que l\'écran de réglage accepterait', () => {
    for (const { origine } of RACCOURCIS_JEU.filter((r) => r.origine)) {
      const code = origine.split('+').pop()!;
      expect(appui(code, code, 'alt')).toEqual({ touche: origine });
    }
  });
  it('gardent le choix du joueur, y compris « aucune »', () => {
    expect(raccourcisPoses({ hud: '', carte: 'F3' })).toEqual([{ id: 'copilote', touche: 'Alt+Insert' }, { id: 'recherche', touche: 'Alt+Pause' }, { id: 'carte', touche: 'F3' }, { id: 'souci', touche: 'Alt+ScrollLock' }]);
  });
  it('lisent la lettre gravée et le chiffre à sa place, sur un clavier français', () => {
    expect(appui('KeyQ', 'a', 'alt')).toEqual({ touche: 'Alt+A' });
    expect(appui('Semicolon', 'm', 'alt')).toEqual({ touche: 'Alt+M' });
    expect(appui('Digit8', '_', 'alt')).toEqual({ touche: 'Alt+8' });
    expect(appui('KeyM', ',', 'alt')).toHaveProperty('refus');
  });
  it('attendent la suite quand seule une touche à tenir est pressée', () => {
    expect(appui('AltLeft', 'Alt', 'alt')).toBeNull();
  });
  it('refusent ce qui gênerait Windows ou les autres programmes', () => {
    for (const [code, key, ...t] of [['KeyC', 'c', 'ctrl'], ['KeyH', 'h'], ['KeyH', 'H', 'maj'], ['Delete', 'Delete'], ['Insert', 'Insert', 'maj'], ['Insert', 'Insert', 'ctrl'],
      ['F4', 'F4', 'alt'], ['F12', 'F12'], ['Delete', 'Delete', 'ctrl', 'alt'], ['Space', ' ', 'alt'], ['KeyE', 'e', 'ctrl', 'alt'], ['Tab', 'Tab', 'alt'], ['Enter', 'Enter', 'alt']] as [string, string, ...('alt' | 'ctrl' | 'maj')[]][])
      expect(appui(code, key, ...t), `${t.join('+')} ${code}`).toHaveProperty('refus');
  });
  it('acceptent une touche de fonction ou Inser seule', () => {
    expect(appui('F3', 'F3')).toEqual({ touche: 'F3' });
    expect(appui('Insert', 'Insert')).toEqual({ touche: 'Insert' });
    expect(appui('KeyH', 'H', 'ctrl', 'maj')).toEqual({ touche: 'Ctrl+Shift+H' });
  });
  it('disent quand le jeu se sert déjà de la touche, d\'après les commandes du joueur', () => {
    expect(usageJeu('F5', actions, [])).toMatch(/^Le jeu s'en sert aussi/);
    expect(usageJeu('Alt+H', actions, [])).toMatch(/lettres/);
    const [a] = actions;
    const posee = (entree: string) => [{ carte: a.carte, action: a.id, entree }];
    expect(usageJeu('Alt+Insert', actions, posee('kb1_insert'))).toContain(a.nom_fr);
    expect(usageJeu('Alt+Insert', actions, posee('kb1_lalt+insert'))).toContain(a.nom_fr);
    expect(usageJeu('Alt+Insert', actions, posee('kb1_rctrl+insert'))).toBeNull();
    expect(usageJeu('Alt+Insert', actions, posee('kb1_ '))).toBeNull();
  });
  it('s\'écrivent en français', () => {
    expect(nomRaccourci('Alt+Insert')).toBe('Alt + Inser');
    expect(nomRaccourci('Ctrl+Shift+Numpad5')).toBe('Ctrl + Maj + Pavé 5');
  });
  it('font dire au HUD qu\'il est là, quatre secondes', () => {
    expect(confirmationHud(1000, 'Alt + Suppr', 2000)?.texte).toBe('affiché, Alt + Suppr pour le masquer');
    expect(confirmationHud(1000, '', 5000)).toBeNull();
    expect(confirmationHud(undefined, '', 5000)).toBeNull();
  });
});
