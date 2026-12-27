import { describe, expect, it } from 'vitest';
import { verifierDepart, type EtatDirect } from '@copilote/domaine';
import { COMMANDES, duree, enLettres, heure, montant, pourCent, repondre } from '../src/index';

const autour = { maintenant: new Date(2026, 11, 27, 18, 5).getTime(), minuteurs: [], phrases: 'courtes' as const };
const etat = (p: object = {}) => ({ contexte: 'pilote', menuOuvert: false, contrats: [], ...p }) as unknown as EtatDirect;
const vaisseau = (p: object = {}) => ({ classe: 'X', coque: 1, boucliers: { niveau: 1, faces: [1] }, energie: { centrales: true, moteurs: true, armes: true, supportVie: true, generateursBoucliers: true, emetteursBoucliers: true }, portes: { ouvertes: false, verrouillees: false }, ...p });

describe('nombres en toutes lettres', () => {
  it.each([[0, 'zéro'], [21, 'vingt et un'], [71, 'soixante et onze'], [80, 'quatre-vingts'], [81, 'quatre-vingt-un'], [91, 'quatre-vingt-onze'], [200, 'deux cents'], [201, 'deux cent un'], [1000, 'mille'], [80_000, 'quatre-vingt mille'], [45_300, 'quarante-cinq mille trois cents'], [2_000_001, 'deux millions un'], [-5, 'moins cinq']])('%d', (n, t) => expect(enLettres(n)).toBe(t));
  it('montant, durée, heure', () => {
    expect(montant(1_234_567)).toBe('un million deux cent trente mille');
    expect(pourCent(0.8)).toBe('quatre-vingts pour cent');
    expect(duree(95)).toBe('une minute trente-cinq');
    expect(duree(3700)).toBe('une heure et une minute');
    expect(heure(new Date(2026, 0, 1, 0, 0))).toBe('minuit');
  });
});

describe('réponses', () => {
  it('chaque question a une réponse, même sans aucune donnée', () => {
    for (const c of COMMANDES.filter((x) => x.genre === 'question')) {
      expect(repondre(c.id, etat(), autour).length, c.id).toBeGreaterThan(5);
      expect(repondre(c.id, etat({ contexte: null }), autour), c.id).toMatch(/heure|minuteur|jeu/);
    }
  });
  it('au volant d\'un véhicule muet, dit pourquoi il ne sait pas', () => {
    const roc = etat({ vaisseau: null, vol: null, vehiculeSol: { nom: 'Greycat ROC' } });
    for (const q of ['vaisseau', 'carburant', 'depart']) expect(repondre(q, roc, autour), q).toBe('Tu es à bord : Greycat ROC. Le jeu ne transmet pas son état.');
    expect(repondre('carburant', etat({ vaisseau: null, vol: null }), autour)).toBe('Tu n\'es pas dans un vaisseau.');
  });
  it('heure et minuteurs marchent hors du jeu', () => {
    expect(repondre('heure', etat({ contexte: null }), autour)).toBe('Il est dix-huit heures cinq.');
    expect(repondre('minuteurs', etat({ contexte: null }), { ...autour, minuteurs: [{ nom: 'Raffinage', fin: autour.maintenant + 600_000 }] })).toBe('Raffinage, encore dix minutes.');
  });
  it('liste de départ : dit ce qui cloche et la phrase qui le règle, sans rien lancer', () => {
    const e = etat({ vaisseau: vaisseau({ energie: { ...vaisseau().energie, moteurs: false } }), vol: { hydrogene: 0.3, quantumCarburant: 1 } });
    expect(repondre('depart', e, autour)).toBe('À voir : moteurs éteints et hydrogène à trente pour cent. Tu peux dire : allume les moteurs.');
    expect(repondre('depart', etat({ vaisseau: vaisseau(), vol: { hydrogene: 1, quantumCarburant: 1 } }), autour)).toMatch(/^Tout est bon/);
  });
  it('hydrogène inconnu, moteurs coupés : le dit, sans parler de réservoir vide', () => {
    const v = vaisseau({ energie: { ...vaisseau().energie, moteurs: false } });
    const e = etat({ vaisseau: v, vol: { hydrogene: null, quantumCarburant: 1 } });
    expect(repondre('carburant', e, autour)).toBe('Hydrogène inconnu tant que les moteurs sont coupés, quantique cent pour cent.');
    expect(repondre('depart', e, autour)).toBe('À voir : moteurs éteints. Tu peux dire : allume les moteurs.');
    expect(repondre('vaisseau', e, autour)).not.toMatch(/hydrogène/i);
  });
  it('sans donnée du jeu, un point de la liste reste inconnu', () => {
    expect(verifierDepart(etat({ vaisseau: { classe: 'X' } })).every((p) => p.bon === null)).toBe(true);
  });
  it('un objectif perd ses balises', () => {
    expect(repondre('mission', etat({ mission: { titre: 'Livraison', objectif: '<EM4>va à Lorville</EM4>', faits: 1, total: 3 } }), autour)).toBe('Va à Lorville.');
  });
});
