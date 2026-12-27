import { describe, expect, it } from 'vitest';
import raccourcis from '../../donnees/patchs/5.0.0/raccourcis.json';
import { readdirSync, readFileSync } from 'node:fs';
import liste from '../../donnees/patchs/5.0.0/actions-telemetrie.json';
import commandes from '../../donnees/patchs/5.0.0/commandes.json';

// Les boutons rapides de l'écran Vol n'envoient que des actions qui existent dans les fichiers du jeu.
const connues = new Set((commandes as { actions: { id: string }[] }).actions.map((a) => a.id));
const feuilles = (x: unknown): string[] => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(feuilles) : []);

const envoyables = new Set(liste.actions.map((a) => a.id));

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
  it('sépare ce que le jeu ouvre aux applications de ce qu\'il garde', () => {
    const { groupes, tout, remise } = raccourcis.energie;
    const ouvertes = [tout, ...Object.values(groupes).map((g) => g.bascule), ...feuilles(raccourcis.commandes)];
    expect(ouvertes.filter((n) => !envoyables.has(n))).toEqual([]);
    const fermees = [remise, ...Object.values(groupes).flatMap((g) => [g.plus, g.moins, g.max, g.min]), ...feuilles(raccourcis.defense)];
    expect(fermees.filter((n) => envoyables.has(n))).toEqual([]);
  });
  it('ne propose en démo que des actions que le jeu accepte', () => {
    const rust = readFileSync(new URL('../../crates/telemetrie/src/demo.rs', import.meta.url), 'utf8');
    const demo = [...rust.matchAll(/^\s+\("(\w+)", "[^"]+"\),$/gm)].map((m) => m[1]);
    expect(demo.length).toBeGreaterThan(10);
    expect(demo.filter((n) => !envoyables.has(n))).toEqual([]);
  });
  it('n\'envoie nulle part dans l\'app une action que le jeu refuse', () => {
    const racine = new URL('../src/', import.meta.url);
    const code = readdirSync(racine, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|svelte)$/.test(f)).map((f) => readFileSync(new URL(f.replaceAll('\\', '/'), racine), 'utf8')).join('\n');
    // les actions écrites en clair dans un appel, un attribut ou une constante nommée (CARTE_DU_JEU du guidage)
    const ecrites = [...code.matchAll(/(?:declencherAction|envoyer)\('(\w+)'/g), ...code.matchAll(/action="(v_\w+)"/g), ...code.matchAll(/const [A-Z_]+ = '(v_\w+)'/g)].map((m) => m[1]);
    expect(ecrites).toContain('v_starmap');
    expect(ecrites.filter((n) => !envoyables.has(n))).toEqual([]);
  });
});
