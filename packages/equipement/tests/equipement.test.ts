import { describe, expect, it } from 'vitest';
import paquetBrut from '../../../donnees/patchs/5.0.0/equipement.json';
import {
  Arsenal, aMunitions, ajouter, alpha, armePosee, armesCompatibles, autonomie, bilan, chercherVaisseaux, correspond, dps, genrePrincipal,
  lignesFlotte, nettoyerChoix, lireFlotte, nomPort, nomRole, nomsEmplacements, portee, poserPartout, posteDe, pression, sansJumelles,
  taillesAcceptees, tirsParSeconde, totalFlotte,
  type Arme, type PaquetEquipement,
} from '../src/index';

const paquet = paquetBrut as unknown as PaquetEquipement;
const ars = new Arsenal(paquet);
const base = { id: 'X', nom: 'X', taille: 3, source: 'essai' };

describe('calculs sur une arme', () => {
  it('coup par coup : dégâts × cadence', () => {
    const a: Arme = { ...base, mode: 'coup', degats_tir: { energie: 100 }, cadence_tr_min: 300, vitesse_m_s: 1000, duree_vie_s: 2 };
    expect(tirsParSeconde(a)).toBe(5);
    expect(dps(a)).toBe(500);
    expect(alpha(a)).toBe(100);
    expect(portee(a)).toBe(2000);
    expect(autonomie(a)).toBeNull();
    expect(genrePrincipal(a)).toBe('energie');
  });
  it('arme à charge : un tir par cycle de charge et de repos', () => {
    const a: Arme = { ...base, mode: 'charge', degats_tir: { physique: 1000 }, charge_s: 1.5, repos_s: 1, munitions: 80 };
    expect(tirsParSeconde(a)).toBeCloseTo(0.4);
    expect(dps(a)).toBeCloseTo(400);
    expect(autonomie(a)).toBeCloseTo(200);
  });
  it('faisceau : dégâts continus, pas de tir unique', () => {
    const a: Arme = { ...base, mode: 'faisceau', degats_s: { energie: 700, thermique: 50 }, portee_pleine_m: 1500 };
    expect(dps(a)).toBe(750);
    expect(alpha(a)).toBeNull();
    expect(portee(a)).toBe(1500);
  });
  it('salve : cadence inconnue, pas de DPS inventé', () => {
    const a: Arme = { ...base, mode: 'salve', degats_tir: { energie: 900 }, salve: 2 };
    expect(dps(a)).toBeNull();
  });
});

describe('paquet du patch', () => {
  it('porte version, date, source et confiance', () => {
    expect(paquet.version_jeu).toBe('5.0.0');
    expect(paquet.lu_le).toMatch(/^2026-/);
    expect(paquet.source).toBeTruthy();
    expect(paquet.confiance).toBeTruthy();
  });
  it('chaque fiche a un nom, une source, et chaque arme des dégâts', () => {
    for (const a of paquet.armes) {
      expect(a.nom, a.id).toBeTruthy();
      expect(a.source, a.id).toMatch(/^libs\/foundry\/records\//);
      expect((a.mode === 'faisceau' ? a.degats_s : a.degats_tir) ?? {}, a.id).not.toEqual({});
    }
    expect(paquet.armes.length).toBeGreaterThan(100);
    expect(paquet.vaisseaux.length).toBeGreaterThan(150);
  });
  it('les armes, boucliers et missiles cités par les vaisseaux existent', () => {
    for (const v of paquet.vaisseaux) {
      for (const e of v.armes) expect(ars.arme(e.arme), `${v.id} ${e.arme}`).toBeDefined();
      for (const b of v.boucliers) expect(ars.boucliers.has(b.toLowerCase()), `${v.id} ${b}`).toBe(true);
      for (const m of Object.keys(v.missiles)) expect(ars.missiles.has(m.toLowerCase()), `${v.id} ${m}`).toBe(true);
    }
  });
});

describe('équipement du Cutlass Black', () => {
  const v = ars.vaisseau('drak_cutlass_black')!;
  it('se retrouve sans tenir compte de la casse', () => {
    expect(v.nom).toBe('Drake Cutlass Black');
  });
  it('bilan par défaut : quatre armes au pilote, deux en tourelle, un bouclier, seize missiles', () => {
    const b = bilan(ars, v);
    expect(v.armes.filter((e) => e.poste === 'pilote')).toHaveLength(4);
    expect(v.armes.filter((e) => e.poste === 'tourelle')).toHaveLength(2);
    expect(b.dps).toBeCloseTo(b.dpsPilote + b.dpsTourelles);
    expect(b.dpsPilote).toBeGreaterThan(b.dpsTourelles);
    expect(b.boucliers.nombre).toBe(1);
    expect(b.missiles.nombre).toBe(16);
    expect(Object.keys(b.parGenre).sort()).toEqual(['energie', 'physique']);
  });
  it('ne propose que des armes de la taille de la monture', () => {
    const [mini, maxi] = taillesAcceptees(ars, v.armes[2]);
    const possibles = armesCompatibles(ars, v.armes[2]);
    expect(possibles.length).toBeGreaterThan(5);
    expect(possibles.every((a) => a.taille! >= mini && a.taille! <= maxi)).toBe(true);
    expect(dps(possibles[0]) ?? 0).toBeGreaterThanOrEqual(dps(possibles[1]) ?? 0);
  });
  it('une arme trop grosse d\'une taille n\'entre pas : pas de T4 sur un emplacement T3', () => {
    for (const x of paquet.vaisseaux) for (const e of x.armes) {
      if (!e.taille_max) continue;
      for (const a of armesCompatibles(ars, e)) if (a.id.toLowerCase() !== e.arme.toLowerCase()) expect(a.taille, `${x.id} ${e.port} ${a.id}`).toBeLessThanOrEqual(e.taille_max);
    }
  });
  it('l\'arme d\'origine est toujours proposée, même hors de la taille de la monture', () => {
    for (const x of paquet.vaisseaux) for (const e of x.armes)
      expect(armesCompatibles(ars, e).some((a) => a.id.toLowerCase() === e.arme.toLowerCase()), `${x.id} ${e.port}`).toBe(true);
  });
  it('un choix du joueur change le bilan, un choix de mauvaise taille est ignoré', () => {
    const autre = armesCompatibles(ars, v.armes[2]).find((a) => a.id.toLowerCase() !== v.armes[2].arme.toLowerCase())!;
    expect(armePosee(ars, v, 2, { 2: autre.id })?.id).toBe(autre.id);
    expect(bilan(ars, v, { 2: autre.id }).dpsPilote).not.toBeCloseTo(bilan(ars, v).dpsPilote, 3);
    const tropGrosse = paquet.armes.find((a) => (a.taille ?? 0) > 6)!;
    expect(armePosee(ars, v, 2, { 2: tropGrosse.id })?.id.toLowerCase()).toBe(v.armes[2].arme.toLowerCase());
    expect(nettoyerChoix(ars, v, { 2: tropGrosse.id, 3: v.armes[3].arme })).toEqual({});
  });
  it('une arme propre à un vaisseau n\'est proposée nulle part ailleurs', () => {
    const propres = paquet.armes.filter((a) => a.propre);
    expect(propres.length).toBeGreaterThan(10);
    expect(armesCompatibles(ars, v.armes[2]).some((a) => a.propre)).toBe(false);
    const porteur = paquet.vaisseaux.find((x) => x.armes.some((e) => ars.arme(e.arme)?.propre))!;
    const rang = porteur.armes.findIndex((e) => ars.arme(e.arme)?.propre);
    expect(armesCompatibles(ars, porteur.armes[rang]).map((a) => a.id.toLowerCase())).toEqual([porteur.armes[rang].arme.toLowerCase()]);
  });
  it('« partout » ne touche que le poste demandé', () => {
    const autre = armesCompatibles(ars, v.armes[2]).find((a) => a.id.toLowerCase() !== v.armes[2].arme.toLowerCase() && a.id.toLowerCase() !== v.armes[4].arme.toLowerCase())!;
    const choix = poserPartout(ars, v, {}, autre.id, 'pilote');
    expect(Object.keys(choix).map(Number).sort()).toEqual([2, 3, 4, 5]);
  });
  it('nom de port lisible', () => {
    expect(nomPort('hardpoint_Left_Wing_Weapon')).toBe('Aile, à gauche');
    expect(nomPort('hardpoint_turret_backtopright')).toBe('À l\'arrière, en haut, à droite');
    expect(nomPort('hardpoint_remoteturret_middle')).toBe('Au milieu, télécommandée');
    expect(nomPort('hardpoint_weapon_top_left_1')).toBe('En haut, à gauche, n° 1');
    // Aucun mot anglais ne reste, et deux emplacements d'un vaisseau n'ont jamais le même nom.
    for (const x of paquet.vaisseaux) {
      const noms = nomsEmplacements(x);
      expect(new Set(noms).size, x.id).toBe(noms.length);
      for (const n of noms) expect(n, x.id).not.toMatch(/turret|gun|weapon|left|right|front|rear|top|bottom|upper|lower|mount|wing|_/i);
    }
  });
});

describe('qui tire', () => {
  it('le pilote d\'un monoplace a toutes ses armes, même celles que le jeu range en tourelle', () => {
    for (const x of paquet.vaisseaux.filter((y) => y.equipage === 1)) expect(bilan(ars, x).dpsTourelles, x.id).toBe(0);
    expect(bilan(ars, ars.vaisseau('CNOU_Mustang_Alpha')!).dpsPilote).toBeGreaterThan(0);
  });
  it('Freelancer : canons latéraux au pilote, tourelle arrière à part', () => {
    const x = ars.vaisseau('MISC_Freelancer')!;
    expect(x.armes.map((e) => posteDe(x, e))).toEqual(x.armes.map((e) => (/turret/.test(e.port) ? 'tourelle' : 'pilote')));
    expect(bilan(ars, x).dpsPilote).toBeGreaterThan(0);
    expect(bilan(ars, x).dpsTourelles).toBeGreaterThan(0);
  });
  it('les tourelles d\'une frégate ne sont pas au pilote ; la tourelle dite du pilote, si', () => {
    const idris = ars.vaisseau('AEGS_Idris_P')!;
    expect(idris.armes.filter((e) => /turret/.test(e.port)).every((e) => posteDe(idris, e) === 'tourelle')).toBe(true);
    const valkyrie = ars.vaisseau('ANVL_Valkyrie')!;
    expect(posteDe(valkyrie, valkyrie.armes.find((e) => e.port === 'hardpoint_turret_pilot')!)).toBe('pilote');
  });
});

describe('dégâts absents des fiches', () => {
  it('une arme sans dégâts dans sa fiche est inconnue, pas à zéro', () => {
    const a: Arme = { ...base, mode: 'coup', degats_tir: { distorsion: 0 }, cadence_tr_min: 100, vitesse_m_s: 1000, duree_vie_s: 2 };
    expect([dps(a), alpha(a), genrePrincipal(a)]).toEqual([null, null, null]);
  });
  it('une arme à distorsion a ses dégâts, lus dans l\'explosion de son projectile', () => {
    const a = ars.arme('JOKR_DistortionCannon_S1')!;
    expect([dps(a), alpha(a), genrePrincipal(a)]).toEqual([135, 81, 'distorsion']);
  });
  it('une salve compte dans une pression, pas dans les dégâts par seconde', () => {
    const a = ars.arme('VNCL_NeutronCannon_S5')!;
    expect(pression(a)).toBeCloseTo(alpha(a)! * a.salve!);
    const x = ars.vaisseau('VNCL_Scythe')!;
    expect(bilan(ars, x).alphaPilote).toBeCloseTo(x.armes.reduce((n, e) => n + (pression(ars.arme(e.arme)!) ?? 0), 0));
    expect(bilan(ars, x).nonComptees).toBe(1);
  });
  it('les armes jumelles ne sont listées qu\'une fois, en gardant celle qui est montée', () => {
    const memes = paquet.armes.filter((a) => a.nom === 'SF7E Cannon');
    expect(memes.length).toBe(2);
    expect(sansJumelles(memes)).toHaveLength(1);
    expect(sansJumelles(memes, [memes[1].id])).toEqual([memes[1]]);
    // Un choix gardé et l'arme d'origine restent tous deux dans la liste, même jumeaux.
    expect(sansJumelles(memes, memes.map((a) => a.id))).toHaveLength(2);
  });
  it('un faisceau n\'est pas une arme à munitions', () => {
    const a = ars.arme('HRST_LaserBeam_Tiburon')!;
    expect(a.munitions).toBeTruthy();
    expect(aMunitions(a)).toBe(false);
  });
  it('aucun calcul ne donne NaN ni l\'infini', () => {
    for (const a of paquet.armes) for (const x of [dps(a), alpha(a), portee(a), autonomie(a), tirsParSeconde(a)]) expect(x === null || Number.isFinite(x), a.id).toBe(true);
    for (const v of paquet.vaisseaux) { const b = bilan(ars, v); expect([b.dps, b.alphaPilote, b.boucliers.points, b.boucliers.regen, b.missiles.degats].every(Number.isFinite), v.id).toBe(true); }
  });
});

describe('rôles en français', () => {
  it('chaque rôle du paquet est traduit', () => {
    for (const v of paquet.vaisseaux) if (v.role) expect(nomRole(v.role), v.role).not.toMatch(/Fighter|Freight|Light|Heavy|Medium|Starter|Mining|Gun|Carrier|Snub|Stealth|Touring|Salvage|Refueling/);
    expect(nomRole('Starter / Light Freight')).toBe('Débutant / Transport léger');
    expect(nomRole('Rôle nouveau')).toBe('Rôle nouveau');
    expect(nomRole(null)).toBeNull();
  });
});

describe('flotte gardée sur le PC', () => {
  it('rien, JSON coupé ou autre chose : flotte vide', () => {
    for (const b of [null, '', '{"flotte":[', '12', '"x"', '{}', '{"flotte":{}}', 'null']) expect(lireFlotte(b)).toEqual([]);
  });
  it('lignes abîmées : réparées si le modèle est là, écartées sinon, clés uniques, et le bilan ne plante pas', () => {
    const l = lireFlotte(JSON.stringify({ flotte: [null, 3, { cle: 'a' }, { id: 'DRAK_Cutlass_Black' }, { cle: 'a', id: 'DRAK_Cutlass_Black', choix: null, surnom: 4 },
      { cle: 'a', id: 'RSI_Hermes', choix: { 0: 12, x: 'y', 1: 'KLWE_LaserRepeater_S4' } }] }));
    expect(l).toHaveLength(3);
    expect(new Set(l.map((x) => x.cle)).size).toBe(3);
    expect(l[1]).toMatchObject({ surnom: '', note: '', choix: {} });
    expect(l[2].choix).toEqual({ 1: 'KLWE_LaserRepeater_S4' });
    expect(lignesFlotte(ars, l)).toHaveLength(3);
  });
  it('relit une liste nue et rend telle quelle une flotte saine', () => {
    const saine = ajouter([], ars.vaisseau('RSI_Hermes')!, 'k', 5);
    expect(lireFlotte(JSON.stringify({ flotte: saine }))).toEqual(saine);
    expect(lireFlotte(JSON.stringify(saine))).toEqual(saine);
  });
});

describe('flotte', () => {
  it('se cherche aussi par le rôle en français, sans accent', () => {
    expect(chercherVaisseaux(ars, 'chasseur leger').length).toBeGreaterThan(3);
    expect(correspond('Canon à répétition Attrition\u20111', 'repetition attrition-1')).toBe(true);
  });
  it('recherche par mots, sans accent ni casse', () => {
    expect(chercherVaisseaux(ars, 'cutlass bla')[0].id).toBe('DRAK_Cutlass_Black');
    expect(chercherVaisseaux(ars, '')).toEqual([]);
  });
  it('lignes et total ; un modèle disparu du patch reste listé', () => {
    let flotte = ajouter([], ars.vaisseau('DRAK_Cutlass_Black')!, 'a', 1);
    flotte = [...flotte, { cle: 'b', id: 'Vaisseau_Disparu', surnom: '', note: '', choix: {}, ajouteLe: 2 }];
    const lignes = lignesFlotte(ars, flotte);
    expect(lignes).toHaveLength(2);
    expect(lignes.find((l) => l.possede.cle === 'b')!.bilan).toBeNull();
    const t = totalFlotte(lignes);
    expect(t.vaisseaux).toBe(2);
    expect(t.places).toBe(3);
    expect(t.dps).toBeGreaterThan(0);
  });
});

describe('paquet 5.0.0 : valeurs de remplissage du jeu', () => {
  it('toute arme a un dégât réel (les armes à distorsion le portent dans l’explosion du projectile)', () => {
    for (const a of paquet.armes) {
      const valeurs = Object.values((a.degats_tir ?? a.degats_s ?? {}) as Record<string, number>);
      expect(valeurs.some((v) => v >= 0.001), a.id).toBe(true);
    }
    const suckerpunch = paquet.armes.find((a) => a.id === 'JOKR_DistortionCannon_S1')!;
    expect(suckerpunch.degats_tir).toEqual({ distorsion: 81 });
  });
  it('ne garde aucun composant factice', () => {
    expect(JSON.stringify(paquet).toLowerCase()).not.toContain('_fake');
  });
});
