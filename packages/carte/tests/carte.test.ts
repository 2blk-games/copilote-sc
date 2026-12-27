import { describe, expect, it } from 'vitest';
import brut from '../../../donnees/patchs/5.0.0/carte.json';
import { astresAvec, Atlas, BESOINS, chercherNom, detourEtoile, lieuDansTexte, lieuxPour, norme, parDistance, SORTIR_VEHICULE, sortirVaisseau, trajet, traverseEtoile, trouverDestination, trouverLieu, trouverNom, type PaquetCarte } from '../src';

const atlas = new Atlas(brut as unknown as PaquetCarte);
const o = (id: string) => atlas.objets.get(id)!;

describe('atlas', () => {
  it('place les lieux au sol à la surface de leur planète', () => {
    const l = o('stanton-lorville');
    expect(l.surAstre?.nom).toBe('Hurston');
    expect(l.auSol).toBe(true);
    expect(norme(l.pos_km) / l.surAstre!.rayon_km!).toBeCloseTo(1, 1);
  });
  it('donne un parent à tout sauf aux étoiles, sans boucle', () => {
    for (const x of atlas.objets.values()) {
      let p = x, n = 0;
      while (p.parent && n++ < 9) p = p.parent;
      expect(p.genre, x.id).toBe('etoile');
    }
  });
  it('relie les trois systèmes dans les deux sens, sans Terra', () => {
    expect(atlas.portails.map((p) => `${p.systeme}>${p.vers}`).sort()).toEqual(['nyx>pyro', 'nyx>stanton', 'pyro>nyx', 'pyro>stanton', 'stanton>nyx', 'stanton>pyro']);
  });
});

describe('recherche', () => {
  it('trouve au moins un lieu pour chaque besoin', () => {
    for (const b of [...BESOINS, SORTIR_VEHICULE, sortirVaisseau('XL')]) expect(lieuxPour(atlas, b).length, b.id).toBeGreaterThan(0);
  });
  it('n’emploie que des services qui existent dans le jeu, ou des tailles', () => {
    const connus = new Set([...atlas.objets.values()].flatMap((x) => x.services ?? []));
    for (const s of BESOINS.flatMap((b) => b.services)) expect(connus.has(s), s).toBe(true);
  });
  it('un petit vaisseau sort aussi d’un grand hangar, jamais l’inverse', () => {
    const petit = lieuxPour(atlas, sortirVaisseau('S')), xl = lieuxPour(atlas, sortirVaisseau('XL'));
    expect(xl.every((x) => petit.includes(x))).toBe(true);
    expect(xl.length).toBeLessThan(petit.length);
    expect(xl).toContain(o('stanton-lorville'));
  });
  it('cherche sans accents ni casse, en français comme en anglais', () => {
    expect(chercherNom(atlas, 'LEVSK')[0].id).toBe('nyx-levski');
    expect(chercherNom(atlas, 'clairiere verte')[0].nom).toContain('Green Glade');
    expect(chercherNom(atlas, 'zzzz')).toEqual([]);
  });
  it('trouve les astres d’un minerai', () => expect(astresAvec(atlas, 'Quantainium')).toContain(o('stanton-daymar')));
});

describe('ce que le jeu annonce', () => {
  it('garde le lieu le plus précis connu', () => {
    expect(trouverLieu(atlas, ['Stanton', 'Hurston', 'Lorville'])).toBe(o('stanton-lorville'));
    expect(trouverLieu(atlas, ['Stanton', 'Hurston', 'Lorville', 'Boutique inconnue'])).toBe(o('stanton-lorville'));
    expect(trouverLieu(atlas, ['Ailleurs'])).toBeNull();
    expect(trouverLieu(atlas, [])).toBeNull();
  });
  it('reste dans le système annoncé quand un nom existe deux fois', () => {
    expect(trouverLieu(atlas, ['Pyro', 'Stanton Gateway'])?.systeme).toBe('pyro');
    expect(trouverLieu(atlas, ['Nyx', 'Stanton Gateway'])?.systeme).toBe('nyx');
  });
  it('reconnaît les codes du Game.log et les destinations quantum', () => {
    expect(trouverLieu(atlas, ['Stanton1_Lorville'])).toBe(o('stanton-lorville'));
    // « Nyx Gateway » existe dans Stanton et dans Pyro : on vise celle du système où l'on est.
    expect(trouverDestination(atlas, 'Nyx Gateway', 'stanton')).toBe(o('stanton-nyx-gateway'));
    expect(trouverDestination(atlas, 'Nyx Gateway', 'pyro')).toBe(o('pyro-nyx-gateway'));
    expect(trouverNom(atlas, 'ArcCorp')).toBe(o('stanton-arccorp'));
  });
  it('repère le lieu d’une mission', () => {
    expect(lieuDansTexte(atlas, 'Livrer 12 SCU à Port Tressler, au-dessus de microTech')?.nom).toBe('Port Tressler');
    expect(lieuDansTexte(atlas, 'Éliminer la cible')).toBeNull();
  });
});

describe('trajet', () => {
  it('va tout droit dans un même système', () => {
    const t = trajet(atlas, o('stanton-lorville'), o('stanton-new-babbage'))!;
    expect(t.etapes).toHaveLength(1);
    expect(t.km).toBeGreaterThan(3.8e7);
  });
  it('passe par les stations des portails', () => {
    const t = trajet(atlas, o('stanton-lorville'), o('nyx-levski'))!;
    expect(t.sauts).toBe(1);
    expect(t.etapes.map((e) => (e.type === 'saut' ? `saut ${e.vers}` : e.b.nom))).toEqual(['Nyx Gateway', 'saut nyx', 'Levski']);
  });
  it('trie du plus proche au plus lointain', () => {
    const l = parDistance(atlas, o('stanton-lorville'), lieuxPour(atlas, BESOINS[0]));
    expect(l[0]).toMatchObject({ km: 0, o: { id: 'stanton-lorville' } });
    expect(l.every((x, i) => !i || x.km >= l[i - 1].km)).toBe(true);
  });
});

describe('route qui passe par l\'étoile', () => {
  it('la repère dans les deux sens, et pas une route voisine', () => {
    const [a, b] = [o('stanton-arccorp'), o('stanton-cru-l5-beautiful-glen-station')];
    expect(traverseEtoile(atlas, a, b)).toBe(true);
    expect(traverseEtoile(atlas, b, a)).toBe(true);
    expect(traverseEtoile(atlas, a, o('stanton-lorville'))).toBe(false);
    expect(traverseEtoile(atlas, a, o('pyro-checkmate'))).toBe(false);
  });
  it('propose une étape qui passe au large', () => {
    const [a, b] = [o('stanton-arccorp'), o('stanton-cru-l5-beautiful-glen-station')];
    const d = detourEtoile(atlas, a, b)!;
    expect(traverseEtoile(atlas, a, d.par)).toBe(false);
    expect(traverseEtoile(atlas, d.par, b)).toBe(false);
    expect(d.enPlusKm).toBeGreaterThan(0);
    expect(detourEtoile(atlas, a, o('stanton-lorville'))).toBeNull();
  });
});
