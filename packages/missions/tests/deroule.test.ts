import { describe, expect, it } from 'vitest';
import brut from '../../../donnees/patchs/5.0.0/deroules.json';
import { creerDeroules, direDemande, etapeEnCours, etapesDe, lignesDemandes, titreMission, type PaquetDeroules } from '../src';

const paquet = brut as unknown as PaquetDeroules;
const cat = creerDeroules(paquet);
/** « Very Hungry » de Wikelo : la mission de Nate, le 23/12/2026. */
const FAIM = '2597ef18-f1d5-4d97-bba4-8b6f900ded50';
const SMOOTHIE = '0794d4f6-1e8b-4ad4-afea-df58458ef5e9';
const objectif = (n: number, fait = false) => ({ id: `dropoff_00000000-0000-4000-8000-0000000000d1_${n}`, texte: `Besoin de 0/1 n°${n}`, fait });

describe('déroulé des missions', () => {
  it('donne toutes les étapes, les objets exacts et les lieux de la mission Wikelo', () => {
    const d = cat.de(FAIM)!;
    expect(d.demandes?.map((x) => [x.objet, x.quantite])).toEqual([[SMOOTHIE, 1], ['7441f131-fa39-452c-89a7-ef23b41fee52', 1]]);
    expect(d.lieux).toHaveLength(3);
    expect(etapesDe(d).map((e) => e.texte)).toEqual(['Réunir ce que la mission demande', "Tout livrer dans l'un des 3 lieux"]);
  });

  it('suit les achats, les cases cochées et les livraisons', () => {
    const d = cat.de(FAIM)!;
    const suivi = { objectifs: [objectif(0), objectif(1)], achats: [{ objet: SMOOTHIE, quantite: 2 }] };
    let l = lignesDemandes(d, suivi);
    expect(l.map((x) => x.etat)).toEqual(['reuni', 'a_trouver']);
    expect(l[0]).toMatchObject({ achetes: 2, annonce: 'Besoin de 0/1 n°0' });
    expect(etapeEnCours(d, l)).toBe(0);
    // La main du joueur l'emporte sur l'achat, dans les deux sens.
    expect(lignesDemandes(d, suivi, { 0: false, 1: true }).map((x) => x.etat)).toEqual(['a_trouver', 'reuni']);
    l = lignesDemandes(d, { ...suivi, objectifs: [objectif(0, true), objectif(1)] }, { 0: false, 1: true });
    expect(l.map((x) => x.etat)).toEqual(['livre', 'reuni']);
    expect(etapeEnCours(d, l)).toBe(1);
  });

  it('ne relie pas les objectifs aux demandes quand leur nombre diffère', () => {
    expect(lignesDemandes(cat.de(FAIM)!, { objectifs: [objectif(0, true)], achats: [] }).map((x) => x.etat)).toEqual(['a_trouver', 'a_trouver']);
  });

  it('distingue ce qui attend au départ de ce qu’il faut trouver', () => {
    const transport = paquet.deroules.find((d) => d.a_charger && d.demandes)!;
    expect(etapesDe(transport).map((e) => e.genre)).toEqual(expect.arrayContaining(['charger', 'livrer']));
    expect(etapesDe(transport).some((e) => e.genre === 'reunir')).toBe(false);
  });

  it('dit chaque étape en français', () => {
    for (const d of paquet.deroules) {
      const e = etapesDe(d);
      expect(e.length, JSON.stringify(d)).toBeGreaterThan(0);
      for (const x of e) expect(x.texte).not.toMatch(/_|undefined/);
    }
    const inconnues = paquet.deroules.filter((d) => etapesDe(d).some((x) => /propres à cette mission/.test(x.texte)));
    expect(inconnues.length / paquet.deroules.length).toBeLessThan(0.03);
  });

  it('cherche par titre, par objet demandé, en français ou en anglais', () => {
    const ids = (q: string) => cat.chercher(q).map((m) => cat.de(m.id)).includes(cat.de(FAIM));
    for (const q of ['very hungry', 'smoothie', 'glace legere', 'berry blend']) expect(ids(q), q).toBe(true);
    expect(cat.chercher('zzzz')).toEqual([]);
    expect(cat.chercher('', 'Collecte').every((m) => m.genre === 'Collecte')).toBe(true);
    expect(cat.missions.length).toBeGreaterThan(500);
  });

  it('nettoie les titres et dit les choix', () => {
    expect(titreMission({ titre: '… Rank - Direct … Cargo Haul' })).toBe('Rank - Direct … Cargo Haul');
    expect(titreMission({ titre: '…' })).toBeNull();
    expect(direDemande({ au_choix: [[{ nom: 'Iron', nom_fr: 'Fer', scu: 2 }], [{ nom: 'Quartz', scu: 2 }]] })).toBe('2 SCU de Fer ou 2 SCU de Quartz');
  });
});
