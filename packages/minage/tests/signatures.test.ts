import { describe, expect, it } from 'vitest';
import gisementsBrut from '../../../donnees/patchs/5.0.0/gisements.json';
import brut from '../../../donnees/patchs/5.0.0/signatures.json';
import type { PaquetGisements } from '../src/gisements';
import { familles, lireNombre, lireSignature, valeursAttendues, zonesDuJoueur, type PaquetSignatures } from '../src/signatures';

const p = brut as unknown as PaquetSignatures;
const g = gisementsBrut as unknown as PaquetGisements;
const lire = (v: number, o = {}) => lireSignature(p, v, o);

describe('paquet des signatures 5.0.0', () => {
  it('donne une valeur à chaque minerai de vaisseau du paquet des gisements', () => {
    const avec = new Set(p.signatures.map((s) => s.materiau));
    for (const x of g.gisements.filter((y) => y.mode !== 'cueillette')) expect(avec.has(x.materiau), x.materiau).toBe(true);
  });
  it('a la même valeur au sol et en astéroïde, et aucune valeur partagée par deux minerais', () => {
    const parMateriau = new Map<string, Set<number>>();
    for (const s of p.signatures) parMateriau.set(s.materiau, (parMateriau.get(s.materiau) ?? new Set()).add(s.signature));
    for (const [m, v] of parMateriau) expect(v.size, m).toBe(1);
    const vaisseau = familles(p).filter((f) => f.mode === 'vaisseau');
    expect(new Set(vaisseau.map((f) => f.signature)).size).toBe(vaisseau.length);
  });
  it('a des chances de taille qui font 1', () => {
    for (const f of familles(p)) expect(f.tailles.reduce((a, b) => a + b, 0), f.id).toBeCloseTo(1, 2);
  });
});

describe('lecture du radar', () => {
  it('reconnaît un minerai seul et un groupe', () => {
    const q = familles(p).find((f) => f.id === 'quantainium')!;
    expect(lire(q.signature).pistes[0]).toMatchObject({ roches: 1, ecart: 0, niveau: 'sure', famille: { id: 'quantainium' } });
    expect(lire(q.signature * 2).pistes[0]).toMatchObject({ roches: 2, famille: { id: 'quantainium' } });
  });
  it('retrouve chaque minerai pour chaque taille de groupe que le jeu tire', () => {
    for (const f of familles(p)) for (const v of valeursAttendues(f)) {
      expect(lire(v.valeur).pistes.some((x) => x.famille.id === f.id && x.roches === v.roches), `${f.id} ${v.roches}`).toBe(true);
    }
  });
  it('dit qu’un groupe est entamé quand il a moins de roches que le jeu n’en met', () => {
    const fer = familles(p).find((f) => f.id === 'iron')!;
    expect(lire(fer.signature * 2).pistes[0].taille).toBe('entame');
    expect(lire(fer.signature * 4).pistes[0].taille).toBe('habituel');
  });
  it('propose les plus proches si rien ne tombe juste, et rien si c’est trop loin', () => {
    const q = familles(p).find((f) => f.id === 'quantainium')!;
    const l = lire(q.signature + 1);
    expect(l.juste).toBe(false);
    expect(l.pistes[0]).toMatchObject({ ecart: 1, niveau: 'possible', famille: { id: 'quantainium' } });
    expect(lire(900).pistes).toEqual([]);
  });
  it('réunit les gemmes d’un mode : le nombre n’en dit pas plus', () => {
    const main = familles(p).filter((f) => f.mode === 'main');
    expect(main).toHaveLength(1);
    expect(main[0].materiaux.length).toBeGreaterThan(1);
    expect(lire(main[0].signature * 15, { mode: 'main' }).pistes[0].roches).toBe(15);
  });
  it('signale une épave ou des débris', () => {
    expect(lire(1700).autres.map((a) => a.genre)).toEqual(['epave']);
    expect(lire(2000).autres.map((a) => a.genre)).toContain('debris');
  });
  it('ne donne pas pour sûr ce que le jeu ne place pas là où est le joueur', () => {
    const zones = zonesDuJoueur(g, 'Stanton2b', 'stanton');
    expect(zones).toHaveLength(1);
    for (const f of familles(p).filter((x) => x.mode === 'vaisseau')) {
      const piste = lire(f.signature, { zones }).pistes.find((x) => x.famille.id === f.id)!;
      const present = zones[0].modes.vaisseau!.parts.some((x) => x.materiau === f.id);
      expect(piste.part_pct! > 0).toBe(present);
      if (!present) expect(piste.niveau).not.toBe('sure');
    }
  });
  it('prend les champs d’astéroïdes du système loin d’un astre', () => {
    const z = zonesDuJoueur(g, null, 'nyx');
    expect(z.length).toBeGreaterThan(0);
    expect(z.every((x) => x.genre === 'champ' && x.systeme === 'nyx')).toBe(true);
    expect(zonesDuJoueur(g, null, null)).toEqual([]);
  });
});

describe('saisie', () => {
  it('lit un nombre écrit de plusieurs façons', () => {
    expect(['12680', '12 680', '12.680', '12,680', ' 12\u202f680 '].map(lireNombre)).toEqual([12680, 12680, 12680, 12680, 12680]);
    expect(['', 'abc', '0', '-5'].map(lireNombre)).toEqual([null, null, null, null]);
  });
});
