// Tests sur les vrais paquets du patch 5.0.0 : la recherche et « où trouver » doivent tenir sur les données livrées.
import { describe, expect, it } from 'vitest';
import catalogue from '../../../donnees/patchs/5.0.0/catalogue.json';
import butin from '../../../donnees/patchs/5.0.0/butin.json';
import gisements from '../../../donnees/patchs/5.0.0/gisements.json';
import carte from '../../../donnees/patchs/5.0.0/carte.json';
import armurerie from '../../../donnees/patchs/5.0.0/armurerie.json';
import equipement from '../../../donnees/patchs/5.0.0/equipement.json';
import missions from '../../../donnees/patchs/5.0.0/missions.json';
import { ajouterBoutiques, chercher, creerIndex, lireDescription, lireFiche, traduireLigne, nomTable, nomZone, normaliser, ouTrouver, ouTrouverObjet, aDesHomonymes, fichesDeClasse, offresVehicules, ventes, viderBoutiques, type Sources } from '../src/index';

const index = creerIndex({ catalogue, butin, gisements, carte, missions } as unknown as Sources);
const premier = (texte: string, genres?: Parameters<typeof chercher>[2]) => chercher(index, texte, genres)[0]?.fiche;

describe('index', () => {
  it('donne des identifiants uniques, préfixés par le genre', () => {
    expect(index.fiches.length).toBeGreaterThan(8000);
    expect(new Set(index.fiches.map((f) => f.id)).size).toBe(index.fiches.length);
    for (const f of index.fiches) expect(f.id.startsWith(`${f.genre}:`)).toBe(true);
  });
  it('ne garde qu’une fiche pour les objets de même nom', () => {
    const tourelles = index.fiches.filter((f) => f.nom === 'Remote Turret');
    expect(tourelles.length).toBeLessThan(40);
    expect(new Set(tourelles.map((f) => f.sous_titre)).size).toBe(tourelles.length);
  });
  it('accepte un index partiel', () => {
    const petit = creerIndex({ gisements } as unknown as Sources);
    expect(petit.fiches.every((f) => f.genre === 'materiau')).toBe(true);
    expect(chercher(petit, 'ouratite')[0].fiche.id).toBe('materiau:ouratite');
  });
});

describe('chercher', () => {
  it('trouve un matériau par son nom', () => {
    expect(premier('ouratite')?.id).toBe('materiau:ouratite');
  });
  it('trouve en français comme en anglais, sans accents', () => {
    expect(premier('aluminium')?.id).toBe('materiau:aluminum');
    expect(premier('aluminum')?.id).toBe('materiau:aluminum');
    expect(normaliser('Héphaéstanite (brut)')).toBe('hephaestanite brut');
    expect(premier('hephaestanite')?.genre).toBe('materiau');
  });
  it('trouve un vaisseau, un lieu et un objet', () => {
    expect(premier('cutlass black')?.genre).toBe('vaisseau');
    expect(premier('daymar')?.id).toBe('lieu:stanton-daymar');
    expect(premier('lorville')?.genre).toBe('lieu');
    expect(premier('omnisky iii')?.nom).toMatch(/Omnisky III/i);
  });
  it('tolère une faute de frappe', () => {
    expect(premier('ouratitte')?.id).toBe('materiau:ouratite');
    expect(premier('cutlas blak')?.genre).toBe('vaisseau');
  });
  it('filtre par genre et borne le nombre de réponses', () => {
    const r = chercher(index, 'p', { genres: ['plan'], max: 5 });
    expect(r.length).toBe(5);
    expect(r.every((x) => x.fiche.genre === 'plan')).toBe(true);
  });
  it('classe le meilleur d’abord et ne rend rien pour un texte vide', () => {
    const r = chercher(index, 'gladius');
    for (let i = 1; i < r.length; i++) expect(r[i - 1].note).toBeGreaterThanOrEqual(r[i].note);
    expect(r[0].fiche.genre).toBe('vaisseau');
    expect(chercher(index, '  ')).toEqual([]);
    expect(chercher(index, 'zzzzqqqq')).toEqual([]);
  });
});

describe('ouTrouver', () => {
  it('donne les astres d’un matériau, la meilleure part d’abord', () => {
    const t = ouTrouver(index, 'materiau:ouratite');
    expect(t.length).toBeGreaterThanOrEqual(4);
    expect(t.every((x) => x.genre === 'gisement')).toBe(true);
    expect(t.map((x) => x.nom)).toEqual(expect.arrayContaining(['Hurston', 'Arial', 'Aberdeen']));
    expect(t.find((x) => x.nom === 'Hurston')?.lieuId).toBe('lieu:stanton-hurston');
    expect(t.some((x) => x.nom.startsWith('Ceinture de Yela'))).toBe(true);
    for (let i = 1; i < t.length; i++) expect(t[i - 1].chance_pct!).toBeGreaterThanOrEqual(t[i].chance_pct!);
  });
  it('donne les tables de butin d’un objet, avec une chance entre 0 et 100', () => {
    const avecButin = index.fiches.filter((f) => f.genre === 'objet').find((f) => ouTrouver(index, f.id).some((t) => t.genre === 'butin'));
    expect(avecButin).toBeDefined();
    const t = ouTrouver(index, avecButin!.id);
    for (const x of t) {
      expect(x.chance_pct).toBeGreaterThan(0);
      expect(x.chance_pct).toBeLessThanOrEqual(100);
      expect(x.lieuId.startsWith('butin:')).toBe(true);
    }
  });
  it('la somme des chances d’une table ne dépasse pas 100 %', () => {
    const total = new Map<string, number>();
    for (const f of index.fiches)
      if (f.genre === 'objet') for (const t of ouTrouver(index, f.id)) if (t.genre === 'butin') total.set(t.lieuId, (total.get(t.lieuId) ?? 0) + t.chance_pct!);
    expect(total.size).toBeGreaterThan(100);
    // Marge pour les arrondis à l'affichage.
    for (const v of total.values()) expect(v).toBeLessThan(110);
  });
  it('range les relevés de boutique par identifiant du jeu ou par nom, le moins cher d’abord', () => {
    const neuf = creerIndex({ catalogue } as unknown as Sources);
    const omnisky = chercher(neuf, 'omnisky iii')[0].fiche;
    const ranges = ajouterBoutiques(neuf, [
      { uuid: omnisky.id.slice('objet:'.length), nom: 'x', terminal: 'Boutique A', prix_achat: 900, source: 'essai', lu_le: '2026-12-19' },
      { nom: omnisky.nom, terminal: 'Boutique B', lieu: 'Stanton · Hurston', prix_achat: 500, source: 'essai' },
      { nom: 'objet inconnu du jeu', terminal: 'Boutique C', prix_achat: 1, source: 'essai' },
    ]);
    expect(ranges).toBe(2);
    const t = ouTrouver(neuf, omnisky.id).filter((x) => x.genre === 'boutique');
    expect(t.map((x) => [x.nom, x.prix])).toEqual([
      ['Boutique B', 500],
      ['Boutique A', 900],
    ]);
    expect(lireFiche(neuf, omnisky.id)?.prix_source).toBe('essai · relevé du 2026-12-19');
  });
});

describe('lireFiche', () => {
  it('tient en 2 Ko et dit d’où vient l’information', () => {
    for (const f of index.fiches) {
      const d = lireFiche(index, f.id)!;
      expect(JSON.stringify(d).length, f.id).toBeLessThan(2048);
      expect(d.version_jeu).toBe('5.0.0');
      expect(d.source).toBeTruthy();
    }
  });
  it('décrit un vaisseau, un lieu avec ses gisements, un matériau', () => {
    const mole = lireFiche(index, premier('argo mole')!.id)!;
    expect(mole.fabricant).toBe('Argo Astronautics');
    expect(mole.equipage).toBeGreaterThan(0);
    const daymar = lireFiche(index, 'lieu:stanton-daymar')!;
    expect(Object.keys(daymar.gisements as object)).toContain('en véhicule (ROC)');
    const ouratite = lireFiche(index, 'materiau:ouratite')!;
    expect((ouratite.ou_trouver as unknown[]).length).toBeGreaterThan(0);
    expect(lireFiche(index, 'objet:inconnu')).toBeNull();
  });
  it('sépare les caractéristiques du texte d’une description', () => {
    const d = lireDescription('Manufacturer: NV-TAC\nType: Laser Pointer\nSize: 1\n\nSpread: -12.5%\n\nThe 250-E is an aiming aid. It works: really.');
    expect(d.caracteristiques.slice(0, 3)).toEqual([
      ['Manufacturer', 'NV-TAC'],
      ['Type', 'Laser Pointer'],
      ['Size', '1'],
    ]);
    expect(d.texte).toContain('The 250-E');
  });
});

describe('noms lisibles', () => {
  it('redit en français les lignes de description que le jeu laisse en anglais', () => {
    expect(traduireLigne(['Item Type', 'Assault Rifle'])).toEqual(['Type', "Fusil d'assaut"]);
    expect(traduireLigne(['Attachments', 'Optics (S2), Barrel (S2), Underbarrel (S1)'])).toEqual(['Accessoires', 'viseur (T2), canon (T2), sous le canon (T1)']);
    expect(traduireLigne(['Parallax', 'Very Low'])).toEqual(['Parallaxe', 'Très faible']);
    expect(traduireLigne(['Clé inconnue', '12 m'])).toEqual(['Clé inconnue', '12 m']);
  });
  it('traduit les identifiants des tables et des zones', () => {
    expect(nomTable('loottable_container_weapons_small_rare')).toBe('Caisse armes petite rare');
    expect(nomTable('v3loottable_actor_sniper', 'contestedzone/npc')).toBe("Zone contestée, PNJ · PNJ tireur d'élite");
    expect(nomZone('hpp_stanton2c_belt', 'stanton')).toBe('Ceinture de Yela (Stanton)');
    expect(nomZone('hpp_lagrange_a', 'stanton')).toBe('Points de Lagrange, type A (Stanton)');
  });
});

describe('ouTrouverObjet', () => {
  const [bon, jumeau] = ['0794d4f6-1e8b-4ad4-afea-df58458ef5e9', 'd4ccc36c'].map((debut) => catalogue.objets.find((o) => o.id.startsWith(debut))!);
  it('distingue deux objets de même nom : une mission n’en accepte qu’un', () => {
    expect(jumeau.nom).toBe(bon.nom);
    expect(aDesHomonymes(index, bon.id)).toBe(true);
    const seul = creerIndex({ catalogue } as unknown as Sources);
    const releve = (o: { id: string; nom: string }, lieu: string) => ({ uuid: o.id, nom: o.nom, terminal: lieu, prix_achat: 12, source: 'test' });
    ajouterBoutiques(seul, [releve(bon, 'Bonne'), releve(jumeau, 'Mauvaise')]);
    expect(ouTrouverObjet(seul, bon.id).map((t) => t.nom)).toEqual(['Bonne']);
    expect(ouTrouverObjet(seul, jumeau.id).map((t) => t.nom)).toEqual(['Mauvaise']);
  });
  it('ne rend rien pour un objet inconnu', () => {
    expect(ouTrouverObjet(index, 'inconnu')).toEqual([]);
    expect(aDesHomonymes(index, 'inconnu')).toBe(false);
  });
});

describe('ventes', () => {
  // Prix inventés ; noms et identifiants tels qu'UEX les donne (lu le 24/12/2026).
  const i = creerIndex({ catalogue } as unknown as Sources);
  const r = (nom: string, prix_achat: number, plus = {}) => ({ nom, prix_achat, terminal: 'Boutique', source: 'UEX', ...plus });
  const noms = (classe: string, h?: string) => ventes(i, fichesDeClasse(i, classe, h)).map((v) => [v.article, v.prix]);

  it('ne confond pas un vaisseau et un objet du même nom', () => {
    viderBoutiques(i);
    ajouterBoutiques(i, [r('Shiv', 900_000, { vehicule: true }), r('Shiv', 50)]);
    expect(ventes(i, fichesDeClasse(i, 'none_melee_01')).map((v) => v.prix)).toEqual([50]);
    const vaisseau = i.vehiculesParNom.get('shiv')!;
    expect(ventes(i, [vaisseau]).map((v) => v.prix)).toEqual([900_000]);
  });
  it('croit le nom d’un vaisseau plutôt que son identifiant, que UEX donne parfois en double', () => {
    viderBoutiques(i);
    const uuid = '087b2253-2fc7-4fae-9f9d-97f64b7c43db';
    ajouterBoutiques(i, [r('Prowler', 100, { uuid, vehicule: true }), r('Prowler Utility', 200, { uuid, vehicule: true })]);
    expect(noms('ESPR_Prowler')).toEqual([['Esperia Prowler', 100]]);
    expect(noms('ESPR_Prowler_Utility')).toEqual([['Esperia Prowler Utility', 200]]);
  });
  it('retrouve un vaisseau sans identifiant, ou nommé autrement', () => {
    viderBoutiques(i);
    ajouterBoutiques(i, [r('Hermes', 7, { vehicule: true }), r('Nova Tank', 8, { uuid: null, vehicule: true }), r('600i Explorer', 9, { uuid: 'f8ac4c26-8f4d-4cb3-9be2-7d867a95a877', vehicule: true })]);
    expect([noms('RSI_Hermes'), noms('TMBL_Nova'), noms('ORIG_600i')].map((l) => l[0]?.[1])).toEqual([7, 8, 9]);
  });
  it('réunit les habillages d’un modèle, sans ses chargeurs', () => {
    viderBoutiques(i);
    ajouterBoutiques(i, [r('P4-AR Rifle', 300), r('P4-AR "Warhawk" Rifle', 200), r('P4-AR Magazine (40 Cap)', 5)]);
    expect(ventes(i, fichesDeClasse(i, 'behr_rifle_ballistic_01', 'arme')).map((v) => v.prix)).toEqual([200, 300]);
    expect(ventes(i, fichesDeClasse(i, 'behr_rifle_ballistic_01')).map((v) => v.prix)).toEqual([300]);
  });
  it('sépare achat et location, et met le relevé le plus récent d’abord à prix égal', () => {
    viderBoutiques(i);
    ajouterBoutiques(i, [
      r('Cutlass Black', 10, { vehicule: true, lu_le: '2026-10-01', terminal: 'A' }), r('Cutlass Black', 10, { vehicule: true, lu_le: '2026-12-01', terminal: 'B' }),
      { nom: 'Cutlass Black', prix_location: 3, vehicule: true, terminal: 'C', source: 'UEX' },
    ]);
    const f = fichesDeClasse(i, 'DRAK_Cutlass_Black');
    expect(ventes(i, f).map((v) => v.terminal)).toEqual(['B', 'A']);
    expect(ventes(i, f, 'location').map((v) => [v.terminal, v.prix])).toEqual([['C', 3]]);
  });
  it('liste ce qui se loue ou s’achète, véhicules au sol et modèles sans fiche compris', () => {
    viderBoutiques(i);
    const loue = (nom: string, prix_location: number) => ({ nom, prix_location, vehicule: true, terminal: 'Loueur', source: 'UEX' });
    ajouterBoutiques(i, [loue('ROC', 5), loue('ROC', 4), r('ROC', 90, { vehicule: true }), loue('Cutlass Black', 9), r('Gladius', 80, { vehicule: true }), loue('MPUV Tractor', 2), r('P4-AR Rifle', 300)]);
    expect(offresVehicules(i).map((o) => [o.nom.replace(/\s/g, ' '), o.genre, o.achats[0]?.prix, o.locations.map((v) => v.prix)])).toEqual([
      ['Aegis Gladius', 'vaisseau', 80, []],
      ['Drake Cutlass Black', 'vaisseau', undefined, [9]],
      ['Greycat (RéMAD)', 'vehicule', 90, [4, 5]],
      ['MPUV Tractor', undefined, undefined, [2]],
    ]);
    expect(offresVehicules(i)[2].nom_en).toBe('Greycat ROC');
    viderBoutiques(i);
    expect(offresVehicules(i)).toEqual([]);
  });
  it('connaît chaque arme, pièce d’armure et vaisseau que le Hangar montre', () => {
    const perdues = [
      ...Object.keys(armurerie.armes).filter((c) => !fichesDeClasse(i, c, 'arme').length),
      ...Object.keys(armurerie.armures).filter((c) => !fichesDeClasse(i, c, 'armure').length),
      ...[...equipement.armes, ...equipement.quantiques].map((x) => x.id).filter((c) => !fichesDeClasse(i, c).length),
    ];
    expect(perdues).toEqual([]);
    // Cinq éditions de vaisseaux n'ont pas de fiche au catalogue : elles s'afficheront sans vendeur.
    expect(equipement.vaisseaux.filter((v) => !fichesDeClasse(i, v.id).length).length).toBeLessThanOrEqual(5);
  });
});
