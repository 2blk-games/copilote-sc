import { describe, expect, it } from 'vitest';
import { avisVersion, comparer, lisible, numeros, OUTILS_SUIVIS } from '../src/lancement/versions';

const JOUR = 86_400_000, MAINTENANT = Date.parse('2026-12-27T12:00:00Z');
const gremlin = (etiquette: string, jours = 41) => ({ outil: 'gremlin', etiquette, publieeLe: new Date(MAINTENANT - jours * JOUR).toISOString() });

describe('numéros de version', () => {
  it('lit les étiquettes des deux outils, et refuse le reste', () => {
    expect(numeros('Release_16.2')).toEqual([16, 2]);
    expect(numeros('v1.5.230.0')).toEqual([1, 5, 230, 0]);
    for (const x of ['Nightly', 'Release_14_pre1', 'Release_13.3_debug', '', null, undefined]) expect(numeros(x)).toBeNull();
  });
  it('compare des nombres, pas du texte, et ignore les zéros de la fin', () => {
    expect(comparer([16, 2], [16, 2, 0])).toBe(0);
    expect(comparer([1, 5, 230], [1, 5, 99])).toBeGreaterThan(0);
    expect(comparer([9, 2], [16])).toBeLessThan(0);
    expect(lisible([16, 0, 0])).toBe('16');
    expect(lisible([10])).toBe('10');
    expect(lisible([1, 5, 230, 0])).toBe('1.5.230');
  });
});

describe('avis sur la version', () => {
  it('de la R15 à la 16.2 : dit ce que chaque version sautée apporte et ce qui change', () => {
    const a = avisVersion('gremlin', '15.0.0', gremlin('Release_16.2'), MAINTENANT);
    expect(a).toMatchObject({ etat: 'nouvelle', installee: '15', derniere: '16.2' });
    expect(a.phrase).toContain('vaut le coup');
    expect(a.apporte).toHaveLength(4);
    expect(a.attention).toHaveLength(1);
  });
  it('se tait quand tout est à jour, même en avance', () => {
    expect(avisVersion('gremlin', '16.2.0', gremlin('Release_16.2'), MAINTENANT).etat).toBe('a_jour');
    expect(avisVersion('hidhide', '1.7.346.0', { outil: 'hidhide', etiquette: 'v1.5.230.0', publieeLe: '2024-05-12T00:00:00Z' }, MAINTENANT).etat).toBe('a_jour');
  });
  it('conseille d\'attendre une version sortie depuis peu', () => {
    expect(avisVersion('gremlin', '15.0.0', gremlin('Release_16.2', 3), MAINTENANT).etat).toBe('recente');
  });
  it('ne recommande pas une version qu\'il ne connaît pas', () => {
    const a = avisVersion('gremlin', '16.2.0', gremlin('Release_17'), MAINTENANT);
    expect(a.etat).toBe('nouvelle');
    expect(a.phrase).not.toContain('vaut le coup');
    expect(a.apporte).toEqual([]);
  });
  it('n\'invente rien quand un numéro manque', () => {
    expect(avisVersion('gremlin', null, gremlin('Release_16.2'), MAINTENANT)).toMatchObject({ etat: 'installee_inconnue', installee: null });
    expect(avisVersion('gremlin', '15.0.0', undefined, MAINTENANT).etat).toBe('non_verifie');
    expect(avisVersion('gremlin', '15.0.0', gremlin('Nightly'), MAINTENANT).etat).toBe('non_verifie');
  });
  it('les versions connues sont rangées de la plus ancienne à la plus récente', () => {
    for (const o of [OUTILS_SUIVIS.gremlin, OUTILS_SUIVIS.hidhide]) {
      const n = o.versions.map((v) => numeros(v.version)!);
      expect(n.slice(1).every((x, i) => comparer(x, n[i]) > 0)).toBe(true);
    }
  });
});
