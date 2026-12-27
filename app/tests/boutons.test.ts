// Les pages du Copilote sur les boutons des sticks : boutons d'origine, conflits, et ce qu'un appui montre.
import { describe, expect, it } from 'vitest';
import type { ActionJeu, Montage, Source } from '@copilote/commandes';
import { ETAT_VIDE, type EtatDirect } from '@copilote/domaine';
import paquet from '../../donnees/patchs/5.0.0/commandes.json';
import { BOUTONS, DEFAUT_BOUTONS, boutonDe, boutonsPoses, dejaPris, effetDe, nomBouton, pageDuMoment, usageBouton, type Sticks } from '../src/lib/boutons';

const actions = paquet.actions as unknown as ActionJeu[];
const source = (n: number, mode: string): [string, Source[]] => [`js2_button${n}`, [{ entree: `js2_button${n}`, appui: 'direct', cote: 'D', controle: 'b17', partie: 'appui', mode }]];
const montage = (sources: [string, Source[]][]): Montage => ({
  gremlin: true, modes: [{ id: 'SCM Mode', nom: 'Vol' }, { id: 'Modifier', nom: 'Modificateur' }], emissions: new Map(), fonctions: new Map(), sources: new Map(sources),
});
/** Un joueur dont le profil émet tous les boutons d'origine, et dont le jeu ne se sert d'aucun. */
const nate: Sticks = { actions, liaisons: [], montage: montage([42, 59, 60, 61, 62, 63, 64, 65, 66, 67].map((n) => source(n, n === 42 ? 'SCM Mode' : 'Modifier'))) };
const avec = (bouton: string): Sticks => ({ ...nate, liaisons: [{ carte: actions[0].carte, action: actions[0].id, entree: bouton }] });

describe('boutons des sticks', () => {
  it('ont des boutons d\'origine qui ne se gênent pas, tous libres dans les réglages d\'origine du jeu', () => {
    for (const b of BOUTONS) {
      expect(dejaPris(b.id, b.origine, {}, nate), b.id).toBeNull();
      expect(usageBouton(b.origine, nate), b.id).toBeNull();
    }
  });
  it('ne lisent rien tant que les fichiers du joueur ne sont pas lus, ni une fois coupés', () => {
    expect(boutonsPoses(DEFAUT_BOUTONS, null)).toEqual([]);
    expect(boutonsPoses({ actif: false, choix: { trading: 'js2_button5' } }, nate)).toEqual([]);
    expect(boutonsPoses(DEFAUT_BOUTONS, nate)).toHaveLength(11);
  });
  it('laissent un bouton d\'origine que le profil n\'émet pas, ou que le jeu utilise', () => {
    expect(boutonDe('parler', {}, nate)).toBe('');
    expect(boutonDe('trading', {}, nate)).toBe('js2_button67');
    expect(boutonDe('trading', {}, avec('js2_button67'))).toBe('');
    expect(boutonDe('trading', {}, avec('js2_button6'))).toBe('js2_button67');
    expect(boutonDe('trading', {}, avec('js1_button67'))).toBe('js2_button67');
  });
  it('gardent le choix du joueur, même si le jeu s\'en sert, et le disent', () => {
    const s = avec('js2_button5');
    expect(boutonDe('trading', { trading: 'js2_button5' }, s)).toBe('js2_button5');
    expect(usageBouton('js2_button5', s)).toMatch(/^Le jeu s'en sert aussi : /);
    expect(usageBouton('js1_button1', nate)).toMatch(/^Le jeu s'en sert aussi : /);
    expect(boutonDe('trading', { trading: '' }, nate)).toBe('');
  });
  it('acceptent un appui bref et un long sur le même bouton, pas deux brefs', () => {
    expect(dejaPris('trading', 'js2_button42', {}, nate)?.id).toBe('hud');
    expect(dejaPris('trading', 'js2_button66', {}, nate)?.id).toBe('minage');
    expect(dejaPris('copilote', 'js2_button66', {}, nate)).toBeNull();
    expect(dejaPris('parler', 'js2_button42', {}, nate)).not.toBeNull();
    // Trading prend le bouton d'origine du Minage, retiré avant : le Minage ne revient pas dessus.
    expect(boutonDe('minage', { trading: 'js2_button66' }, nate)).toBe('');
  });
  it('se nomment par leur place sur le stick, sinon par leur numéro', () => {
    expect(nomBouton('js2_button67', nate, true).court).toMatch(/^Modificateur \+ .* · droit$/);
    expect(nomBouton('js2_button67', nate, false).court).toBe('vJoy 2, bouton 67');
    expect(nomBouton('044f0422_button5', nate, true).court).toBe('Stick, bouton 5');
  });
});

describe('effet d\'un appui', () => {
  const appui = (id: string, page: string, quoi: { devant?: boolean; secondEcran?: boolean } = {}, e: EtatDirect = ETAT_VIDE) =>
    effetDe({ id, devant: false, secondEcran: false, ...quoi }, page, e, 0);

  it('pose la page, puis rend le jeu au second appui', () => {
    expect(appui('trading', 'tableau')).toEqual({ type: 'poser', page: 'trading' });
    expect(appui('trading', 'trading')).toEqual({ type: 'poser', page: 'trading' });
    expect(appui('trading', 'trading', { devant: true })).toEqual({ type: 'retour' });
    expect(appui('minage', 'trading', { devant: true })).toEqual({ type: 'poser', page: 'minage' });
    expect(appui('copilote', 'trading')).toEqual({ type: 'poser' });
    expect(appui('copilote', 'trading', { devant: true })).toEqual({ type: 'retour' });
    expect(appui('hud', 'trading', { devant: true })).toEqual({ type: 'hud' });
  });
  it('fait défiler les pages en boucle, après avoir montré celle où l\'on était', () => {
    expect(appui('suivante', 'trading')).toEqual({ type: 'poser' });
    expect(appui('suivante', 'trading', { devant: true })).toEqual({ type: 'poser', page: 'minage' });
    expect(appui('precedente', 'tableau', { devant: true })).toEqual({ type: 'poser', page: 'encyclopedie' });
    expect(appui('suivante', 'encyclopedie', { devant: true })).toEqual({ type: 'poser', page: 'tableau' });
    expect(appui('suivante', 'parametres', { devant: true })).toEqual({ type: 'poser', page: 'tableau' });
  });
  it('change l\'écran du 2e écran sans couvrir le jeu, quand il sait montrer la page', () => {
    expect(appui('minage', 'tableau', { secondEcran: true })).toEqual({ type: 'second', ecran: 'minage' });
    expect(appui('hangar', 'tableau', { secondEcran: true })).toEqual({ type: 'poser', page: 'hangar' });
    expect(appui('copilote', 'tableau', { secondEcran: true })).toEqual({ type: 'poser' });
  });
  it('choisit la page du moment', () => {
    const e = (x: object) => ({ ...ETAT_VIDE, ...x }) as EtatDirect;
    expect(pageDuMoment(ETAT_VIDE, 0)).toBe('tableau');
    expect(pageDuMoment(e({ mission: {} }), 0)).toBe('missions');
    expect(pageDuMoment(e({ mission: {}, commerce: { scuABord: 12 } }), 0)).toBe('trading');
    expect(pageDuMoment(e({ commerce: { scuABord: 12 }, vaisseau: {}, contexte: 'pilote', operateur: 'minage' }), 0)).toBe('minage');
  });
  it('ne fait rien d\'un bouton qui n\'ouvre pas de page', () => {
    expect(appui('parler', 'tableau')).toEqual({ type: 'rien' });
  });
});
