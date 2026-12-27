import { describe, expect, it } from 'vitest';
import { lireConstruction, nomCanal, nomVersion, phraseMaj, resumer, type Construction } from '../src/lib/version';

const publiee: Construction = { canal: 'publiee', numero: null, commit: '01a49c8', date: '2026-12-23T19:07:00Z' };
const essai: Construction = { canal: 'essai', numero: 149, commit: 'e68dd37', date: '2026-12-23T19:32:00Z' };

describe('la construction écrite à la compilation', () => {
  it('garde le canal, le numéro d\'essai et le début du commit', () => {
    expect(lireConstruction({ canal: 'essai', numero: 149, commit: 'e68dd37c0ffee', date: '2026-12-23T19:32:00Z' })).toEqual(essai);
  });
  it('donne une compilation à la main quand rien n\'est écrit ou que la valeur étonne', () => {
    expect(lireConstruction(null)).toEqual({ canal: 'local', numero: null, commit: null, date: null });
    expect(lireConstruction({ canal: 'autre', numero: 'x', commit: '<script>', date: 'hier' })).toEqual({ canal: 'local', numero: null, commit: null, date: null });
  });
  it('se nomme en clair', () => {
    expect(nomCanal(publiee)).toBe('Version publiée');
    expect(nomCanal(essai)).toBe("Version d'essai n° 149");
    expect(nomCanal({ ...essai, numero: null })).toBe("Version d'essai");
    expect(nomCanal(lireConstruction(null))).toBe('Compilée à la main');
  });
});

describe('le numéro montré dans le menu', () => {
  it('dit « à jour » pour une version publiée vérifiée', () => {
    expect(resumer('0.11.0', publiee, { genre: 'a_jour', vuLe: 0 })).toMatchObject({ numero: 'v0.11.0', mot: 'à jour', ton: 'ok' });
  });
  it('ne dit rien de plus tant que la vérification n\'a pas répondu', () => {
    expect(resumer('0.11.0', publiee, { genre: 'inconnu' }).mot).toBe('');
    expect(resumer('0.11.0', publiee, { genre: 'injoignable' }).mot).toBe('');
  });
  it('nomme l\'installeur d\'essai par son numéro', () => {
    expect(resumer('0.11.1', essai, { genre: 'a_jour', vuLe: 0 })).toMatchObject({ numero: 'v0.11.1', mot: 'essai 149', ton: 'attention' });
  });
  it('garde le menu court avec un numéro de test', () => {
    expect(resumer('0.13.0-essai.310', { ...essai, numero: 310 }, { genre: 'a_jour', vuLe: 0 })).toMatchObject({ numero: 'v0.13.0', mot: 'essai 310' });
    expect(nomVersion('0.13.0-essai.310')).toBe('0.13.0, essai 310');
    expect(nomVersion('0.12.0')).toBe('0.12.0');
  });
  it('fait passer une mise à jour disponible avant le reste', () => {
    const r = resumer('0.11.1', essai, { genre: 'disponible', version: '0.12.0' });
    expect(r).toMatchObject({ mot: 'mise à jour', ton: 'accent' });
    expect(r.phrase).toContain('0.12.0');
  });
  it('reste lisible sans numéro de version', () => {
    expect(resumer('', publiee, { genre: 'inconnu' }).numero).toBe('v ?');
  });
});

describe('la phrase de Paramètres', () => {
  it('ne promet pas « dernière version » à un essai', () => {
    expect(phraseMaj(publiee, { genre: 'a_jour', vuLe: 0 })).toBe('Tu as la dernière version publiée.');
    expect(phraseMaj(essai, { genre: 'a_jour', vuLe: 0 })).toBe('Aucune version plus récente que celle-ci.');
  });
  it('dit quand GitHub ne répond pas', () => {
    expect(phraseMaj(publiee, { genre: 'injoignable' })).toMatch(/Vérification impossible/);
  });
});
