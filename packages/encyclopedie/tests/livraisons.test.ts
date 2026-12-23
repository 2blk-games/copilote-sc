// Tests sur le vrai paquet 5.0.0 des contrats de transport.
import { describe, expect, it } from 'vitest';
import paquetBrut from '../../../donnees/patchs/5.0.0/livraisons.json';
import { astreDuFichier, enCommun, filtrer, frequentation, nomMarchandise, lieuxDeLAstre, replier, surRoute, tournees, zonesLivraison, RANGS_TRANSPORT, type PaquetLivraisons } from '../src/index';

const p = paquetBrut as unknown as PaquetLivraisons;
const lieu = (nom: string) => p.lieux.findIndex((l) => l.nom === nom);

describe('paquet des livraisons', () => {
  it('porte sa source, sa date, sa version et sa confiance', () => {
    expect(p.version_jeu).toBe('5.0.0');
    expect(p.source).toBe('datacore-local');
    expect(p.confiance).toBe('moyenne');
    expect(p.lu_le).toMatch(/^2026-/);
  });
  it('ne renvoie que vers des lieux nommés qui existent', () => {
    expect(p.contrats.length).toBeGreaterThan(500);
    for (const c of p.contrats) {
      expect(c.departs.length).toBeGreaterThan(0);
      expect(c.arrivees.length).toBeGreaterThan(0);
      for (const g of [...c.departs, ...c.arrivees]) {
        expect(g.length).toBeGreaterThan(0);
        for (const i of g) expect(p.lieux[i]?.nom).toBeTruthy();
      }
    }
  });
  it('n’emploie que des rangs connus', () => {
    for (const c of p.contrats) if (c.rang) expect(RANGS_TRANSPORT).toContain(c.rang);
  });
});

describe('tournées', () => {
  it('regroupe les contrats qui partent d’Everus Harbor par destination possible', () => {
    const everus = lieu('Everus Harbor');
    expect(everus).toBeGreaterThanOrEqual(0);
    const t = tournees(p, everus, 'depart');
    expect(t.length).toBeGreaterThan(1);
    const total = t.reduce((s, g) => s + g.contrats.length, 0);
    expect(total).toBe(frequentation(p)[everus].departs);
    for (const g of t) for (const c of g.contrats) expect(c.departs.some((d) => d.includes(everus))).toBe(true);
    // Un même contrat n'apparaît que dans un groupe.
    expect(new Set(t.flatMap((g) => g.contrats.map((c) => c.id))).size).toBe(total);
    // Les groupes sûrs des deux côtés viennent d'abord.
    const rang = (g: (typeof t)[number]) => (g.sur ? 2 : 0) + (g.autre_sur ? 1 : 0);
    for (let i = 1; i < t.length; i++) expect(rang(t[i - 1])).toBeGreaterThanOrEqual(rang(t[i]));
  });
  it('marche aussi par lieu d’arrivée', () => {
    const cassillo = lieu('HDPC-Cassillo');
    const t = tournees(p, cassillo, 'arrivee');
    expect(t.length).toBeGreaterThan(0);
    for (const g of t) for (const c of g.contrats) expect(c.arrivees.some((d) => d.includes(cassillo))).toBe(true);
  });
  it('filtre par rang, donneur et taille de caisse', () => {
    const debut = filtrer(p, { rang_max: 'Rookie' });
    expect(debut.length).toBeGreaterThan(0);
    expect(debut.length).toBeLessThan(p.contrats.length);
    expect(debut.every((c) => !c.rang || ['Trainee', 'Rookie'].includes(c.rang))).toBe(true);
    expect(filtrer(p, { caisse_max: 4 }).every((c) => (c.scu_max_caisse ?? 0) <= 4)).toBe(true);
    expect(filtrer(p, { donneur: 'Red Wind Linehaul' }).every((c) => c.donneur === 'Red Wind Linehaul')).toBe(true);
    expect(filtrer(p).length).toBe(p.contrats.length);
  });
  it('un arrêt fixé ici est sûr, même si le contrat s’arrête aussi ailleurs', () => {
    // Retrait à [69] puis à un lieu parmi [93, 94, 105] : on passe toujours par 69, pas toujours par 93.
    const c = p.contrats.find((x) => x.nom_interne === 'HaulCargo_Multi2ToSingle_Interstellar_Medium_Souv')!;
    expect(c.departs[0]).toHaveLength(1);
    expect(tournees(p, c.departs[0][0], 'depart', [c])[0].sur).toBe(true);
    expect(tournees(p, c.departs[1][0], 'depart', [c])[0].sur).toBe(false);
  });
  it('dit combien d’arrêts il y a à l’autre bout : deux livraisons fixes ne sont pas « un lieu parmi 2 »', () => {
    const c = p.contrats.find((x) => x.nom_interne === 'HaulCargo_SingleToMulti_Interstellar_Bulk_AltUnpro_Trit')!;
    const [t] = tournees(p, c.departs[0][0], 'depart', [c]);
    expect([t.autres.length, t.arrets_autres]).toEqual([2, [2, 2]]);
  });
  it('départage les lieux de même nom', () => {
    const memes = p.lieux.filter((l) => l.nom === 'Windfall');
    expect(memes.length).toBe(3);
    expect(new Set(memes.map(astreDuFichier)).size).toBe(3);
  });
  it('une ligne repliée ne mélange ni le nombre d’arrêts ni le volume', () => {
    const parId = new Map(p.contrats.map((c) => [c.id, c]));
    for (const l of replier(p.contrats)) for (const id of l.ids) {
      const c = parId.get(id)!;
      expect([c.departs.length + c.arrivees.length, c.scu_total ?? null]).toEqual([l.arrets, l.scu_total]);
    }
  });
  it('replie les contrats qui se présentent pareil', () => {
    const lignes = replier(p.contrats);
    expect(lignes.length).toBeLessThan(p.contrats.length);
    expect(lignes.reduce((s, l) => s + l.ids.length, 0)).toBe(p.contrats.length);
  });
  it('dit ce que deux contrats ont en commun', () => {
    const [a, b] = tournees(p, lieu('Everus Harbor'), 'depart')[0].contrats;
    expect(enCommun(a, b).depart).toContain(lieu('Everus Harbor'));
    expect(nomMarchandise('Iron_Ore')).toBe('Minerai de fer');
    expect(nomMarchandise('RantaDung')).toBe('Ranta Dung');
  });
  it('trouve les contrats qui se font sur un trajet donné', () => {
    const a = lieu('Everus Harbor'), b = lieu('Teasa Spaceport');
    const route = surRoute(p, [a], [b]);
    expect(route.length).toBeGreaterThan(0);
    for (const x of route) {
      expect(x.contrat.departs.some((g) => g.includes(a))).toBe(true);
      expect(x.contrat.arrivees.some((g) => g.includes(b))).toBe(true);
      expect(x.departs_ici).toEqual([a]);
      expect(x.depart_sur).toBe(x.departs_possibles === 1);
    }
    // Les trajets fixés des deux côtés passent devant ceux que le serveur peut tirer ailleurs.
    const surs = route.map((x) => x.depart_sur && x.arrivee_sur);
    expect(surs.indexOf(false) === -1 || surs.lastIndexOf(true) < surs.indexOf(false)).toBe(true);
    // Dans l'autre sens, ce ne sont pas les mêmes contrats.
    const retour = surRoute(p, [b], [a]).map((x) => x.contrat.id);
    expect(retour).not.toEqual(route.map((x) => x.contrat.id));
    expect(surRoute(p, [], [b])).toEqual([]);
  });
  it('élargit une zone à un astre et à ses lunes', () => {
    const hurston = lieuxDeLAstre(p, 'Stanton1'), avecLunes = lieuxDeLAstre(p, 'Stanton1', true);
    expect(hurston.length).toBeGreaterThan(0);
    expect(avecLunes.length).toBeGreaterThan(hurston.length);
    for (const i of avecLunes) expect(p.lieux[i].astre).toMatch(/^Stanton1[a-f]?$/);
    const large = surRoute(p, avecLunes, lieuxDeLAstre(p, 'Stanton2', true));
    const etroit = surRoute(p, [lieu('Everus Harbor')], lieuxDeLAstre(p, 'Stanton2', true));
    expect(large.length).toBeGreaterThanOrEqual(etroit.length);
    // Un retrait dont tous les lieux possibles sont dans la zone est sûr, même s'il y en a plusieurs.
    const local = surRoute(p, avecLunes, avecLunes);
    expect(local.some((x) => (x.depart_sur && x.departs_possibles > 1) || (x.arrivee_sur && x.arrivees_possibles > 1))).toBe(true);
  });
  it('propose les alentours des planètes et Pyro comme zones', () => {
    const zones = zonesLivraison(p);
    const hurston = zones.find((z) => z.id === 'alentours:Stanton1')!;
    expect(hurston.lieux).toContain(lieu('Everus Harbor'));
    expect(hurston.lieux.some((i) => p.lieux[i].astre === 'HUR_L1')).toBe(true);
    expect(hurston.lieux.some((i) => p.lieux[i].astre === 'Lorville')).toBe(true);
    expect(zones.find((z) => z.id === 'systeme:Pyro')!.lieux.every((i) => /^(Pyro|Region)/.test(p.lieux[i].astre!))).toBe(true);
    expect(new Set(zones.map((z) => z.id)).size).toBe(zones.length);
  });
});
