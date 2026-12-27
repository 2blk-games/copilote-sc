import { describe, expect, it } from 'vitest';
import { constatLien, TELEMETRIE_COUPEE } from '../src/lancement/constats';
import { choixFait, indices, outilDe, proposer, utilise, type Trouves } from '../src/lib/outils';

const rien: Trouves = { thrustmaster: 0, manettes: 0, vjoy: false, gremlin: false, webcam: false, foip: false };

describe('ce que le joueur utilise', () => {
  it('ne cache rien tant que la question n\'est pas posée', () => {
    const o = { sticks: null, webcam: null, voix: null };
    expect(choixFait(o)).toBe(false);
    expect(utilise(o, 'sticks')).toBe(true);
  });
  it('cache ce qui n\'est pas coché, et seulement cela', () => {
    const o = { sticks: false, webcam: true, voix: null };
    expect(choixFait(o)).toBe(true);
    expect(utilise(o, outilDe('commandes'))).toBe(false);
    expect(utilise(o, outilDe('visage'))).toBe(true);
    expect(utilise(o, outilDe('trading'))).toBe(true);
    // La voix est venue après : sans réponse, elle reste réglable.
    expect(utilise(o, outilDe('voix'))).toBe(true);
    expect(utilise({ ...o, voix: false }, outilDe('voix'))).toBe(false);
  });
  it('ne coche rien pour une simple manette ou la webcam d\'un portable', () => {
    expect(proposer({ ...rien, manettes: 1, webcam: true })).toEqual({ sticks: false, webcam: false });
  });
  it('coche ce qui est déjà en place', () => {
    expect(proposer({ ...rien, thrustmaster: 2, webcam: true, foip: true })).toEqual({ sticks: true, webcam: true });
    expect(proposer({ ...rien, gremlin: true, webcam: false, foip: true })).toEqual({ sticks: true, webcam: false });
    expect(indices({ ...rien, thrustmaster: 2 }).sticks).toBe('2 sticks Thrustmaster branchés');
  });
});

describe('lien avec le jeu', () => {
  const info = { valide: true, gameLog: true, version: '5.0.0', sauvegardes: 0, motDePasseTrouve: false, telemetrieUserCfg: false, actionsAutorisees: true };
  it('demande le dossier, puis dit que la télémétrie est coupée, sans la rallumer', () => {
    expect(constatLien(null, true).statut).toBe('attention');
    expect(constatLien(info, true)).toMatchObject({ statut: 'attention', resume: TELEMETRIE_COUPEE });
    expect(constatLien({ ...info, motDePasseTrouve: true }, true).statut).toBe('pret');
    const muet = constatLien({ ...info, motDePasseTrouve: true, actionsAutorisees: false }, true);
    expect(muet.statut).toBe('attention');
    expect(muet.detail).toContain('Game Telemetry Actions');
  });
  it('respecte le choix de couper la télémétrie', () => {
    expect(constatLien(info, false).statut).toBe('pret');
  });
});
