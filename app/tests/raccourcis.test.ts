import { describe, expect, it } from 'vitest';
import raccourcis from '../../donnees/patchs/5.0.0/raccourcis.json';
import commandes from '../../donnees/patchs/5.0.0/commandes.json';

// Les boutons rapides de l'écran Vol n'envoient que des actions qui existent dans les fichiers du jeu.
const connues = new Set((commandes as { actions: { id: string }[] }).actions.map((a) => a.id));
const feuilles = (x: unknown): string[] => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(feuilles) : []);

describe('raccourcis de l\'écran Vol', () => {
  it('porte sa source, sa date, sa version et sa confiance', () => {
    expect(raccourcis.version_jeu).toBe(commandes.version_jeu);
    expect(raccourcis.source).toBeTruthy();
    expect(Number.isNaN(Date.parse(raccourcis.lu_le))).toBe(false);
    expect(['haute', 'moyenne', 'basse']).toContain(raccourcis.confiance);
  });
  it('ne nomme que des actions présentes dans commandes.json', () => {
    const noms = [...feuilles(raccourcis.energie), ...feuilles(raccourcis.commandes), ...feuilles(raccourcis.defense)];
    expect(noms.length).toBeGreaterThan(20);
    expect(noms.filter((n) => !connues.has(n))).toEqual([]);
  });
  it('ne propose de priorité que pour les trois groupes que le jeu sait régler', () => {
    expect(Object.keys(raccourcis.energie.groupes).sort()).toEqual(['armes', 'boucliers', 'moteurs']);
    for (const g of Object.values(raccourcis.energie.groupes)) expect(Object.keys(g).sort()).toEqual(['bascule', 'max', 'min', 'moins', 'plus']);
  });
});
