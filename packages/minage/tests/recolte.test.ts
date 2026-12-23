import { describe, expect, it } from 'vitest';
import paquet from '../../../donnees/patchs/5.0.0/gisements.json';
import type { PaquetGisements } from '../src/gisements';
import { evaluerAstres, gemmesAuSol, prixDeReference } from '../src/recolte';

const p = paquet as unknown as PaquetGisements;
// Prix inventés pour les tests : seuls leurs rapports comptent.
const prix = new Map([['hadanite', 1000], ['aphorite', 100], ['dolivine', 200], ['janalite', 4000], ['beradom', 300], ['feynmaline', 500], ['glacosite', 200]]);

describe('gemmes au sol du paquet 5.0.0', () => {
  it('sépare ce qui se ramasse à la main de ce que casse le ROC', () => {
    expect(gemmesAuSol(p, 'main').map((g) => g.id)).toEqual(['aphorite', 'dolivine', 'hadanite', 'janalite']);
    expect(gemmesAuSol(p, 'roc').map((g) => g.id)).toEqual(['beradom', 'feynmaline', 'glacosite']);
  });
  it('donne un nom lisible même sans nom français', () => {
    expect(gemmesAuSol(p, 'roc').map((g) => g.nom)).toEqual(['Beradom', 'Feynmaline', 'Glacosite']);
  });
});

describe('prix de référence', () => {
  it('prend la médiane des cinq meilleurs acheteurs', () => {
    expect(prixDeReference([10, 50, 40, 30, 20, 5, 1])).toBe(30);
    expect(prixDeReference([100, 80])).toBe(100);
    expect(prixDeReference([70])).toBe(70);
  });
  it("ne rend rien sans acheteur, ni pour un prix nul", () => {
    expect(prixDeReference([])).toBeNull();
    expect(prixDeReference([0, 0])).toBeNull();
  });
});

describe('valeur des astres', () => {
  it('ne garde que les astres où le mode existe, le meilleur en tête', () => {
    const roc = evaluerAstres(p, 'roc', prix);
    expect(roc).toHaveLength(25);
    expect(roc.every((a) => a.zone.genre === 'astre')).toBe(true);
    for (let i = 1; i < roc.length; i++) expect(roc[i - 1].valeur!).toBeGreaterThanOrEqual(roc[i].valeur!);
    // Feynmaline seule : Pyro IV, Ignis, Fuego et Terminus valent le prix de la feynmaline.
    expect(roc[0].valeur).toBe(500);
    expect(roc[0].zone.systeme).toBe('pyro');
  });
  it('pondère chaque gemme par sa part', () => {
    const daymar = evaluerAstres(p, 'roc', prix).find((a) => a.zone.fiche === 'Stanton2b')!;
    // 48 % de beradom, 40 % de feynmaline, 12 % de glacosite.
    expect(daymar.valeur).toBeCloseTo(0.48 * 300 + 0.4 * 500 + 0.12 * 200, 6);
    expect(daymar.chiffre_pct).toBeCloseTo(100, 6);
    expect(daymar.parts.map((x) => x.materiau)).toEqual(['beradom', 'feynmaline', 'glacosite']);
    expect(daymar.plus_chere?.materiau).toBe('feynmaline');
  });
  it('écarte les parts nulles', () => {
    const euterpe = evaluerAstres(p, 'roc', prix).find((a) => a.zone.fiche === 'Stanton4c')!;
    expect(euterpe.parts.map((x) => x.materiau)).toEqual(['glacosite', 'beradom']);
  });
  it('filtre par système', () => {
    const stanton = evaluerAstres(p, 'main', prix, ['stanton']);
    expect(stanton).toHaveLength(14);
    expect(stanton.every((a) => a.zone.systeme === 'stanton')).toBe(true);
    // La janalite, rare mais chère, met les lunes d'ArcCorp et de microTech devant.
    expect(stanton[0].parts.some((x) => x.materiau === 'janalite')).toBe(true);
  });
  it('dit quelle part de la récolte a un prix, et ne chiffre rien sans prix', () => {
    const sansJanalite = new Map(prix);
    sansJanalite.delete('janalite');
    const lyria = evaluerAstres(p, 'main', sansJanalite).find((a) => a.zone.fiche === 'Stanton3a')!;
    expect(lyria.chiffre_pct).toBeCloseTo(98, 6);
    expect(lyria.parts.find((x) => x.materiau === 'janalite')!.prix).toBeNull();
    const rien = evaluerAstres(p, 'main', new Map());
    expect(rien.every((a) => a.valeur === null && a.plus_chere === null && a.chiffre_pct === 0)).toBe(true);
    // Sans prix, l'ordre reste stable : celui du paquet, par identifiant.
    expect(rien.map((a) => a.zone.id)).toEqual([...rien.map((a) => a.zone.id)].sort());
  });
});
