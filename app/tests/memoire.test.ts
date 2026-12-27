import { beforeEach, describe, expect, it, vi } from 'vitest';
import { completer } from '../src/lib/completer';
import { aGarder, brancherMemoire, reprendre } from '../src/lib/memoire';
import { auMenu, MODULES, RETIRABLES } from '../src/lib/modules';
import { brancherPont } from '../src/lib/pont';

describe('les choix du joueur gardés en double', () => {
  it('garde les réglages, pas les prix qui se retéléchargent', () => {
    expect(aGarder('copilote.voix.v1')).toBe(true);
    expect(aGarder('copilote.data')).toBe(false);
    expect(aGarder('autre')).toBe(false);
  });
  it('au démarrage, le fichier l\'emporte et apprend ce qu\'il ne connaît pas', () => {
    const r = reprendre({ 'copilote.a': 'neuf', 'copilote.b': '1' }, { 'copilote.a': 'vieux', 'copilote.b': '1', 'copilote.c': '2', 'copilote.data': 'prix' });
    expect(r).toEqual({ rendre: [['copilote.a', 'neuf']], noter: [['copilote.c', '2']] });
  });

  it('au retour d\'une version sans fichier, les réglages changés là-bas restent', () => {
    const r = reprendre({ 'copilote.a': 'vieux', 'copilote.b': '1', 'copilote.d': '4' }, { 'copilote.a': 'neuf', 'copilote.b': '1', 'copilote.c': '2', 'copilote.parti.v1': '1' });
    expect(r).toEqual({ rendre: [['copilote.d', '4']], noter: [['copilote.a', 'neuf'], ['copilote.c', '2']] });
  });

  describe('branchée', () => {
    class Storage { [c: string]: unknown; getItem(c: string) { return Object.hasOwn(this, c) ? (this[c] as string) : null; } setItem(c: string, v: string) { this[c] = String(v); } removeItem(c: string) { delete this[c]; } }
    let appels: [string, string | null][];
    beforeEach(() => {
      vi.stubGlobal('Storage', class extends Storage {
        setItem(c: string, v: string) { super.setItem(c, v); }
        removeItem(c: string) { super.removeItem(c); }
      });
      vi.stubGlobal('localStorage', new (globalThis.Storage as unknown as new () => Storage)());
      appels = [];
    });
    const pont = (fichier: Record<string, string> | Error) => brancherPont({
      invoke: async (c: string, a?: Record<string, unknown>) => {
        if (c === 'lire_preferences') { if (fichier instanceof Error) throw fichier; return fichier as never; }
        appels.push([a!.cle as string, a!.valeur as string | null]);
        return undefined as never;
      },
      ecouter: async () => () => {},
    });

    it('rend un choix que la vue web a perdu, puis note chaque changement une fois', async () => {
      pont({ 'copilote.voix.v1': 'coupée' });
      await brancherMemoire(true);
      expect(localStorage.getItem('copilote.voix.v1')).toBe('coupée');
      localStorage.setItem('copilote.voix.v1', 'coupée');
      localStorage.setItem('copilote.voix.v1', 'discrète');
      localStorage.setItem('copilote.data', 'prix');
      localStorage.removeItem('copilote.voix.v1');
      expect(appels).toEqual([['copilote.voix.v1', 'discrète'], ['copilote.voix.v1', null]]);
      expect(localStorage.getItem('copilote.data')).toBe('prix');
    });
    it('un fichier illisible n\'empêche pas l\'app de s\'ouvrir', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      localStorage.setItem('copilote.a', '1');
      pont(new Error('abîmé'));
      await brancherMemoire(true);
      expect(localStorage.getItem('copilote.a')).toBe('1');
    });
  });
});

describe('des réglages d\'une version plus ancienne', () => {
  const origine = { auto: { maj: true, controle: true }, liste: ['a'], outils: { sticks: null, voix: null } };
  it('prennent les nouveaux réglages sans perdre les choix', () => {
    expect(completer(origine, { auto: { maj: false }, liste: [], outils: { sticks: false }, ancien: 1 }))
      .toEqual({ auto: { maj: false, controle: true }, liste: [], outils: { sticks: false, voix: null }, ancien: 1 });
  });
  it('illisibles, laissent ceux d\'origine intacts', () => {
    const r = completer(origine, null);
    r.auto.maj = false;
    expect(origine.auto.maj).toBe(true);
  });
});

describe('le menu du joueur', () => {
  it('retire ce qu\'il a décoché, jamais Paramètres ni le tableau de bord', () => {
    const ids = auMenu((id) => id !== 'commandes', MODULES.map((m) => m.id)).map((m) => m.id);
    expect(ids).toEqual(['tableau', 'parametres']);
    expect(auMenu(() => true, ['trading'])).toHaveLength(MODULES.length - 1);
    expect(RETIRABLES).toHaveLength(MODULES.length - 2);
  });
});
