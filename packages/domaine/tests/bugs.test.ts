import { describe, expect, it } from 'vitest';
import brut from '../../../donnees/patchs/5.0.0/bugs-connus.json';
import carte from '../../../donnees/patchs/5.0.0/carte.json';
import equipement from '../../../donnees/patchs/5.0.0/equipement.json';
import { ETAT_VIDE, type EtatDirect } from '../src/etat';
import { bugsAPrevenir, bugsPour, concerne, debute, lirePaquetBugs, type PaquetBugs } from '../src/bugs';

const p = brut as unknown as PaquetBugs;
const bug = (id: string) => p.bugs.find((b) => b.id === id)!;
const etat = (x: Partial<EtatDirect> = {}): EtatDirect => ({ ...structuredClone(ETAT_VIDE), ...x });
const aBord = (classe: string) => etat({ vaisseau: { nom: '', classe, constructeur: '', coque: 1, boucliers: null, energie: null, modeMaitre: null, lumieres: false, portes: null } });
const a = (...chemin: string[]) => etat({ lieu: { chemin, juridiction: null, armistice: false, crimeStat: 0, source: 'telemetrie' } });
const contrat = (titre: string) => etat({ contrats: [{ missionId: 'm', contratId: null, titre, donneur: null, objectif: null, objectifs: [], reperes: [], achats: [] }] });

describe('paquet des bugs connus', () => {
  it('passe le même contrôle que la liste relue en ligne', () => {
    expect(lirePaquetBugs(structuredClone(brut), '5.0.0')).not.toBeNull();
  });
  it('ne nomme que des vaisseaux et des lieux du jeu', () => {
    for (const b of p.bugs) {
      for (const v of b.quand?.vaisseaux ?? []) expect(equipement.vaisseaux.some((x) => debute(x.id, v)), v).toBe(true);
      for (const l of b.quand?.lieux ?? []) expect(carte.lieux.some((x) => x.nom.includes(l)), l).toBe(true);
    }
  });
  it('a une phrase courte pour tout ce dont il prévient', () => {
    for (const b of p.bugs.filter((x) => x.prevenir)) { expect(b.court, b.id).toBeTruthy(); expect(b.quand, b.id).toBeTruthy(); }
  });
});

describe('au bon moment', () => {
  it('suit le vaisseau, sans confondre deux modèles', () => {
    expect(concerne(bug('incendie-refroidissement'), { etat: aBord('DRAK_Corsair_Exec_Military') })).toBe(true);
    expect(concerne(bug('incendie-refroidissement'), { etat: aBord('DRAK_Cutter') })).toBe(false);
    expect(concerne(bug('boucliers-idris'), { etat: aBord('AEGS_Idris_M') })).toBe(false);
    expect(concerne(bug('interdiction-inerte'), { etat: etat() })).toBe(false);
  });
  it('suit le lieu', () => {
    expect(bugsAPrevenir(p, { etat: a('Stanton', 'Hurston', 'Lorville') }).map((b) => b.id)).toEqual(['tram-lorville']);
    expect(bugsAPrevenir(p, { etat: a('Stanton', 'Hurston') })).toEqual([]);
  });
  it('suit la mission, en anglais ou dans la langue installée', () => {
    const b = bug('raid-orison');
    expect(concerne(b, { etat: contrat('Repel Raid on Orison (Crusader Security)') })).toBe(true);
    expect(concerne(b, { etat: contrat('Repousser le raid sur Orison') })).toBe(false);
    expect(concerne(b, { etat: contrat('Repousser le raid sur Orison'), textes: { [b.quand!.missions!.cles![0]]: 'Repousser le raid sur Orison' } })).toBe(true);
    expect(concerne(b, { etat: contrat('Livraison') })).toBe(false);
  });
  it('se tait quand le bug est masqué ou corrigé', () => {
    const s = { etat: a('Stanton', 'Hurston', 'Lorville') };
    expect(bugsAPrevenir(p, s, ['tram-lorville'])).toEqual([]);
    expect(concerne({ ...bug('tram-lorville'), corrige_le: '2027-01-02' }, s)).toBe(false);
  });
  it('montre sur un écran l’actuel, puis le général, jamais ce qui concerne un autre vaisseau', () => {
    const r = bugsPour(p, 'hangar', { etat: aBord('DRAK_Cutter') });
    expect(r.actuels.map((b) => b.id)).toContain('incendie-quantique');
    expect(r.autres.every((b) => !b.quand)).toBe(true);
    expect(r.autres.length).toBeGreaterThan(0);
  });
});

describe('liste relue en ligne', () => {
  const avec = (x: Record<string, unknown>) => lirePaquetBugs({ ...structuredClone(brut), ...x }, '5.0.0');
  it('est refusée si elle sort du cadre', () => {
    expect(lirePaquetBugs(structuredClone(brut), '5.1.0')).toBeNull();
    expect(lirePaquetBugs(null, '5.0.0')).toBeNull();
    expect(avec({ url: 'https://exemple.test/' })).toBeNull();
    expect(avec({ bugs: [] })).toBeNull();
    expect(avec({ lu_le: 'hier' })).toBeNull();
    expect(avec({ bugs: [{ ...p.bugs[0], titre: 3 }] })).toBeNull();
    expect(avec({ bugs: [p.bugs[0], p.bugs[0]] })).toBeNull();
    expect(avec({ bugs: [{ ...p.bugs[0], quand: { missions: { titres: 'x' } } }] })).toBeNull();
  });
});
