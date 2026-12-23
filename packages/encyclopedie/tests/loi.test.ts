// La loi du jeu sur le paquet du patch.
import { describe, expect, it } from 'vitest';
import { juridictionDuLieu, listeInfractions, loiLocale, statutMarchandise, type PaquetLoi } from '../src/loi';
import paquetJson from '../../../donnees/patchs/5.0.0/loi.json';

const paquet = paquetJson as unknown as PaquetLoi;

describe('loi du patch 5.0.0', () => {
  it('Hurston hérite des interdits de l\'UEE et écrit ses trois classes de substances', () => {
    const loi = loiLocale(paquet, 'hurstondynamics')!;
    expect(loi.chaine.map((j) => j.id)).toEqual(['hurstondynamics', 'uee']);
    expect(loi.interdits.map((m) => m.nom)).toContain('Osoian Hides');
    expect(loi.controles.map((c) => c.classe)).toEqual(['A', 'B', 'C']);
    expect(loi.controles[0].marchandises.map((m) => m.nom)).toContain('WiDoW');
    expect(loi.controles[0].max_scu).toBe(0.125);
    // Hurston n'écrit pas de fourrière : celle de l'UEE s'applique.
    expect(loi.fourriere.length).toBeGreaterThan(0);
    expect(loi.fourriere.every((f) => f.amende_uec > 0 && f.duree_s > 0)).toBe(true);
  });
  it('microTech interdit plus que Hurston', () => {
    const mt = loiLocale(paquet, 'microtech')!.interdits.map((m) => m.nom);
    const hu = loiLocale(paquet, 'hurstondynamics')!.interdits.map((m) => m.nom);
    expect(mt.length).toBeGreaterThan(hu.length);
    expect(mt).toContain('HLX99 Hyperprocessors');
    expect(hu).not.toContain('HLX99 Hyperprocessors');
  });
  it('une juridiction sans parent n\'hérite de rien', () => {
    const loi = loiLocale(paquet, 'roughandready')!;
    expect(loi.chaine).toHaveLength(1);
    expect(loi.interdits).toEqual([]);
    expect(loiLocale(paquet, 'inconnue')).toBeNull();
  });
  it('devine la juridiction d\'un lieu de Stanton, pas ailleurs', () => {
    expect(juridictionDuLieu(paquet, ['Stanton', 'Hurston', 'Lorville'])).toBe('hurstondynamics');
    expect(juridictionDuLieu(paquet, ['Stanton', 'microTech', 'New Babbage'])).toBe('microtech');
    expect(juridictionDuLieu(paquet, ['Stanton', 'ArcCorp', 'Area18'])).toBe('arccorp');
    expect(juridictionDuLieu(paquet, ['Stanton', 'Crusader', 'Orison'])).toBe('crusaderindustries');
    expect(juridictionDuLieu(paquet, ['Stanton'])).toBe('uee');
    expect(juridictionDuLieu(paquet, ['Pyro', 'Bloom'])).toBeNull();
    expect(juridictionDuLieu(paquet, [])).toBeNull();
  });
  it('dit où une marchandise pose problème', () => {
    const maze = statutMarchandise(paquet, 'maze');
    expect(maze.some((s) => s.juridiction.id === 'hurstondynamics' && s.statut === 'controlee')).toBe(true);
    expect(maze.some((s) => s.juridiction.id === 'roughandready')).toBe(false);
    expect(statutMarchandise(paquet, 'Osoian Hides').every((s) => s.statut === 'interdite')).toBe(true);
    expect(statutMarchandise(paquet, 'Quartz')).toEqual([]);
  });
  it('liste les infractions, crimes d\'abord, sans texte de remplissage', () => {
    const liste = listeInfractions(paquet);
    expect(liste.length).toBeGreaterThan(30);
    expect(liste[0].crime).toBe(true);
    expect(new Set(liste.map((i) => i.nom)).size).toBe(liste.length);
    for (const i of liste) expect(`${i.nom} ${i.nom_fr ?? ''}`, i.id).not.toMatch(/PLACEHOLDER|TRANSLATION NOT FOUND|^@/);
    expect(paquet.infractions.murder.merites).toBeGreaterThan(0);
  });
});
