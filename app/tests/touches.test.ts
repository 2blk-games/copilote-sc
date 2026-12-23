import { describe, expect, it } from 'vitest';
import { monter, type ActionJeu, type Liaison, type Montage } from '@copilote/commandes';
import { nomClavier, tenuCommun, toucheDe } from '../src/lib/touches';

const C = 'spaceship_power';
const actions = [{ carte: C, id: 'plus', clavier: 'f6' }, { carte: C, id: 'moins', clavier: 'f6+lalt' }, { carte: C, id: 'nue', clavier: null }] as ActionJeu[];
const lier = (action: string, entree: string): Liaison => ({ carte: C, action, entree });
const direct = monter(null);
const lire = (action: string, liaisons: Liaison[], montage: Montage = direct, solr2 = true) => toucheDe(C, action, { liaisons, montage, solr2, actions });

describe('la commande du joueur pour une action du jeu', () => {
  it('dit la touche d\'origine quand rien n\'est changé', () => {
    expect(lire('plus', [])?.court).toBe('F6');
    expect(lire('moins', [])?.court).toBe('Alt gauche + F6');
    expect(lire('nue', [])).toBeNull();
    expect(nomClavier('ralt+h')).toBe('Alt droite + H');
  });
  it('préfère la commande posée sur un SOL-R 2, avec sa place', () => {
    const t = lire('plus', [lier('plus', 'js2_button44')]);
    expect(t).toEqual({ tenu: null, place: 'Chapeau droit ↓', court: 'Chapeau droit ↓', long: 'Stick droit · Chapeau droit vers le bas' });
  });
  it('dit quelle commande tenir quand l\'action est dans une autre couche', () => {
    const m = monter(null);
    m.modes.push({ id: 'Modifier', nom: 'Modificateur' });
    m.sources.set('js2_button94', [{ entree: 'js2_button94', appui: 'direct', cote: 'D', controle: 'chapeau40', partie: 'bas', mode: 'Modifier' }]);
    m.fonctions.set('D/petitdoigt/appui/direct', { modes: [{ cible: 'Modifier', temporaire: true, appui: 'direct' }], souris: false, clavier: false, note: null });
    const t = lire('moins', [lier('moins', 'js2_button94')], m);
    expect(t?.court).toBe('Modificateur + Chapeau droit ↓');
    expect(t?.long).toContain('« Levier du petit doigt » tenu');
  });
  it('ne nomme pas les boutons d\'un autre stick comme ceux d\'un SOL-R 2', () => {
    expect(lire('plus', [lier('plus', 'js2_button44')], direct, false)?.court).toBe('Joystick 2 · bouton 44');
  });
  it('n\'annonce pas une touche que le joueur a retirée ou changée', () => {
    expect(lire('plus', [lier('plus', 'kb1_ ')])).toBeNull();
    expect(lire('plus', [lier('plus', 'kb1_lshift+p')])?.court).toBe('Maj gauche + P');
    // un stick vidé ne touche pas au clavier
    expect(lire('plus', [lier('plus', 'js2_ ')])?.court).toBe('F6');
  });
  it('ne résume « moins » à une touche tenue que si c\'est vrai pour tous les groupes', () => {
    const plus = lire('plus', []), moins = lire('moins', []);
    expect(tenuCommun([{ plus, moins }, { plus, moins }])).toBe('Alt gauche');
    expect(tenuCommun([{ plus, moins }, { plus, moins: null }])).toBeNull();
    expect(tenuCommun([{ plus, moins: lire('moins', [lier('moins', 'kb1_lalt+f9')]) }])).toBeNull();
    expect(tenuCommun([])).toBeNull();
  });
});
