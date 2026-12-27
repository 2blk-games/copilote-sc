import { describe, expect, it } from 'vitest';
import {
  aAnnoncer, bilan, creerMinuteur, decouperSessions, etatMinuteur, lireDuree, mouvements, partager, phraseFin,
  planifier, resumeTexte, COUPURE_MS, dernierEvenement, enPartie, fusionner, lectureComplete, lireMontant, trierMinuteurs, avancementObjectif, depotsParLieu, nomVaisseau, vaisseauxVus, type Contrat, type Ev,
} from '../src/index';

let n = 0;
const ev = (min: number, genre: string, donnees: Record<string, unknown> = {}, sec = 0): Ev => ({
  id: ++n, ts_ms: Date.UTC(2026, 11, 20, 19, min, sec), source: genre === 'solde' || genre === 'lieu' ? 'telemetrie' : 'gamelog', genre, donnees,
});
const M1 = '00000000-0000-4000-8000-0000000000a1';

const journal: Ev[] = [
  ev(0, 'solde', { aUEC: 90_000, ecart: null }), // veille, autre session
  ev(10, 'entree_univers'),
  ev(11, 'solde', { aUEC: 100_000, ecart: null }),
  ev(12, 'lieu', { chemin: ['Stanton', 'microTech', 'New Babbage'] }),
  ev(13, 'achat_boutique', { boutique: 'Kiosk', article: 'Drink_bottle', prix: 40, quantite: 10 }),
  ev(13, 'solde', { aUEC: 99_600, ecart: -400 }, 2),
  ev(15, 'contrat_accepte', { mission_id: M1, titre: 'Cease and Desist', donneur: 'Bill Gallaway' }),
  ev(20, 'quantum_arrivee', { vaisseau: 'DRAK_Clipper' }),
  ev(21, 'lieu', { chemin: ['Stanton', 'microTech', 'Port Tressler'] }),
  ev(40, 'mission_terminee', { mission_id: M1, issue: 'Complete', raison: 'Mission Ended' }),
  ev(40, 'solde', { aUEC: 144_600, ecart: 45_000 }, 5),
  ev(41, 'plan_recu', { nom: 'LifeGuard Refill' }),
  ev(45, 'solde', { aUEC: 143_100, ecart: -1_500 }), // carburant : aucun indice dans le Game.log
  ev(50, 'mission_terminee', { mission_id: 'x', issue: 'Abandon', raison: 'Player left' }),
];

describe('sessions et livre de comptes', () => {
  const sessions = decouperSessions([...journal].reverse(), { enCours: true });
  it('coupe à chaque arrivée dans l’univers, dans l’ordre du temps', () => {
    expect(sessions.length).toBe(2);
    expect(sessions[0].fin).toBe(sessions[0].debut);
    expect(sessions[1].fin).toBeNull();
    expect(sessions[1].evenements[0].genre).toBe('entree_univers');
  });
  it('donne à chaque changement de solde son motif probable', () => {
    const m = mouvements(sessions[1].evenements);
    expect(m.map((x) => [x.ecart, x.motif, x.detail])).toEqual([
      [-400, 'boutique', 'Drink_bottle'],
      [45_000, 'mission', 'Cease and Desist'],
      [-1_500, 'depense', null],
    ]);
  });
  it('ne compte pas une mission abandonnée comme recette', () => {
    const m = mouvements([ev(1, 'mission_terminee', { mission_id: M1, issue: 'Abandon' }), ev(1, 'solde', { aUEC: 10, ecart: 5 }, 1)]);
    expect(m[0].motif).toBe('recette');
  });
  it('fait le bilan de la session en cours', () => {
    const b = bilan(sessions[1], Date.UTC(2026, 11, 20, 20, 10));
    expect(b.dureeS).toBe(3600);
    expect(b.soldeDebut).toBe(100_000);
    expect(b.soldeFin).toBe(143_100);
    expect([b.recettes, b.depenses, b.net, b.parHeure]).toEqual([45_000, 1_900, 43_100, 43_100]);
    expect(b.missions).toEqual({ reussies: 1, autres: 1, titres: ['Cease and Desist'] });
    expect(b.plans).toEqual(['LifeGuard Refill']);
    expect(b.lieux).toEqual(['New Babbage', 'Port Tressler']);
    expect(b.sauts).toBe(1);
    const texte = resumeTexte(b);
    expect(texte).toContain('1 h 00 de jeu');
    expect(texte).toContain('+43 100 aUEC');
    expect(texte).toContain('Cease and Desist');
  });
  it('le temps jeu fermé n’est pas du temps de jeu', () => {
    const H = 60;
    const lundi = [ev(0, 'entree_univers'), ev(1, 'solde', { aUEC: 1000, ecart: null }), ev(60, 'solde', { aUEC: 61_000, ecart: 60_000 })];
    const mercredi = [
      ev(48 * H, 'version_jeu', { version: '5.0.0' }), ev(48 * H, 'branche_jeu', { branche: 'x' }, 1), ev(48 * H + 2, 'entree_univers'),
      ev(48 * H + 12, 'solde', { aUEC: 62_000, ecart: 1000 }), ev(50 * H, 'version_jeu'),
    ];
    const s = decouperSessions([...lundi, ...mercredi]);
    expect(s.length).toBe(2);
    const demain = lundi[0].ts_ms + 72 * 3600_000;
    expect(bilan(s[0], demain)).toMatchObject({ dureeS: 3600, parHeure: 60_000 });
    // Jeu fermé : la dernière session finit à son dernier événement, pas à l’heure qu’il est ni au lancement suivant.
    expect(bilan(s[1], demain)).toMatchObject({ dureeS: 600, net: 1000 });
    expect(bilan(decouperSessions([...lundi, ...mercredi], { enCours: true })[1], mercredi[2].ts_ms + 1800_000).dureeS).toBe(1800);
    expect(dernierEvenement([...lundi, ...mercredi])).toBe(mercredi[3].ts_ms);
    expect(dernierEvenement([mercredi[0]])).toBeNull();
    expect(decouperSessions([])).toEqual([]);
  });
  it('coupe après plus de deux heures sans événement, même sans arrivée dans l’univers', () => {
    expect(decouperSessions([ev(0, 'solde'), ev(120, 'solde')]).length).toBe(1);
    const s = decouperSessions([ev(0, 'solde'), ev(10, 'lieu'), ev(131, 'solde')]);
    expect(s.map((x) => x.evenements.length)).toEqual([2, 1]);
    expect(s[0].fin! - s[0].debut).toBe(600_000);
  });
  it('sait si la partie est en cours, avec un repli sans télémétrie', () => {
    const MIN = 60_000;
    expect(enPartie('pilote', 'connectee', 0, 60 * MIN)).toBe(true);
    expect(enPartie('pilote', 'connectee', 0, COUPURE_MS + 1)).toBe(false);
    expect(enPartie(null, 'connectee', 0, MIN)).toBe(false);
    expect(enPartie(null, 'deconnectee', 0, MIN)).toBe(false);
    expect(enPartie(null, 'inactive', 0, 29 * MIN)).toBe(true);
    expect(enPartie(null, 'connexion', 0, 30 * MIN)).toBe(false);
    expect(enPartie('pilote', 'connectee', null, 0)).toBe(false);
  });
  it('dit quand une session n’a pas été lue en entier', () => {
    const evs = [ev(0, 'entree_univers'), ev(5, 'solde', { aUEC: 5, ecart: 5 }), ev(10, 'entree_univers'), ev(11, 'solde', { aUEC: 6, ecart: 1 })];
    const depuis = lectureComplete([
      { genre: 'solde', total: 900, lus: [evs[3], evs[1]] },
      { genre: 'mission_suivie', total: 9000, lus: [evs[3]] }, // sans effet sur le bilan
      { genre: 'entree_univers', total: 2, lus: [evs[0], evs[2]] },
    ]);
    expect(depuis).toBe(evs[1].ts_ms);
    const s = decouperSessions(evs, { completDepuis: depuis });
    expect(s.map((x) => x.tronquee)).toEqual([true, false]);
    expect(resumeTexte(bilan(s[0], 0))).toContain('partiels');
    expect(resumeTexte(bilan(s[1], 0))).not.toContain('partiels');
    expect(lectureComplete([{ genre: 'solde', total: 1, lus: [evs[1]] }])).toBeNull();
  });
  it('réunit les lectures du journal sans doublon', () => {
    const [a, b, c] = [ev(0, 'solde'), ev(1, 'solde'), ev(2, 'solde')];
    expect(fusionner([a, b], [b, c, c])).toEqual([a, b, c]);
    const connus = [a, b];
    expect(fusionner(connus, [b])).toBe(connus);
  });
  it('une session finie s’arrête à son dernier événement, sans gain horaire si elle est trop courte', () => {
    const b = bilan(sessions[0], Date.now());
    expect(b.fin).toBe(sessions[0].debut);
    expect(b.net).toBe(0);
    expect(bilan({ debut: 0, fin: 60_000, evenements: [] }, 0).parHeure).toBeNull();
  });
});

describe('partage d’équipage', () => {
  it('rembourse les frais puis partage selon les parts, l’arrondi reste à la caisse', () => {
    const p = partager(100_000, 10_000, [{ nom: 'Nate', parts: 1 }, { nom: 'Ami', parts: 1 }, { nom: 'Pilote', parts: 1 }], 0);
    expect(p.aPartager).toBe(90_000);
    expect(p.lignes.map((l) => l.montant)).toEqual([30_000, 30_000, 30_000]);
    expect(p.lignes.map((l) => l.aVirer)).toEqual([0, 30_000, 30_000]);
    const q = partager(100, 0, [{ nom: 'A', parts: 2 }, { nom: 'B', parts: 1 }], 1);
    expect(q.lignes.map((l) => l.montant)).toEqual([66, 34]);
    expect(q.reste).toBe(1);
    expect(q.lignes.reduce((s, l) => s + l.montant, 0)).toBe(100);
    expect(q.lignes.map((l) => l.aVirer)).toEqual([66, 0]);
  });
  it('ne partage rien si les frais dépassent les gains ou sans part', () => {
    expect(partager(500, 900, [{ nom: 'A', parts: 1 }]).aPartager).toBe(0);
    expect(partager(500, 0, [{ nom: 'A', parts: 0 }]).lignes[0].montant).toBe(0);
    expect(partager(500, 0, []).lignes).toEqual([]);
  });
});

describe('montants en aUEC', () => {
  it('lit les milliers, les abréviations et ignore les décimales', () => {
    for (const s of ['1.500.000', '1 500 000', '1\u00a0500\u202f000', "1'500’000", '1500000', '1,5M', '1.5 m', '1,5 million', '1,500,000', '1 500 000 aUEC', '1.500.000,75', '1500k'])
      expect(lireMontant(s), s).toBe(1_500_000);
    expect(lireMontant('48.000')).toBe(48_000);
    expect(lireMontant('48.50')).toBe(48);
    expect(lireMontant('1500,99')).toBe(1500);
    expect(lireMontant('250k')).toBe(250_000);
    expect(lireMontant('2 mille')).toBe(2000);
    for (const s of ['', 'abc', ',', 'k', '.']) expect(lireMontant(s), s).toBe(0);
  });
});

describe('minuteurs', () => {
  it('lit les durées tapées à la main', () => {
    expect(lireDuree('90')).toBe(5400);
    expect(lireDuree('1h30')).toBe(5400);
    expect(lireDuree('1 h 30 min')).toBe(5400);
    expect(lireDuree('2j 4h')).toBe(187_200);
    expect(lireDuree('45m')).toBe(2700);
    expect(lireDuree('30s')).toBe(30);
    expect(lireDuree('1:30:00')).toBe(5400);
    expect(lireDuree('12:30')).toBe(45_000);
    expect(lireDuree('1,5 h')).toBe(5400);
    expect(lireDuree('3 heures 20 minutes')).toBe(12_000);
    expect(lireDuree('1j2')).toBe(93_600);
    for (const faux of ['', 'bientôt', '0', '-5', 'h', '1x']) expect(lireDuree(faux)).toBeNull();
  });
  it('compte à rebours, trie et annonce une seule fois', () => {
    const a = creerMinuteur('a', 'raffinage', 'Quantainium', 'ARC-L1', 3600, 0);
    const b = creerMinuteur('b', 'vaisseau', 'Prospector', '', 600, 0);
    expect(etatMinuteur(a, 900_000)).toEqual({ restantS: 2700, part: 0.25, fini: false });
    expect(etatMinuteur(b, 900_000).fini).toBe(true);
    expect(trierMinuteurs([a, b], 300_000).map((m) => m.id)).toEqual(['b', 'a']);
    expect(trierMinuteurs([b, a], 900_000).map((m) => m.id)).toEqual(['a', 'b']);
    expect(aAnnoncer([a, b], 900_000).map((m) => m.id)).toEqual(['b']);
    expect(aAnnoncer([a, { ...b, annonce: true }], 900_000)).toEqual([]);
    expect(phraseFin(a)).toBe('Raffinage terminé à ARC-L1 : Quantainium');
    expect(phraseFin(b)).toBe('Prospector est prêt');
  });
});

describe('tournée de transport', () => {
  const lot = (id: string, scu: number, de: string, vers: string, etat: Partial<{ charge: boolean; livre: boolean }> = {}) =>
    ({ id, marchandise: 'Titane', scu, de, vers, charge: false, livre: false, ...etat });
  const km: Record<string, number> = { 'A|B': 10, 'A|C': 50, 'B|C': 20, 'A|D': 5, 'B|D': 12, 'C|D': 60 };
  const distance = (a: string, b: string) => km[[a, b].sort().join('|')] ?? null;
  const contrats: Contrat[] = [
    { id: 'c1', nom: 'Covalex 1', recompense: 40_000, lots: [lot('l1', 8, 'A', 'B'), lot('l2', 4, 'A', 'C')] },
    { id: 'c2', nom: 'Covalex 2', recompense: 25_000, lots: [lot('l3', 6, 'B', 'C')] },
  ];
  it('fusionne les contrats en arrêts, en chargeant avant de livrer', () => {
    const t = planifier(contrats, { depart: 'D', distance });
    expect(t.arrets.map((a) => a.lieu)).toEqual(['A', 'B', 'C']);
    expect(t.arrets[0].charger.map((l) => l.lot)).toEqual(['l1', 'l2']);
    expect(t.arrets[1].livrer.map((l) => l.lot)).toEqual(['l1']);
    expect(t.arrets[1].charger.map((l) => l.lot)).toEqual(['l3']);
    expect(t.arrets.map((a) => a.scuApres)).toEqual([12, 10, 0]);
    expect([t.scuMax, t.km, t.recompense, t.lotsRestants]).toEqual([12, 35, 65_000, 3]);
  });
  it('à distance inconnue, va d’abord là où il y a le plus à faire ; une distance connue passe devant', () => {
    const c: Contrat[] = [{ id: 'c', nom: '', recompense: 0, lots: [lot('a', 1, 'X', 'Z'), lot('b', 1, 'Y', 'Z'), lot('c', 1, 'Y', 'Z')] }];
    expect(planifier(c, { depart: 'D', distance }).arrets[0].lieu).toBe('Y');
    expect(planifier(c, { depart: 'D', distance: (_, v) => (v === 'X' ? 1e14 : null) }).arrets[0].lieu).toBe('X');
    expect(planifier(c, { depart: 'D', distance: () => 7 }).arrets[0].lieu).toBe('Y');
  });
  it('respecte la capacité de la soute, quitte à repasser', () => {
    const t = planifier(contrats, { depart: 'A', capacite: 8, distance });
    expect(t.scuMax).toBeLessThanOrEqual(8);
    expect(t.arrets.flatMap((a) => a.livrer).map((l) => l.lot).sort()).toEqual(['l1', 'l2', 'l3']);
    expect(planifier(contrats, { capacite: 5 }).tropGros.map((l) => l.lot)).toEqual(['l1', 'l3']);
  });
  it('reprend en cours de route et ignore casse, accents et lots livrés', () => {
    const enCours: Contrat[] = [
      { id: 'c1', nom: '', recompense: 10, lots: [lot('l1', 8, 'A', 'Port Tressler', { charge: true }), lot('l2', 4, 'A', 'port  tressler'), lot('l9', 1, 'A', 'B', { charge: true, livre: true })] },
    ];
    const t = planifier(enCours);
    expect(t.arrets.map((a) => [a.lieu, a.livrer.length, a.charger.length])).toEqual([['Port Tressler', 1, 0], ['A', 0, 1], ['Port Tressler', 1, 0]]);
    expect(t.km).toBeNull();
    expect(planifier([{ id: 'x', nom: '', recompense: 5, lots: [lot('a', 1, 'A', 'B', { charge: true, livre: true })] }]).recompense).toBe(0);
  });
});

describe('mes affaires', () => {
  it('retrouve où chaque vaisseau a été quitté pour la dernière fois', () => {
    const evs = [
      ev(1, 'lieu', { chemin: ['Stanton', 'microTech', 'New Babbage'] }),
      ev(5, 'vaisseau_quitte', { vaisseau: 'MISC_Prospector' }),
      ev(10, 'vaisseau_quitte', { vaisseau: 'DRAK_Clipper' }),
      ev(10, 'lieu', { chemin: ['Stanton', 'microTech', 'Port Tressler'] }, 3),
      ev(30, 'lieu', { chemin: ['Stanton', 'ArcCorp', 'Area18'] }),
      ev(31, 'vaisseau_quitte', { vaisseau: 'DRAK_Clipper' }),
      ev(40, 'lieu', { chemin: ['Stanton', 'ArcCorp', 'Baijini Point'] }),
    ];
    const v = vaisseauxVus([...evs].reverse());
    expect(v.map((x) => [x.modele, x.constructeur, x.lieu])).toEqual([['Clipper', 'DRAK', 'Area18'], ['Prospector', 'MISC', 'New Babbage']]);
    expect(vaisseauxVus([ev(1, 'vaisseau_quitte', { vaisseau: 'RSI_Aurora_MR' })])[0]).toMatchObject({ modele: 'Aurora MR', lieu: null });
    expect(nomVaisseau('Inconnu')).toEqual({ modele: 'Inconnu', constructeur: '' });
  });
  it('cherche et regroupe les dépôts par lieu', () => {
    const d = (quoi: string, lieu: string) => ({ id: quoi, quoi, quantite: '1', lieu, noteLe: 0 });
    const depots = [d('Armure lourde', 'Port Tressler'), d('Quantainium raffiné', 'ARC-L1'), d('Fusil P4', 'port tressler')];
    expect(depotsParLieu(depots).map((g) => [g.lieu, g.depots.length])).toEqual([['ARC-L1', 1], ['Port Tressler', 2]]);
    expect(depotsParLieu(depots, 'tressler armure').flatMap((g) => g.depots.map((x) => x.quoi))).toEqual(['Armure lourde']);
    expect(depotsParLieu(depots, 'raffine')[0].lieu).toBe('ARC-L1');
  });
  it('dit ce qu’il manque pour un objectif et en combien de temps', () => {
    expect(avancementObjectif(2_000_000, 1_500_000, 250_000)).toEqual({ part: 0.75, manque: 500_000, heures: 2, atteint: false });
    expect(avancementObjectif(100, 150, 10)).toMatchObject({ part: 1, manque: 0, heures: null, atteint: true });
    expect(avancementObjectif(100, null, 10)).toMatchObject({ part: 0, manque: null, heures: null });
    expect(avancementObjectif(100, 10, -5).heures).toBeNull();
  });
});

describe('la soirée du 23 décembre 2026', () => {
  it('retrouve les achats, la mission et les deux sauts, dont un que le jeu n\'a pas écrit', () => {
    const evs = [
      ev(0, 'entree_univers', {}), ev(1, 'solde', { aUEC: 1_053_565, ecart: null }),
      ev(27, 'saut_quantique', { duree_s: 29 }),
      ev(29, 'contrat_accepte', { mission_id: 'm', titre: 'Très Faim' }),
      ev(32, 'achat_boutique', { article: 'Drink_bottle_smoothie_01_a', prix: 7, quantite: 1 }), ev(32, 'solde', { aUEC: 1_053_558, ecart: -7 }, 1),
      ev(39, 'quantum_arrivee', { vaisseau: 'DRAK_Clipper' }), ev(39, 'saut_quantique', { duree_s: 40 }, 1),
      ev(42, 'mission_terminee', { mission_id: 'm', issue: 'Complete' }),
    ];
    const b = bilan(decouperSessions(evs)[0], Date.UTC(2026, 11, 20, 19, 43));
    expect([b.sauts, b.soldeDebut, b.soldeFin, b.net]).toEqual([2, 1_053_565, 1_053_558, -7]);
    expect(b.mouvements[0]).toMatchObject({ motif: 'boutique', detail: 'Drink_bottle_smoothie_01_a' });
    expect(b.missions.titres).toEqual(['Très Faim']);
  });
});
