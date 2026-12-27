import { describe, expect, it } from 'vitest';
// @ts-expect-error script de la CI, sans types
import { blocages, comparer, completerJournal, dater, defauts, lire, noteBulle, noteEssai, numeroEssai, statut } from '../../outils/versions/nouveautes.mjs';
import { ranger, type Nouveaute } from '../src/lib/nouveautes';

const fiche = (id: string, plus: Partial<Nouveaute> = {}): Nouveaute => ({
  id, titre: `Titre ${id}`, resume: 'Ce que ça change.', etapes: ['Essaie.'], pr: null, idee: null, entre_le: '2026-12-27',
  version_test: null, publie_dans: null, confirme_le: null, corriger: null, ...plus,
});

describe('les fiches du dépôt', () => {
  it('sont toutes bien formées', () => {
    expect(lire().erreurs).toEqual([]);
  });
  it('dit ce qui cloche', () => {
    expect(defauts(fiche('a'), 'a.json')).toEqual([]);
    expect(defauts({ ...fiche('a'), etapes: [], statut: 'en_test' }, 'b.json')).toHaveLength(3);
  });
  it('déduit le statut', () => {
    expect([fiche('a'), fiche('a', { confirme_le: '2026-12-28' }), fiche('a', { corriger: 'Trop fort' })].map(statut)).toEqual(['en_test', 'confirme', 'a_corriger']);
  });
});

describe('le numéro d\'une version de test', () => {
  it('passe au-dessus de la version publique', () => {
    expect(numeroEssai('0.12.0', '0.12.0', 310)).toBe('0.13.0-essai.310');
    expect(numeroEssai('0.12.0', '0.12.1', 310)).toBe('0.13.0-essai.310');
    expect(numeroEssai('0.14.0', '0.12.0', 310)).toBe('0.14.0-essai.310');
    expect(numeroEssai('0.12.0', undefined, 310)).toBe('0.12.0-essai.310');
  });
  it('compare des nombres, pas du texte', () => {
    expect(comparer('0.9.0', '0.12.0')).toBeLessThan(0);
  });
});

describe('le patch note', () => {
  const v = '0.13.0-essai.320';
  const fiches = dater([fiche('ancienne'), fiche('neuve'), fiche('publiee', { publie_dans: '0.12.0' }), fiche('bonne', { confirme_le: '2026-12-28' })], [fiche('ancienne', { version_test: '0.13.0-essai.310' })], v) as Nouveaute[];
  it('retient l\'essai où chaque nouveauté est entrée', () => {
    expect(fiches.map((f) => f.version_test)).toEqual(['0.13.0-essai.310', v, null, v]);
  });
  it('sépare le neuf, ce qui attend et ce qui est confirmé', () => {
    const titres = noteEssai(fiches, v).split('\n').filter((l: string) => /^(##|- )/.test(l)).map((l: string) => l.replace(/ : .*/, ''));
    expect(titres).toEqual([
      '## Nouveau dans cette version de test', '- **Titre neuve**',
      '## Déjà en test, pas encore confirmé', '- **Titre ancienne**',
      '## Déjà publié, jamais confirmé', '- **Titre publiee**',
      '## Confirmé, prêt pour la version publique', '- **Titre bonne**',
    ]);
    expect(noteBulle(fiches, v)).toMatch(/^- Titre neuve\n\nÀ essayer en tout : 3\./);
  });
  it('range pareil dans l\'app', () => {
    const r = ranger(fiches, v);
    expect(r.neuves.map((f) => f.id)).toEqual(['neuve']);
    expect(r.attente.map((f) => f.id)).toEqual(['ancienne', 'publiee']);
    expect(r.confirmees.map((f) => f.id)).toEqual(['bonne']);
  });
});

describe('la publication pour tout le monde', () => {
  it('attend la confirmation, sauf demande expresse', () => {
    const f = [fiche('a', { publie_dans: '0.13.0' }), fiche('vieille', { publie_dans: '0.12.0' })];
    expect(blocages(f, '0.13.0', false)).toEqual(['a : pas confirmée par Nate']);
    expect(blocages(f, '0.13.0', true)).toEqual([]);
    expect(blocages([fiche('oubliee')], '0.13.0', true)).toHaveLength(1);
  });
  it('écrit le journal sans perdre ce qui y était', () => {
    const j = '# Journal\n\n## 0.12.0 · Avant\n\n- vieux\n';
    expect(completerJournal(j, '0.13.0', [fiche('a')])).toBe('# Journal\n\n## 0.13.0\n\n- Titre a : Ce que ça change.\n\n## 0.12.0 · Avant\n\n- vieux\n');
    expect(completerJournal(j, '0.12.0', [fiche('a')])).toBe('# Journal\n\n## 0.12.0 · Avant\n\n- Titre a : Ce que ça change.\n\n- vieux\n');
  });
});
