import { describe, expect, it } from 'vitest';
import { Atlas, BESOINS, trouverNom, type PaquetCarte } from '@copilote/carte';
import type { PaquetCommandes } from '@copilote/commandes';
import type { PaquetGisements } from '@copilote/minage';
import { creerCatalogue, type PaquetMissions } from '@copilote/missions';
import carte from '../../../donnees/patchs/5.0.0/carte.json';
import commandes from '../../../donnees/patchs/5.0.0/commandes.json';
import gisements from '../../../donnees/patchs/5.0.0/gisements.json';
import missions from '../../../donnees/patchs/5.0.0/missions.json';
import {
  analyser, consignes, coutEstime, coutLisible, coutMaximal, creerOutilsIa, creerSources, distance, executerOutil, Index, noteMot, OUTILS, repondre, type Contexte,
} from '../src';

const atlas = new Atlas(carte as unknown as PaquetCarte);
const base: Contexte = {
  versionJeu: '5.0.0', atlas, gisements: gisements as unknown as PaquetGisements, catalogue: creerCatalogue(missions as unknown as PaquetMissions),
  commandes: commandes as unknown as PaquetCommandes, liaisons: [], mesRangs: {}, ici: null,
};
const source = creerSources(base);
const lorville = trouverNom(atlas, 'Lorville');

describe('texte', () => {
  it('tolère une faute sur un mot long, pas sur un mot court', () => {
    expect(distance('ouratite', 'ouratit', 2)).toBe(1);
    expect(noteMot('ouratitte', 'ouratite')).toBeGreaterThan(0);
    expect(noteMot('fer', 'mer')).toBe(0);
    expect(noteMot('qua', 'quantanium')).toBe(0.8);
  });
});

describe('index', () => {
  const index = new Index([
    { id: 'materiau:a', genre: 'materiau', nom: 'Quantainium', nom_fr: 'Quantainium', sous_titre: '' },
    { id: 'lieu:b', genre: 'lieu', nom: 'Quantum Station', nom_fr: null, sous_titre: '' },
    { id: 'objet:c', genre: 'objet', nom: 'Arrowhead Sniper Rifle', nom_fr: 'Fusil de précision Arrowhead', sous_titre: '' },
  ]);
  it('met le nom exact devant, en français comme en anglais', () => {
    expect(index.chercher('quantainium')[0].note).toBe(1);
    expect(index.chercher('fusil arrowhead')[0].fiche.id).toBe('objet:c');
    expect(index.chercher('arrowhead sniper')[0].fiche.id).toBe('objet:c');
  });
  it('filtre par genre et exige tous les mots', () => {
    expect(index.chercher('quant', { genres: ['lieu'] }).map((t) => t.fiche.id)).toEqual(['lieu:b']);
    expect(index.chercher('arrowhead pistolet')).toEqual([]);
  });
});

describe('sources sur les données 5.0.0', () => {
  it('trouve un matériau, un lieu, un plan et une commande', () => {
    for (const [texte, genre] of [['ouratite', 'materiau'], ['lorville', 'lieu'], ['landing gear', 'commande']] as const) {
      const t = source.chercher(texte)[0];
      expect(t?.fiche.genre, texte).toBe(genre);
    }
    expect(source.chercher('', { max: 5 })).toEqual([]);
  });
  it('lit le détail d\'une fiche en moins de 2 ko quand c\'est un lieu ou une commande', () => {
    const lieu = source.chercher('lorville', { genres: ['lieu'] })[0].fiche;
    const d = source.lire(lieu.id)!;
    expect(d.nom).toBe('Lorville');
    expect(JSON.stringify(d).length).toBeLessThan(2000);
    expect(source.lire('lieu:inconnu')).toBeNull();
  });
});

describe('questions reconnues', () => {
  it('sépare l\'intention du sujet', () => {
    expect(analyser('où trouver de l\'ouratite ?')).toMatchObject({ intentions: ['miner'], sujet: 'ouratite' });
    expect(analyser('quelle touche pour le train d\'atterrissage')).toMatchObject({ intentions: ['touche'], sujet: 'train atterrissage' });
    expect(analyser('raffinerie la plus proche')).toMatchObject({ service: 'raffinerie', sujet: '' });
  });
  it('où trouver un matériau : zones classées par part', () => {
    const r = repondre('ou miner de l ouratite', base, source)!;
    expect(r.forme).toBe('ou_trouver');
    expect(r.lignes.length).toBeGreaterThan(0);
    const parts = r.lignes.map((l) => Number(l.valeur!.replace(/[^\d,]/g, '').replace(',', '.')));
    expect([...parts].sort((a, b) => b - a)).toEqual(parts);
    expect(r.origine).toBe('données du jeu 5.0.0');
  });
  it('la position du joueur ajoute les distances, sans changer les parts', () => {
    const avec = repondre('where to mine ouratite', { ...base, ici: lorville }, creerSources({ ...base, ici: lorville }))!;
    expect(avec.sous_titre).toContain('plus proche');
    expect(avec.lignes.some((l) => /Gm|Mm|km/.test(l.detail ?? ''))).toBe(true);
  });
  it('quelle touche : la touche par défaut quand les réglages ne sont pas lus', () => {
    const r = repondre('quelle touche pour landing gear', base, source)!;
    expect(r.forme).toBe('touche');
    expect(r.cible).toMatchObject({ module: 'commandes' });
    expect(r.note).toContain('actionmaps');
    expect(r.lignes[0].valeur, 'une commande avec touche passe devant').toBeTruthy();
  });
  it('façon de récolter citée dans la question', () => {
    const r = repondre('hadanite à la main', base, source)!;
    expect(r.forme).toBe('ou_trouver');
    expect(r.lignes.every((l) => l.detail!.includes('à la main'))).toBe(true);
  });
  it('service le plus proche : trié par distance depuis le joueur', () => {
    const r = repondre('raffinerie la plus proche', { ...base, ici: lorville }, source)!;
    expect(r.forme).toBe('service');
    expect(r.lignes.length).toBeGreaterThan(2);
    expect(r.lignes[0].valeur).toBeTruthy();
  });
  it('un lieu : sa fiche et la carte', () => {
    const r = repondre('ou est lorville', base, source)!;
    expect(r).toMatchObject({ forme: 'lieu', titre: 'Lorville', cible: { module: 'carte' } });
  });
  it('acheter un objet absent des données : réponse honnête qui renvoie vers l\'IA', () => {
    const r = repondre('ou acheter un zzzobjetinconnu', base, source)!;
    expect(r).toMatchObject({ forme: 'acheter', incomplet: true, lignes: [] });
  });
  it('acheter avec une faute de frappe : propose les noms proches au lieu d’une affirmation fausse', () => {
    const fiches = ['Drake Cutlass Black', 'Drake Cutlass Black', 'Drake Cutlass Blue', 'Drake Cutlass Red', 'Drake Cutlass Steel'].map((nom, i) => ({ id: `vaisseau:${i}`, genre: 'vaisseau' as const, nom, nom_fr: null, sous_titre: 'Vaisseau' }));
    const encyclopedie = { chercher: () => fiches.map((fiche) => ({ fiche, note: 0.2 })), lire: () => null };
    const c = { ...base, sources: [encyclopedie] };
    const r = repondre('acheter cutlass blak', c, creerSources(c))!;
    expect(r.titre).toBe('Tu voulais dire Drake Cutlass Black ?');
    expect(r.lignes.map((l) => l.texte)).toEqual(['Drake Cutlass Black', 'Drake Cutlass Blue', 'Drake Cutlass Red']);
    expect(r.lignes[0].cible).toEqual({ module: 'encyclopedie', fiche: 'vaisseau:0' });
    expect(r.note).toBeUndefined();
  });
  it('ne répond pas à une phrase sans sujet connu', () => {
    expect(repondre('bonjour comment vas tu', base, source)).toBeNull();
    expect(repondre('', base, source)).toBeNull();
  });
});

describe('outils de l\'IA', () => {
  it('ont des schémas d\'objet et des noms uniques', () => {
    expect(new Set(OUTILS.map((o) => o.nom)).size).toBe(OUTILS.length);
    for (const o of OUTILS) expect(o.schema.type).toBe('object');
  });
  it('chercher puis lire une fiche', () => {
    const trouve = JSON.parse(executerOutil('chercher', { texte: 'ouratite' }, base, source));
    expect(trouve[0].id).toMatch(/^materiau:/);
    const zones = JSON.parse(executerOutil('ou_trouver_materiau', { id: trouve[0].id }, base, source));
    expect(zones.zones[0]).not.toHaveProperty('lieu');
  });
  /** Tous les outils, sur un joueur donné. */
  const reponses = (c: Contexte) => {
    const outil = creerOutilsIa(c);
    const plan = base.catalogue.paquet.plans.find((p) => (source.lire(`plan:${p.id}`)?.contrats_qui_le_donnent as unknown[] | undefined)?.length)!;
    const touche = base.commandes.actions[0];
    return [
      outil('chercher', { texte: 'ouratite' }), outil('ou_trouver_materiau', { id: 'materiau:ouratite' }), outil('etat_donnees', {}),
      ...BESOINS.map((b) => outil('lieux_avec_service', { service: b.id })),
      ...['materiau:ouratite', `lieu:${lorville!.id}`, `plan:${plan.id}`, `commande:${touche.carte}/${touche.id}`].map((id) => outil('lire_fiche', { id })),
    ];
  };
  it('ne dépendent pas de la position du joueur et ne donnent aucune distance', () => {
    const ailleurs = trouverNom(atlas, 'New Babbage');
    expect(lorville && ailleurs).toBeTruthy();
    const sans = reponses(base);
    expect(reponses({ ...base, ici: lorville })).toEqual(sans);
    expect(reponses({ ...base, ici: ailleurs })).toEqual(sans);
    for (const r of sans) {
      expect(r).not.toMatch(/distance|position_du_joueur/);
      expect(r.length).toBeLessThan(11_000);
    }
  });
  it('ne donnent ni les touches réglées ni l’accès selon les rangs du joueur', () => {
    const a = base.commandes.actions[0];
    const rangs = Object.fromEntries(Object.keys(base.catalogue.paquet.factions).map((f) => [f, 3])) as unknown as Contexte['mesRangs'];
    const joueur: Contexte = { ...base, mesRangs: rangs, liaisons: [{ carte: a.carte, action: a.id, entree: 'kb1_f13' }] as Contexte['liaisons'] };
    expect(creerSources(joueur).lire(`commande:${a.carte}/${a.id}`), 'la fiche locale les garde').toHaveProperty('tes_touches');
    const r = reponses(joueur);
    expect(r).toEqual(reponses(base));
    expect(r.join()).not.toMatch(/tes_touches|actionmaps|"acces"|ton rang/);
  });
  it('les consignes n’annoncent aucun lieu « le plus proche »', () => {
    expect(consignes('5.0.0', false)).toContain('Ctrl+K');
    expect(consignes('5.0.0', false) + JSON.stringify(OUTILS)).not.toMatch(/déjà triées|puis par distance/);
  });
  it('refuse proprement une fiche ou un outil inconnu', () => {
    expect(() => executerOutil('lire_fiche', { id: 'objet:rien' }, base, source)).toThrow(/fiche inconnue/);
    expect(() => executerOutil('supprimer', {}, base, source)).toThrow(/outil inconnu/);
  });
});

describe('consignes et coût', () => {
  it('les consignes ne contiennent rien de variable', () => {
    expect(consignes('5.0.0', true)).toBe(consignes('5.0.0', true));
    expect(consignes('5.0.0', false)).toContain('pas de recherche web');
  });
  it('estime et écrit un coût', () => {
    expect(coutEstime('precis', false)).toBeCloseTo(0.062, 3);
    expect(coutEstime('econome', true)).toBeLessThan(0.03);
    expect(coutLisible(0.0016)).toBe('0,2 centime');
    expect(coutLisible(0.062)).toBe('6,2 centimes');
    expect(coutLisible(1.2)).toBe('1,20 $');
    expect([coutMaximal(5), coutMaximal(0.123), coutMaximal(-1)]).toEqual(['0,50 $', '0,13 $', '0,00 $']);
  });

  it('un outil retrouve un matériau donné par son nom courant', () => {
    const r = JSON.parse(executerOutil('ou_trouver_materiau', { id: 'quantanium' }, base, source));
    expect(r.materiau).toBe('quantainium');
    expect(r.zones.length).toBeGreaterThan(0);
  });

  it('objet de l\'encyclopédie : boutiques par prix, puis butin par chance', () => {
    const fiche = { id: 'objet:x', genre: 'objet' as const, nom: 'Arrowhead Sniper Rifle', nom_fr: null, sous_titre: 'Arme' };
    const encyclopedie = {
      chercher: (t: string) => (/arrowhead/i.test(t) ? [{ fiche, note: 0.9 }] : []),
      lire: (id: string) => (id === fiche.id ? { ...fiche, ou_trouver: [
        { nom: 'Table A', genre: 'butin', chance_pct: 3.3 },
        { nom: 'Boutique chère', genre: 'boutique', prix: 9000 },
        { nom: 'Boutique pas chère', genre: 'boutique', prix: 7000, lu_le: '2026-12-22T10:00:00Z' },
      ] } : null),
    };
    const c = { ...base, sources: [encyclopedie] };
    const r = repondre('où acheter arrowhead', c, creerSources(c))!;
    expect(r.forme).toBe('acheter');
    expect(r.lignes.map((l) => l.texte)).toEqual(['Boutique pas chère', 'Boutique chère', 'Table A']);
    expect(r.lignes[0].valeur).toContain('7');
    expect(r.cible).toEqual({ module: 'encyclopedie', fiche: 'objet:x' });
  });
});
