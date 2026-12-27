// Le HUD sur le jeu : quand il se montre, ses lignes en plus, la durée d'une alerte.
import { describe, expect, it } from 'vitest';
import { creerMinuteur } from '@copilote/session';
import type { EtatDirect } from '@copilote/domaine';
import { DUREE_ALERTE_HUD_MS, DUREE_POSE_HUD_MS, hudVisible, ligneDepart, ligneSol, lignesHud, suiviAlertes } from '../src/lib/hud';

describe('HUD', () => {
  it('ne se montre qu’en partie', () => {
    expect(hudVisible({ contexte: 'pilote', menuOuvert: false })).toBe(true);
    expect(hudVisible({ contexte: 'pilote', menuOuvert: true })).toBe(false);
    expect(hudVisible({ contexte: null, menuOuvert: false })).toBe(false);
  });
  it('ajoute le minuteur le plus proche de sa fin et le prochain arrêt', () => {
    const long = creerMinuteur('a', 'raffinage', 'Quantainium', 'ARC-L1', 5400, 0);
    const court = creerMinuteur('b', 'vaisseau', '', 'New Babbage', 300, 0);
    expect(lignesHud([long, court], 'Port Tressler', 60_000)).toEqual([
      { cle: 'Minuteur', valeur: '4 min', texte: 'New Babbage' },
      { cle: 'Arrêt', texte: 'Port Tressler' },
    ]);
    expect(lignesHud([long, court], null, 400_000)).toEqual([{ cle: 'Minuteur', valeur: '1 h 23', texte: 'Quantainium' }]);
    expect(lignesHud([court], null, 400_000)).toEqual([]);
  });
  it('montre l’étape à viser du trajet, à la place du prochain arrêt', () => {
    const etape = { nom: 'Porte de Nyx', titre: 'Nyx Gateway', systeme: 'stanton' as const, km: 1, noms: [], autour: [], puis: 'Nyx' };
    expect(lignesHud([], 'Port Tressler', 0, { etape, phase: 'viser' })).toEqual([{ cle: 'À viser', texte: 'Porte de Nyx' }]);
    expect(lignesHud([], null, 0, { etape, phase: 'portail' })).toEqual([{ cle: 'Portail', texte: 'à traverser vers Nyx' }]);
    expect(lignesHud([], 'Port Tressler', 0, { etape, phase: 'regle' })).toEqual([{ cle: 'Arrêt', texte: 'Port Tressler' }]);
  });
  it('montre une alerte quand elle se déclenche, puis rend la place', () => {
    const suivre = suiviAlertes([{ id: 'coque', phrase: 'Coque critique', condition: (e: { coque: number }) => e.coque < 0.25 }]);
    expect(suivre({ coque: 0.9 }, true, 0)).toBeNull();
    expect(suivre({ coque: 0.2 }, true, 1000)).toBe('Coque critique');
    expect(suivre({ coque: 0.2 }, true, 1000 + DUREE_ALERTE_HUD_MS - 1)).toBe('Coque critique');
    expect(suivre({ coque: 0.2 }, true, 1000 + DUREE_ALERTE_HUD_MS)).toBeNull();
    // Toujours basse : pas de nouvelle alerte tant qu'elle n'est pas remontée.
    expect(suivre({ coque: 0.1 }, true, 60_000)).toBeNull();
    expect(suivre({ coque: 0.9 }, true, 61_000)).toBeNull();
    expect(suivre({ coque: 0.2 }, true, 62_000)).toBe('Coque critique');
    // Hors partie, rien ne se déclenche.
    expect(suiviAlertes([{ id: 'x', phrase: 'X', condition: () => true }])({}, false, 0)).toBeNull();
  });

  it('montre la hauteur en se posant, puis la douceur du posé un instant', () => {
    const e = (vol: object, x: object = {}) => ({ contexte: 'pilote', operateur: 'vol', vol: { vitesseMs: 8, atterri: false, train: 'sorti', ...vol }, approche: { hauteurM: 47.4, descenteMs: 3.4, reposConnu: true }, dernierPose: null, ...x }) as unknown as EtatDirect;
    expect(ligneSol(e({}), 0)).toEqual({ cle: 'Sol', valeur: '47\u00a0m', texte: 'descend à 3,4\u00a0m/s' });
    expect(ligneSol(e({ train: 'rentre' }), 0)?.texte).toBe('descend à 3,4\u00a0m/s, train rentré');
    expect(ligneSol(e({ train: 'rentre', vitesseMs: 200 }), 0)).toBeNull();
    const pose = e({ atterri: true }, { approche: null, dernierPose: { le: 1000, descenteMs: 0.8, deriveMs: 0, rebonds: 0, coquePerdue: 0 } });
    expect(ligneSol(pose, 3000)).toEqual({ cle: 'Posé', valeur: '0,8\u00a0m/s', texte: 'en douceur' });
    expect(ligneSol(pose, 1000 + DUREE_POSE_HUD_MS)).toBeNull();
  });
  it('dit ce qui manque pendant la préparation seulement', () => {
    const p = (bon: boolean | null, souci = '', part?: number) => ({ id: 'portes' as const, nom: '', bon, souci, part });
    expect(ligneDepart([p(true), p(false, 'portes ouvertes'), p(false, 'hydrogène', 0.3)], true)).toEqual({ cle: 'Départ', texte: 'portes ouvertes, hydrogène à 30\u00a0%', long: true });
    expect(ligneDepart([p(true)], true)?.texte).toBe('prêt');
    expect(ligneDepart([p(null)], true)).toBeNull();
    expect(ligneDepart([p(false, 'x')], false)).toBeNull();
  });
});
