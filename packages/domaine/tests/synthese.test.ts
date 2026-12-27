import { describe, expect, it } from 'vitest';
import { boucliersCoupes, conseilCopilote, faceFaible, phraseEtat, tonNiveau, ETAT_VIDE, type Alarmes, type EtatDirect, type Vaisseau, type Vol } from '../src';

const CALME: Alarmes = { pwr: 'normal', wpn: 'normal', thr: 'normal', shld: 'normal', cool: 'normal', qdrv: 'normal', radr: 'normal', prox: 'normal', hit: 'normal', misl: 'normal' };
const VAISSEAU: Vaisseau = {
  nom: 'Cutlass Black', classe: 'DRAK_Cutlass_Black', constructeur: 'Drake', coque: 1,
  boucliers: { niveau: 1, faces: [1, 1, 1, 1] }, energie: null, modeMaitre: 'scm', lumieres: false, portes: { ouvertes: false, verrouillees: true },
};
const VOL: Vol = {
  vitesseMs: 180, altitudeM: 4000, altitudeRadarM: 3900, vitesseVerticaleMs: 0, cap: 90, g: 1, gMax: 9, hydrogene: 0.8, quantumCarburant: 0.7,
  boostReserves: 1, boostEngage: false, boostCritique: false, atterri: false, train: 'rentre', decouple: false, croisiere: false,
};
const base = (x: Partial<EtatDirect>): EtatDirect => ({ ...ETAT_VIDE, mode: 'demo', ...x });

describe('niveaux', () => {
  it('rouge sous 30 %, ambre sous 60 %, vert au-dessus', () => {
    expect(tonNiveau(0.29)).toBe('danger');
    expect(tonNiveau(0.3)).toBe('attention');
    expect(tonNiveau(0.6)).toBe('ok');
  });
  it('la face la plus basse porte son adjectif', () => {
    expect(faceFaible({ niveau: 0.6, faces: [0.9, 0.8, 0.7, 0.22] })).toMatchObject({ indice: 3, nom: 'Droite', adjectif: 'droit', part: 0.22 });
  });
  it('une bulle seule n\'a pas de côté', () => {
    expect(faceFaible({ niveau: 0.5, faces: [0.5] })).toMatchObject({ nom: 'Bulle', adjectif: null });
    expect(faceFaible(null)).toBeNull();
  });
});

describe('phrase d\'état', () => {
  it('à pied, la pire blessure est dite, après la santé au plus bas', () => {
    const pied = { sante: 0.6, oxygene: 1, faim: 1, soif: 1, temperatureC: 37, poulsBpm: 80, intoxication: 0, graviteG: 1, exterieurC: 20, radiation: 0, respirable: true };
    const blessures: EtatDirect['blessures'] = [{ partie: 'torse', gravite: 1, vueLe: 0 }, { partie: 'tete', gravite: 3, vueLe: 0 }];
    expect(phraseEtat(base({ contexte: 'pied', pied, blessures }))).toMatchObject({ ton: 'danger', texte: 'blessure grave, va au lit médical' });
    expect(phraseEtat(base({ contexte: 'pied', pied, blessures: blessures.slice(0, 1) }))).toMatchObject({ ton: 'attention', texte: 'blessure légère' });
    expect(phraseEtat(base({ contexte: 'pied', pied: { ...pied, sante: 0.1 }, blessures })).texte).toContain('santé');
  });
  it('un hydrogène que le jeu ne donne pas ne déclenche rien, un réservoir vide oui', () => {
    const e = (hydrogene: number | null) => base({ vaisseau: VAISSEAU, vol: { ...VOL, atterri: true, hydrogene }, alarmes: CALME });
    expect(phraseEtat(e(null))).toMatchObject({ ton: 'ok', mot: 'Nominal' });
    expect(conseilCopilote({ ...e(null) })).toMatchObject({ titre: 'Rien à signaler' });
    expect(phraseEtat(e(0))).toMatchObject({ ton: 'attention', texte: 'hydrogène bas' });
    expect(conseilCopilote({ ...e(0) })).toMatchObject({ titre: 'Hydrogène à 0 %' });
  });
  it('nominal aux commandes', () => {
    expect(phraseEtat(base({ vaisseau: VAISSEAU, vol: VOL, alarmes: CALME }))).toMatchObject({ ton: 'ok', mot: 'Nominal' });
  });
  it('le missile passe avant tout et il est urgent', () => {
    const e = base({ vaisseau: { ...VAISSEAU, coque: 0.1 }, alarmes: { ...CALME, misl: 'majeur', pwr: 'majeur' } });
    expect(phraseEtat(e)).toEqual({ ton: 'danger', mot: 'Alerte', texte: 'missile en approche', urgent: true });
  });
  it('un bouclier bas donne son côté', () => {
    const e = base({ vaisseau: { ...VAISSEAU, boucliers: { niveau: 0.7, faces: [1, 1, 1, 0.22] } }, alarmes: CALME });
    expect(phraseEtat(e)).toMatchObject({ ton: 'attention', texte: 'bouclier droit' });
  });
  it('une alarme mineure se lit en ambre', () => {
    expect(phraseEtat(base({ vaisseau: VAISSEAU, alarmes: { ...CALME, cool: 'mineur' } }))).toMatchObject({ ton: 'attention', texte: 'refroidissement' });
  });
  it('à pied, les vitaux', () => {
    const pied = { sante: 1, oxygene: 1, faim: 0.8, soif: 0.1, temperatureC: 37, poulsBpm: 70, intoxication: 0, graviteG: 1, exterieurC: 20, radiation: 0, respirable: true };
    expect(phraseEtat(base({ pied }))).toMatchObject({ ton: 'attention', texte: 'soif' });
    expect(phraseEtat(base({ pied: { ...pied, soif: 0.9 } }))).toMatchObject({ ton: 'ok', texte: 'vitaux stables' });
  });
  it('la tenue trop faible passe avant la soif à pied, et se dit aux commandes quand le vaisseau va bien', () => {
    const tenue = { ton: 'danger' as const, court: 'trop froid pour ta tenue', titre: 'Trop froid pour ta tenue', texte: 'Il fait −90 °C.' };
    const pied = { sante: 1, oxygene: 1, faim: 1, soif: 0.1, temperatureC: 37, poulsBpm: 70, intoxication: 0, graviteG: 1, exterieurC: -90, radiation: 0, respirable: true };
    expect(phraseEtat(base({ pied }), tenue)).toMatchObject({ ton: 'danger', mot: 'Alerte', texte: 'trop froid pour ta tenue' });
    const avant = { ...tenue, ton: 'attention' as const };
    expect(phraseEtat(base({ vaisseau: VAISSEAU, vol: VOL, alarmes: CALME }), avant)).toMatchObject({ ton: 'attention', mot: 'Attention' });
    expect(phraseEtat(base({ vaisseau: VAISSEAU, vol: VOL, alarmes: { ...CALME, misl: 'majeur' } }), avant)).toMatchObject({ texte: 'missile en approche' });
    expect(conseilCopilote(base({ vaisseau: VAISSEAU, vol: VOL }), avant)).toMatchObject({ ton: 'attention', titre: 'Trop froid pour ta tenue' });
  });
  it('sans jeu, on attend', () => {
    expect(phraseEtat({ ...ETAT_VIDE })).toMatchObject({ ton: 'neutre', mot: 'En attente' });
  });
});

describe('conseil du copilote', () => {
  it('rien sans vaisseau', () => {
    expect(conseilCopilote(base({}))).toBeNull();
  });
  it('missile : leurres, ou trajectoire s\'il n\'en reste plus', () => {
    const e = base({ vaisseau: VAISSEAU, alarmes: { ...CALME, misl: 'majeur' }, armes: { groupe: '', liste: [], leurres: [{ genre: 'leurre', quantite: 12 }] } });
    expect(conseilCopilote(e)?.texte).toContain('Largue des leurres');
    expect(conseilCopilote({ ...e, armes: { groupe: '', liste: [], leurres: [{ genre: 'leurre', quantite: 0 }] } })?.texte).toContain('Plus de leurres');
  });
  it('bouclier droit bas', () => {
    const e = base({ vaisseau: { ...VAISSEAU, boucliers: { niveau: 0.7, faces: [1, 1, 1, 0.22] } }, vol: VOL });
    expect(conseilCopilote(e)).toMatchObject({ ton: 'attention', titre: 'Bouclier droit à 22 %' });
  });
  it('saut en cours : la destination et le temps restant', () => {
    const e = base({ vaisseau: VAISSEAU, vol: VOL, quantum: { etat: 'voyage', destination: 'Port Tressler', etaS: 95, distanceM: 1e9, armement: null, calibrage: null } });
    expect(conseilCopilote(e)).toEqual({ ton: 'info', titre: 'Saut vers Port Tressler', texte: 'Arrivée dans 1 min 35.' });
  });
  it('sinon l\'objectif de la mission, puis rien à signaler', () => {
    const mission = { titre: 'Livraison', donneur: 'Covalex', objectif: 'Livrer les colis à Area18', faits: 1, total: 3, finLe: null };
    expect(conseilCopilote(base({ vaisseau: VAISSEAU, vol: VOL, mission }))).toMatchObject({ titre: 'Prochaine étape', texte: 'Livrer les colis à Area18' });
    expect(conseilCopilote(base({ vaisseau: VAISSEAU, vol: VOL }))).toMatchObject({ ton: 'ok', titre: 'Rien à signaler' });
  });
});

describe('boucliers coupés ou uniformes', () => {
  const ENERGIE = { centrales: true, moteurs: true, armes: true, refroidissement: true, supportVie: true, gravite: true, capteurs: true, generateursBoucliers: true, emetteursBoucliers: true };
  const eteint = { ...VAISSEAU, boucliers: { niveau: 0, faces: [0, 0, 0, 0] }, energie: { ...ENERGIE, emetteursBoucliers: false } };
  it('à zéro et émetteurs éteints : coupés, pas vidés', () => {
    expect(boucliersCoupes(eteint)).toBe(true);
    expect(boucliersCoupes({ ...eteint, energie: ENERGIE })).toBe(false);
    expect(boucliersCoupes({ ...eteint, boucliers: { niveau: 0.4, faces: [0.4, 0.4, 0.4, 0.4] } })).toBe(false);
    expect(boucliersCoupes({ ...eteint, energie: null })).toBe(false);
  });
  it('posé, boucliers coupés : aucune alerte', () => {
    const e = base({ vaisseau: eteint, vol: { ...VOL, atterri: true } });
    expect(phraseEtat(e)).toMatchObject({ ton: 'ok', texte: 'vaisseau posé, boucliers coupés' });
    expect(conseilCopilote(e)).toMatchObject({ ton: 'ok', texte: 'Vaisseau posé, boucliers coupés.' });
  });
  it('en vol, boucliers coupés : on le dit', () => {
    const e = base({ vaisseau: eteint, vol: { ...VOL, atterri: false } });
    expect(phraseEtat(e)).toMatchObject({ ton: 'attention', texte: 'boucliers coupés' });
    expect(conseilCopilote(e)).toMatchObject({ ton: 'attention', titre: 'Boucliers coupés' });
  });
  it('toutes les faces au même niveau : pas de nom de côté', () => {
    expect(faceFaible({ niveau: 0.2, faces: [0.2, 0.2, 0.21, 0.2] })).toMatchObject({ adjectif: null, part: 0.2 });
    const e = base({ vaisseau: { ...VAISSEAU, boucliers: { niveau: 0.2, faces: [0.2, 0.2, 0.2, 0.2] } }, vol: VOL });
    expect(conseilCopilote(e)).toMatchObject({ titre: 'Boucliers à 20 %' });
    expect(phraseEtat(e)).toMatchObject({ texte: 'boucliers bas' });
  });
});
