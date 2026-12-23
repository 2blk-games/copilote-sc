import { describe, expect, it } from 'vitest';
import paquetBrut from '../../../donnees/patchs/5.0.0/equipement.json';
import {
  Arsenal, ajouter, alpha, armePosee, armesCompatibles, autonomie, bilan, chercherVaisseaux, dps, genrePrincipal,
  lignesFlotte, nettoyerChoix, nomPort, portee, poserPartout, taillesAcceptees, tirsParSeconde, totalFlotte,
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
    expect(nomPort('hardpoint_Left_Wing_Weapon')).toBe('Left Wing Weapon');
  });
});

describe('flotte', () => {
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
