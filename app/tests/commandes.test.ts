import { describe, expect, it } from 'vitest';
import libellesFrApp from '../../donnees/patchs/5.0.0/libelles_fr_app.json';
import { chercher, estVide, libelleFr, lireEntree, nomAction, nomCarte, paquetCommandes } from '../src/lib/commandes';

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

describe('libellés français', () => {
  const trouver = (carte: string, id: string) => paquetCommandes.actions.find((a) => a.carte === carte && a.id === id)!;

  it('complète le jeu avec les traductions de l’app', () => {
    const a = trouver('seat_general', 'v_toggle_flight_mode');
    expect(a.nom_fr).toBeNull();
    expect(nomAction(a)).toBe('Mode Vol (ON/OFF)');
    expect(nomCarte('IFCS_controls')).toBe('Vol : S.C.V.I.');
  });
  it('trouve une action par le libellé de l’app et par le nom anglais', () => {
    for (const q of ['tourelle a distance 1', 'enter remote turret 1']) {
      expect(chercher(q, new Map()).map((a) => a.id)).toContain('v_enter_remote_turret_1');
    }
  });
  it('n’a laissé aucune action ni carte sans libellé français (jeu ou app)', () => {
    const actions = paquetCommandes.actions.filter((a) => !libelleFr(a)).map((a) => `${a.carte}/${a.id}`);
    const cartes = paquetCommandes.cartes.filter((c) => !c.nom_fr && !(c.id in libellesFrApp.cartes)).map((c) => c.id);
    expect({ actions, cartes }).toEqual({ actions: [], cartes: [] });
  });
  it('ne traduit que ce qui existe et que le jeu ne nomme pas', () => {
    const actions = new Set(paquetCommandes.actions.filter((a) => !a.nom_fr).map((a) => `${a.carte}/${a.id}`));
    const cartes = new Set(paquetCommandes.cartes.filter((c) => !c.nom_fr).map((c) => c.id));
    expect(Object.keys(libellesFrApp.actions).filter((k) => !actions.has(k))).toEqual([]);
    expect(Object.keys(libellesFrApp.cartes).filter((k) => !cartes.has(k))).toEqual([]);
  });
  it('dit d’où viennent les traductions', () => {
    expect(libellesFrApp).toMatchObject({ version_jeu: paquetCommandes.version_jeu, source: 'traduction-copilote', confiance: 'moyenne' });
    expect(libellesFrApp.lu_le).toBeTruthy();
  });
});
