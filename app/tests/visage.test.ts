import { describe, expect, it } from 'vitest';
import { bilanVisage, nomTouche, paquetVisage, touchesSuivi } from '../src/lib/visage';
import { paquetCommandes } from '../src/lib/commandes';

describe('touches du suivi de la tête', () => {
  it('prend celles du jeu, puis celles du joueur', () => {
    const jeu = touchesSuivi([]);
    expect(jeu.map((t) => t.id)).toEqual(paquetVisage.actions);
    expect(jeu[0].touche).toBe('pavé num. /');
    const carte = 'player_input_optical_tracking';
    const joueur = touchesSuivi([{ carte, action: 'headtrack_enabled', entree: 'js2_button12' }, { carte, action: 'foip_recalibrate', entree: 'kb1_ ' }]);
    expect(joueur[0].touche).toBe('Joystick 2 · bouton 12');
    expect(joueur.find((t) => t.id === 'foip_recalibrate')!.touche).toBeNull();
  });
  it('nomme les touches', () => {
    expect(nomTouche('kb1_np_multiply')).toBe('pavé num. *');
    expect(nomTouche('f11')).toBe('F11');
  });
  it("n'emploie que des actions connues du jeu", () => {
    for (const id of paquetVisage.actions) expect(paquetCommandes.actions.some((a) => a.id === id), id).toBe(true);
  });
});

describe('étape du lancement de session', () => {
  const vue = { valeurs: { ...paquetVisage.conseil_webcam }, cameraChoisie: true, camera: null, jeuOuvert: false, peutRevenir: false };
  it('dit bon quand tout y est, sinon ce qui manque', () => {
    expect(bilanVisage(vue, true)).toMatchObject({ etat: 'ok', points: [] });
    expect(bilanVisage(vue, false)).toMatchObject({ etat: 'a_regler', resume: 'Aucune webcam branchée' });
    expect(bilanVisage({ ...vue, valeurs: { FoIPCameraRotation: 1, HeadtrackingSource: 2 } }, true)).toMatchObject({ etat: 'a_regler', resume: '3 points à régler' });
  });
});
