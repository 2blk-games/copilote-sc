import { describe, expect, it } from 'vitest';
import { ETAT_VIDE } from '@copilote/domaine';
import { evaluerAstres, type PaquetGisements } from '@copilote/minage';
import gisements from '../../donnees/patchs/5.0.0/gisements.json';
import vehicules from '../../donnees/patchs/5.0.0/vehicules_sol.json';
import { ligneAir } from '../src/lib/hud';
import { detailJournal, genreJournal } from '../src/lib/journal';
import { acheteursSol, astreIci, prixSol, recolteIci } from '../src/lib/recolte-sol';
import { vehiculeMuet } from '../src/lib/vehicule-sol';

const ROC = { nom: 'Greycat ROC', classe: 'GRIN_ROC', role: null, minage: true, conduite: true, siege: 'GRIN_ROC_Seat_Driver' };

describe('véhicules au sol', () => {
  it('le paquet connaît le ROC, et chaque véhicule a un siège de conduite', () => {
    expect(vehicules.vehicules.filter((v) => v.minage).map((v) => v.nom).sort()).toEqual(['Argo ATLS GEO', 'Greycat ROC', 'Greycat ROC-DS']);
    expect(vehicules.vehicules.filter((v) => !v.sieges.some((s) => s.conduite))).toEqual([]);
  });
  it('« non transmis » ne se dit que si le jeu n\'envoie rien', () => {
    expect(vehiculeMuet({ vaisseau: null, vehiculeSol: ROC })?.nom).toBe('Greycat ROC');
    expect(vehiculeMuet({ vaisseau: { nom: 'Greycat ROC' } as never, vehiculeSol: ROC })).toBeNull();
    expect(vehiculeMuet(ETAT_VIDE)).toBeNull();
  });
  it('le téléphone reçoit les gemmes de l\'astre où l\'on est', () => {
    const paquet = gisements as unknown as PaquetGisements;
    const astres = evaluerAstres(paquet, 'roc', prixSol(acheteursSol(paquet, null, { zone: 1, gate: false }, 0)), ['stanton', 'pyro']);
    const titre = (a: (typeof astres)[number]) => a.zone.id;
    const ici = astreIci(astres, ['Stanton', astres[0].zone.id.toUpperCase()], titre);
    expect(ici).toBe(astres[0]);
    const r = recolteIci(ici, 'Ici', (id) => id, new Map())!;
    expect(r.gemmes.length).toBe(astres[0].parts.length);
    expect(r.gemmes[0].prix).toBeNull();
    expect(recolteIci(astreIci(astres, [], titre), '', (id) => id, new Map())).toBeNull();
  });
});

it('le HUD ne parle d\'air que quand il en manque', () => {
  const pied = { oxygene: 0.6 } as never;
  const a = { oxygeneS: null, faimMin: null, soifMin: null, combinaison: null };
  expect(ligneAir({ pied, autonomie: a })).toEqual([]);
  expect(ligneAir({ pied, autonomie: null })).toEqual([]);
  expect(ligneAir({ pied, autonomie: { ...a, oxygeneS: 40 } })).toEqual([{ cle: 'Oxygène', texte: 'reste environ 40 s' }]);
  expect(ligneAir({ pied, autonomie: { ...a, combinaison: { depuisMin: 9, resteMin: 1 } } })).toEqual([{ cle: 'Air', texte: 'reste environ 1 min' }]);
  expect(ligneAir({ pied, autonomie: { ...a, combinaison: { depuisMin: 3, resteMin: null } } })).toEqual([]);
});

it('le journal nomme le véhicule, ou montre le siège inconnu', () => {
  expect(genreJournal('vehicule_sol').nom).toBe('Véhicule au sol');
  expect(detailJournal({ genre: 'vehicule_sol', donnees: { nom: 'Greycat ROC', siege: 'x' } } as never)).toBe('Greycat ROC');
  expect(detailJournal({ genre: 'vehicule_sol', donnees: { nom: null, siege: 'ABC_Seat' } } as never)).toContain('non reconnu');
});
