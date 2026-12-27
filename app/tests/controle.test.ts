import { describe, expect, it } from 'vitest';
import type { FaitsControle, InfoDossierJeu } from '../src/lib/api';
import { annoncer, bilan, controler, nouvelleVersion, phraseBilan, type Releve } from '../src/lib/controle';

const T = 1_800_000_000_000, AVANT = '5.0.205.33738', APRES = '5.0.205.51942';
const RIEN = { connectee: false, enJeuLe: null, solde: false, lieu: false, vaisseau: false, vol: false, pied: false, actions: null };
const TOUT = { connectee: true, enJeuLe: T - 600_000, solde: true, lieu: true, vaisseau: true, vol: true, pied: true, actions: ['v_lights', 'v_autre'] };
const LIGNES: [string, number][] = [['entree_univers', 1], ['contrat_accepte', 1], ['quantum_route', 2], ['armure_portee', 6]];
const faits = (p: Partial<FaitsControle> = {}): FaitsControle => ({
  installe: { version: APRES, patch: '5.0.0', construit: null }, installationEnCours: false, precedente: AVANT, joueLe: null,
  preuves: RIEN, vus: [], avant: ['entree_univers', 'contrat_accepte', 'quantum_route', 'armure_portee'], fiches: null, comparable: false, ...p,
});
const INFO: InfoDossierJeu = { valide: true, gameLog: true, version: '5.0.0', sauvegardes: 1, motDePasseTrouve: true, telemetrieUserCfg: true, actionsAutorisees: true };
const releve = (f: Partial<FaitsControle> = {}, p: Partial<Releve> = {}): Releve => ({
  faits: faits(f), info: INFO, telemetrieVoulue: true, connexion: 'deconnectee', traduction: null, commandes: { lues: true, problemes: 0 }, visage: null, aRemesurer: null,
  actionsConnues: ['v_lights', 'v_autre'], actionsUtiles: ['v_lights'], nomAction: (id) => id, fiches: { patch: '5.0.0', verifiees: [AVANT, APRES] }, maintenant: T, ...p,
});
const statuts = (r: Releve) => Object.fromEntries(controler(r).map((p) => [p.id, p.statut]));
const enJeu = (preuves: Partial<typeof TOUT> = {}, vus = LIGNES) => ({ joueLe: T - 700_000, preuves: { ...TOUT, ...preuves }, vus });

describe('contrôle après une mise à jour du jeu', () => {
  it('voit un correctif du même patch, et rien sans partie d\'avant', () => {
    expect(nouvelleVersion(faits())).toBe(true);
    expect(nouvelleVersion(faits({ precedente: null }))).toBe(false);
    expect(nouvelleVersion(null)).toBe(false);
  });
  it('avant la première partie, rien n\'est déclaré cassé', () => {
    const points = controler(releve()), b = bilan(points);
    expect(b.casses).toEqual([]);
    expect(statuts(releve())).toMatchObject({ jeu: 'ok', lien: 'ok', commandes: 'ok', fiches: 'ok', journal: 'attente', telemetrie: 'attente', actions: 'attente', missions: 'attente' });
    expect(phraseBilan(b)).toBe('4 points vérifiés sur 11, 7 se vérifient en jouant.');
    expect(annoncer(faits(), points)).toMatchObject({ cle: `${APRES}|installe`, titre: 'Star Citizen a été mis à jour' });
  });
  it('se tait pendant l\'installation', () => {
    const r = releve({ installationEnCours: true });
    expect(statuts(r).jeu).toBe('attente');
    expect(annoncer(r.faits, controler(r))).toBeNull();
  });
  it('dit quand tout répond', () => {
    const r = releve(enJeu(), { connexion: 'connectee' });
    expect(controler(r).filter((p) => p.statut !== 'ok')).toEqual([]);
    expect(annoncer(r.faits, controler(r))).toMatchObject({ cle: `${APRES}|fini`, ton: 'ok' });
  });
  it('attend de nouvelles mesures de performances, si le joueur en avait', () => {
    expect(statuts(releve()).performances).toBeUndefined();
    expect(statuts(releve({}, { aRemesurer: true })).performances).toBe('attente');
    expect(statuts(releve({}, { aRemesurer: false })).performances).toBe('ok');
  });
  it('laisse trois minutes au jeu avant de parler de panne', () => {
    const debut = releve(enJeu({ enJeuLe: T - 60_000, solde: false, actions: null as never }));
    expect(statuts(debut)).toMatchObject({ telemetrie: 'attente', actions: 'attente' });
    const plusTard = releve(enJeu({ solde: false, actions: null as never }));
    expect(statuts(plusTard)).toMatchObject({ telemetrie: 'casse', actions: 'casse' });
    expect(annoncer(plusTard.faits, controler(plusTard))?.texte).toContain('le solde');
  });
  it('distingue un bouton du Copilote perdu d\'une action sans bouton', () => {
    expect(statuts(releve(enJeu({ actions: ['v_autre'] }))).actions).toBe('casse');
    expect(statuts(releve(enJeu({ actions: ['v_lights'] }))).actions).toBe('attention');
    expect(statuts(releve(enJeu({ actions: ['v_lights', 'v_autre', 'v_neuve'] }))).actions).toBe('ok');
  });
  it('ne parle de panne du journal que si la télémétrie prouve la partie', () => {
    expect(statuts(releve(enJeu({}, [['version_jeu', 1]]))).journal).toBe('casse');
    expect(statuts(releve({ joueLe: T - 700_000, vus: [['version_jeu', 1]] })).journal).toBe('attente');
    // Copilote fermé pendant la partie : le journal est relu après coup, la télémétrie n'a rien.
    expect(statuts(releve({ joueLe: T - 700_000, vus: LIGNES }))).toMatchObject({ journal: 'ok', telemetrie: 'attention', missions: 'ok' });
  });
  it('signale ce que la mise à jour a remis à zéro et les fiches à comparer', () => {
    const r = releve({}, { info: { ...INFO, telemetrieUserCfg: false, motDePasseTrouve: false }, commandes: { lues: false, problemes: 0 }, fiches: { patch: '5.0.0', verifiees: [AVANT] } });
    expect(statuts(r)).toMatchObject({ lien: 'casse', commandes: 'casse', fiches: 'attention' });
    const p = releve({ installe: { version: '5.1.0.1', patch: '5.1.0', construit: null } });
    expect(controler(p).find((x) => x.id === 'fiches')).toMatchObject({ statut: 'attention', resume: 'Encore celles de la 5.0.0' });
  });
  it('compare les fiches quand le PC le peut', () => {
    const avec = (differents: string[]) => controler(releve({ fiches: { differents } }, { fiches: { patch: '5.0.0', verifiees: [AVANT] } })).find((p) => p.id === 'fiches');
    expect(avec([])?.statut).toBe('ok');
    expect(avec(['Data/Localization/english/global.ini'])).toMatchObject({ statut: 'attention' });
    expect(avec(['Data/Localization/english/global.ini'])?.detail).toContain('textes anglais');
  });
  it('ne contrôle pas ce que le joueur n\'utilise pas', () => {
    const ids = controler(releve({}, { commandes: null, telemetrieVoulue: false })).map((p) => p.id);
    expect(ids).not.toContain('commandes');
    expect(ids).not.toContain('telemetrie');
    expect(ids).not.toContain('visage');
  });
});
