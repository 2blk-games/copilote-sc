// Les scènes de l'aperçu : un état en direct plausible par situation de jeu.
// Forme : packages/domaine/src/etat.ts. Les valeurs sont inventées, elles servent seulement à remplir les écrans.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const MIN = 60_000;

const NOMINAL = { pwr: 'normal', wpn: 'normal', thr: 'normal', shld: 'normal', cool: 'normal', qdrv: 'normal', radr: 'normal', prox: 'normal', hit: 'normal', misl: 'normal' };
const ENERGIE = { centrales: true, moteurs: true, armes: true, refroidissement: true, supportVie: true, gravite: true, capteurs: true, generateursBoucliers: true, emetteursBoucliers: true };

const pied = (p = {}) => ({ sante: 1, oxygene: 0.96, faim: 0.74, soif: 0.58, temperatureC: 37, poulsBpm: 74, intoxication: 0, graviteG: 1, exterieurC: 31, radiation: 0.1, respirable: true, ...p });
/** Une armure moyenne avec un casque léger : les classes que le Game.log annonce, du casque à la combinaison. */
const TENUE = [['casque', 'outlaw_legacy_armor_light_helmet_01_04_04'], ['torse', 'cds_combat_medium_core_04_01_01'], ['bras', 'cds_combat_medium_arms_04_01_01'],
  ['jambes', 'cds_combat_medium_legs_04_01_01'], ['sac', 'cds_combat_medium_backpack_02_01_01'], ['combinaison', 'rsi_odyssey_undersuit_01_01_01']].map(([emplacement, classe]) => ({ emplacement, classe }));
export const CLE_TENUE = TENUE.map((p) => p.classe).join('+');
const vol = (v = {}) => ({
  vitesseMs: 236, altitudeM: null, altitudeRadarM: null, vitesseVerticaleMs: 0, cap: 128, g: 1.1, gMax: 1.8, hydrogene: 0.81, quantumCarburant: 0.68,
  boostReserves: 1, boostEngage: false, boostCritique: false, atterri: false, train: 'rentre', decouple: false, croisiere: false, ...v,
});
const vaisseau = (v = {}) => ({
  nom: 'RSI Hermes', classe: 'RSI_Hermes', constructeur: 'Roberts Space Industries', coque: 1, boucliers: { niveau: 1, faces: [1, 1, 1, 1] },
  energie: { ...ENERGIE }, modeMaitre: 'nav', lumieres: true, portes: { ouvertes: false, verrouillees: true }, ...v,
});
const armes = (a = {}) => ({
  groupe: 'Toutes les armes',
  liste: ['CF-337 Panther', 'CF-337 Panther', 'M6A Cannon', 'M6A Cannon'].map((nom, i) => ({ nom, alimentee: true, prete: i !== 3, dansGroupe: true })),
  leurres: [{ genre: 'leurre', quantite: 14 }, { genre: 'brouillage', quantite: 8 }], ...a,
});

/** Un contrat qui rapporte des plans, choisi dans le paquet missions.json par faux-jeu.mjs. */
const contrats = (contratId) => [
  { missionId: 'm1', contratId, titre: 'Cease and Desist (Bill Gallaway)', donneur: 'Foxwell Enforcement', objectif: 'Neutraliser les 6 cibles près de Magda', objectifs: [{ id: 'a', texte: 'Neutraliser les 6 cibles près de Magda', fait: false }], reperes: [], achats: [] },
  { missionId: 'm2', contratId: null, titre: 'Livraison : composants médicaux', donneur: 'Covalex Shipping', objectif: 'Livrer 4 caisses à Area18', objectifs: [{ id: 'b', texte: 'Livrer 4 caisses à Area18', fait: false }], reperes: [], achats: [] },
];

const base = (maintenant, contratId) => ({
  mode: 'live', contexte: 'pilote', operateur: 'vol', menuOuvert: false,
  connexions: { telemetrie: 'connectee', gamelog: 'lecture' }, versionJeu: '5.0.0',
  lieu: { chemin: ['Stanton', 'Hurston', 'Lorville'], juridiction: 'Hurston Dynamics', armistice: false, crimeStat: 0, source: 'telemetrie' },
  solde: { aUEC: 1_284_500, debutSession: 1_250_000 },
  mission: { titre: 'Livraison : composants médicaux', donneur: 'Covalex Shipping', objectif: 'Livrer 4 caisses à Area18', faits: 1, total: 3, finLe: maintenant + 42 * MIN },
  contrats: contrats(contratId),
  quantum: { etat: 'pret', destination: null, etaS: null, distanceM: null, armement: 1, calibrage: null },
  vaisseau: vaisseau(), vehiculeSol: null, pied: pied(), autonomie: { oxygeneS: null, faimMin: 160, soifMin: 85, combinaison: null }, tenue: TENUE, blessures: [], vol: vol(), alarmes: { ...NOMINAL }, armes: null,
  actionsDisponibles: true, commerce: null, approche: null, dernierPose: null,
});

export const SCENES = {
  vide: () => ({
    mode: 'live', contexte: null, operateur: null, menuOuvert: false, vehiculeSol: null, autonomie: null, pied: null, tenue: null, blessures: [], vol: null, alarmes: null, armes: null, actionsDisponibles: false, commerce: null,
    connexions: { telemetrie: 'connexion', gamelog: 'introuvable' }, versionJeu: null, lieu: null, solde: null, mission: null, contrats: [], quantum: null, vaisseau: null,
  }),
  croisiere: (m, c) => ({ ...base(m, c), vol: vol({ vitesseMs: 912, croisiere: true, altitudeM: 18_400, altitudeRadarM: 17_900, vitesseVerticaleMs: 42 }) }),
  combat: (m, c) => ({
    ...base(m, c), operateur: 'combat', lieu: { chemin: ['Stanton', 'ArcCorp'], juridiction: 'ArcCorp', armistice: false, crimeStat: 1, source: 'telemetrie' },
    vaisseau: vaisseau({ coque: 0.64, boucliers: { niveau: 0.47, faces: [0.18, 0.82, 0.41, 0.9] }, modeMaitre: 'scm' }),
    vol: vol({ vitesseMs: 214, g: 5.3, gMax: 7.1, boostReserves: 0.34, boostEngage: true, hydrogene: 0.44 }), pied: pied({ sante: 0.82, poulsBpm: 128 }),
    alarmes: { ...NOMINAL, shld: 'mineur', hit: 'mineur', misl: 'mineur' }, armes: armes(),
  }),
  missile: (m, c) => ({ ...SCENES.combat(m, c), alarmes: { ...NOMINAL, shld: 'mineur', hit: 'majeur', misl: 'majeur' } }),
  // Moteurs touchés, refroidissement en alerte grave.
  pannes: (m, c) => ({
    ...SCENES.combat(m, c), vaisseau: vaisseau({ coque: 0.38, boucliers: { niveau: 0.47, faces: [0.18, 0.82, 0.41, 0.9] }, modeMaitre: 'scm' }),
    alarmes: { ...NOMINAL, thr: 'mineur', cool: 'majeur', wpn: 'majeur', hit: 'mineur' },
  }),
  quantum: (m, c) => ({
    ...base(m, c), lieu: { chemin: ['Stanton'], juridiction: null, armistice: false, crimeStat: 0, source: 'telemetrie' },
    quantum: { etat: 'voyage', destination: 'ArcCorp', etaS: 94, distanceM: 24_600_000_000, armement: 1, calibrage: 1 }, vol: vol({ vitesseMs: 0, quantumCarburant: 0.52 }),
  }),
  pose: (m, c) => ({
    ...base(m, c), pied: pied({ poulsBpm: 0 }), vol: vol({ vitesseMs: 0, atterri: true, train: 'sorti', altitudeM: 12, altitudeRadarM: 0, g: 1, hydrogene: null }),
    vaisseau: vaisseau({ boucliers: { niveau: 0, faces: [0, 0, 0, 0] }, energie: { ...ENERGIE, armes: false, moteurs: false, generateursBoucliers: false, emetteursBoucliers: false }, portes: { ouvertes: true, verrouillees: false }, lumieres: false }),
    lieu: { chemin: ['Stanton', 'Hurston', 'Lorville'], juridiction: 'Hurston Dynamics', armistice: true, crimeStat: 0, source: 'telemetrie' },
  }),
  // En train de se poser, train sorti ; puis le posé qui vient de finir, moteurs encore allumés.
  approche: (m, c) => ({
    ...base(m, c), vaisseau: vaisseau({ modeMaitre: 'scm' }), approche: { hauteurM: 47, descenteMs: 3.4, reposConnu: true },
    vol: vol({ vitesseMs: 6, altitudeM: 160, altitudeRadarM: 51, vitesseVerticaleMs: -3, train: 'sorti', g: 1 }),
  }),
  touche: (m, c) => ({
    ...base(m, c), vaisseau: vaisseau({ modeMaitre: 'scm' }), vol: vol({ vitesseMs: 0, atterri: true, train: 'sorti', altitudeM: 12, altitudeRadarM: 4, g: 1 }),
    dernierPose: { le: m - 1500, nom: 'RSI Hermes', classe: 'RSI_Hermes', descenteMs: 0.8, deriveMs: 0.2, rebonds: 0, coquePerdue: 0, reposM: 4.2 },
  }),
  // Assis, moteurs allumés, porte oubliée et hydrogène bas.
  depart: (m, c) => ({
    ...base(m, c), vaisseau: vaisseau({ portes: { ouvertes: true, verrouillees: false } }), vol: vol({ vitesseMs: 0, atterri: true, train: 'sorti', altitudeM: 12, altitudeRadarM: 4, g: 1, hydrogene: 0.3 }),
  }),
  pied: (m, c) => ({
    ...base(m, c), contexte: 'pied', operateur: null, vaisseau: null, vol: null, alarmes: null, quantum: null, pied: pied({ sante: 0.86, faim: 0.44, soif: 0.21, poulsBpm: 92 }),
    lieu: { chemin: ['Stanton', 'ArcCorp', 'Area18'], juridiction: 'ArcCorp', armistice: true, crimeStat: 0, source: 'telemetrie' },
  }),
  blesse: (m, c) => ({
    ...SCENES.pied(m, c), pied: pied({ sante: 0.46, faim: 0.64, soif: 0.51, poulsBpm: 118 }),
    blessures: [{ partie: 'bras_gauche', gravite: 1, vueLe: m - 3 * MIN }, { partie: 'torse', gravite: 2, vueLe: m - 2 * MIN }, { partie: 'jambe_droite', gravite: 3, vueLe: m - MIN }],
  }),
  // Dehors, sur microTech : le casque lâche avant le reste.
  froid: (m, c) => ({
    ...SCENES.pied(m, c), pied: pied({ sante: 0.94, poulsBpm: 104, exterieurC: -44, temperatureC: 36, respirable: true }),
    lieu: { chemin: ['Stanton', 'microTech'], juridiction: 'microTech', armistice: false, crimeStat: 0, source: 'telemetrie' },
  }),
  fournaise: (m, c) => ({
    ...SCENES.froid(m, c), pied: pied({ sante: 0.71, poulsBpm: 131, exterieurC: 164, temperatureC: 38.6, radiation: 210, respirable: false }),
    lieu: { chemin: ['Stanton', 'Hurston', 'Aberdeen'], juridiction: null, armistice: false, crimeStat: 0, source: 'telemetrie' },
  }),
  // En saut vers une lune trop chaude pour la tenue portée.
  hostile: (m, c) => ({ ...SCENES.quantum(m, c), quantum: { etat: 'voyage', destination: 'Daymar', etaS: 94, distanceM: 24_600_000_000, armement: 1, calibrage: 1 } }),
  minage: (m, c) => ({
    ...base(m, c), operateur: 'minage', vaisseau: vaisseau({ nom: 'MISC Prospector', classe: 'MISC_Prospector', constructeur: 'Musashi Industrial and Starflight Concern', boucliers: { niveau: 1, faces: [1] } }),
    lieu: { chemin: ['Stanton', 'Hurston', 'Aberdeen'], juridiction: 'Hurston Dynamics', armistice: false, crimeStat: 0, source: 'telemetrie' }, vol: vol({ vitesseMs: 3, altitudeM: 240, altitudeRadarM: 34 }),
  }),
  // Au volant d'un ROC, comme le jeu le montre : aucun bloc véhicule, seulement le siège.
  roc: (m, c) => ({
    ...base(m, c), operateur: 'minage', vaisseau: null, vol: null, alarmes: null, quantum: null,
    vehiculeSol: { nom: 'Greycat ROC', classe: 'GRIN_ROC', role: 'Exploitation minière légère', minage: true, conduite: true, siege: 'GRIN_ROC_Seat_Driver' },
    pied: pied({ oxygene: 1, exterieurC: -12, respirable: false }), autonomie: { oxygeneS: null, faimMin: 160, soifMin: 85, combinaison: { depuisMin: 7, resteMin: 5 } },
    lieu: { chemin: ['Stanton', 'Crusader', 'Daymar'], juridiction: 'Crusader Industries', armistice: false, crimeStat: 0, source: 'telemetrie' },
  }),
  ursa: (m, c) => ({
    ...SCENES.roc(m, c), operateur: 'vol', vehiculeSol: { nom: 'RSI Ursa', classe: null, role: null, minage: false, conduite: true, siege: 'RSI_Ursa_Rover_SCItem_Seat_Pilot' },
    autonomie: { oxygeneS: null, faimMin: 160, soifMin: 85, combinaison: { depuisMin: 7, resteMin: null } },
  }),
  // Dehors, réserve finie : l'oxygène du sang tombe.
  asphyxie: (m, c) => ({
    ...SCENES.roc(m, c), contexte: 'pied', operateur: null, vehiculeSol: null, pied: pied({ oxygene: 0.62, poulsBpm: 126, exterieurC: -12, respirable: false }),
    autonomie: { oxygeneS: 40, faimMin: 160, soifMin: 22, combinaison: { depuisMin: 12, resteMin: null } },
  }),
  // « Très affamé » de Wikelo, tel que le jeu l'annonce : à la première étape, un objet déjà acheté.
  wikelo: (m, c) => ({
    ...SCENES.pied(m, c), lieu: { chemin: ['Stanton', 'microTech', 'Port Tressler'], juridiction: 'microTech', armistice: true, crimeStat: 0, source: 'telemetrie' },
    mission: { titre: 'Très faim', donneur: 'Wikelo', objectif: 'Livrer 0/1 Smoothie aux fruits rouges à Wikelo', faits: 0, total: 2, finLe: null },
    contrats: [{
      missionId: 'w1', contratId: '2597ef18-f1d5-4d97-bba4-8b6f900ded50', titre: 'Très faim', donneur: 'Wikelo', objectif: 'Livrer 0/1 Smoothie aux fruits rouges à Wikelo',
      objectifs: [{ id: 'dropoff_x_0', texte: 'Livrer 0/1 Smoothie aux fruits rouges à Wikelo', fait: false }, { id: 'dropoff_x_1', texte: 'Livrer 0/1 Glace légère d’Ermer Family Farms à Wikelo', fait: false }],
      reperes: [], achats: [{ objet: '7441f131-fa39-452c-89a7-ef23b41fee52', quantite: 1 }],
    }, ...contrats(c)],
  }),
  cargaison: (m, c) => ({ ...base(m, c), commerce: { scuABord: 96, dernier: 'achat', dernierLe: m - 4 * MIN } }),
  menu: (m, c) => ({ ...base(m, c), menuOuvert: true }),
  gamelog: (m, c) => ({
    ...SCENES.vide(), connexions: { telemetrie: 'deconnectee', gamelog: 'lecture' }, versionJeu: '5.0.0', contrats: contrats(c),
    lieu: { chemin: ['TheCollectorAsteroid_Stanton4'], juridiction: null, armistice: false, crimeStat: 0, source: 'gamelog' },
    mission: { titre: 'Cease and Desist (Bill Gallaway)', donneur: '', objectif: 'Go to Deathrite Lab', faits: 0, total: 0, finLe: null },
  }),
  demo: (m, c) => ({ ...SCENES.combat(m, c), mode: 'demo', connexions: { telemetrie: 'inactive', gamelog: 'lecture' } }),
};

/** Les derniers événements du journal, du plus récent au plus ancien : une partie en cours et cinq anciennes. */
export function evenements(maintenant) {
  const solde = (min, ecart) => [min, 'telemetrie', 'solde', { ecart }];
  const l = [
    solde(0.4, 34_500), [0.5, 'gamelog', 'mission_terminee', { mission_id: 'm0', issue: 'Complete' }],
    [1, 'gamelog', 'objectif_termine', { texte: 'Livrer 2 caisses à Lorville' }],
    [2.6, 'gamelog', 'vaisseau_quitte', { vaisseau: 'RSI_Hermes' }],
    [2.8, 'telemetrie', 'pose', { vaisseau: 'RSI Hermes', classe: 'RSI_Hermes', lieu: 'Lorville', rebonds: 0, descente_ms: 0.8, derive_ms: 0.2, coque_perdue: 0, repos_m: 4.2 }],
    [35, 'telemetrie', 'pose', { vaisseau: 'MISC Prospector', classe: 'MISC_Prospector', lieu: null, rebonds: 1, descente_ms: 4.1, derive_ms: 0.9, coque_perdue: 0.03, repos_m: 2.1 }],
    [3, 'telemetrie', 'lieu', { chemin: ['Stanton', 'Hurston', 'Lorville'] }],
    [5, 'gamelog', 'plan_recu', { nom: 'LifeGuard Refill' }],
    [7, 'gamelog', 'quantum_arrivee', { vaisseau: 'RSI_Hermes' }],
    [9, 'gamelog', 'quantum_route', { vaisseau: 'RSI_Hermes', depart: 'ArcCorp', destination_id: '991533450110' }],
    solde(13.9, -86_400), [14, 'gamelog', 'achat_marchandise', { boutique: 'TDD_Area18', total: 86_400, guid: 'g', quantite_scu: 96, caisses: [[32, 3]] }], [14.5, 'gamelog', 'lieu_inventaire', { code: 'Stanton3_Area18' }],
    [18, 'gamelog', 'contrat_accepte', { mission_id: 'm', titre: 'Cease and Desist (Bill Gallaway)' }],
    [22, 'telemetrie', 'mission_suivie', { titre: 'Livraison : composants médicaux' }],
    solde(26, 101_088), [26.1, 'gamelog', 'vente_marchandise', { boutique: 'TDD_Lorville', montant: 101_088, guid: 'g', quantite_scu: 96 }], [27, 'gamelog', 'lieu_inventaire', { code: 'Stanton1_Lorville' }],
    solde(31, -40), [31, 'gamelog', 'achat_boutique', { boutique: 'SCShop_Novelty_Kiosk', article: 'Drink_bottle_vestal_01_a', prix: 40 }],
    [36, 'gamelog', 'vaisseau_quitte', { vaisseau: 'MISC_Prospector' }], [36.1, 'telemetrie', 'lieu', { chemin: ['Stanton', 'ArcCorp', 'Area18'] }],
    [40, 'gamelog', 'lieu_inventaire', { code: 'TheCollectorAsteroid_Stanton4' }],
    [44, 'gamelog', 'contrat_accepte', { mission_id: 'm0', titre: 'Livraison : composants médicaux' }],
    solde(44.4, -86_400), [44.5, 'gamelog', 'achat_marchandise', { boutique: 'TDD_Area18', total: 86_400, guid: 'g', quantite_scu: 96, caisses: [[32, 3]] }], [45, 'gamelog', 'lieu_inventaire', { code: 'Stanton3_Area18' }],
    [47, 'gamelog', 'entree_univers', {}],
    [48, 'gamelog', 'version_jeu', { version: '5.0.0' }],
  ];
  // Chaque partie fait un trajet complet (achat à Area18, vente à Lorville) ; seule la partie en cours repart chargée.
  const tout = Array.from({ length: 6 }, (_, k) => l.filter(([m]) => k === 0 || m < 13.5 || m > 14.5).map(([m, ...r]) => [m + k * 60 * 21, ...r])).flat();
  let aUEC = 1_284_500; // on remonte le temps : chaque solde est celui d'après son écart
  return tout.map(([min, source, genre, donnees], i) => {
    const d = genre === 'solde' ? { ...donnees, aUEC } : donnees;
    if (genre === 'solde') aUEC -= donnees.ecart;
    return { id: 1000 - i, ts_ms: Math.round(maintenant - min * MIN), source, genre, version_jeu: '5.0.0', donnees: d };
  });
}

/** Un trajet en cours vers Levski, par la station de portail, avec les noms d'une traduction du jeu. */
export const trajet = () => ({ de: '', vers: '', index: 0, dedans: false, etapes: [
  { nom: 'Porte de Nyx', titre: 'Nyx Gateway', systeme: 'stanton', km: 41_000_000, noms: ['porte de nyx', 'nyx gateway'], autour: [], puis: 'Nyx' },
  { nom: 'Levski', titre: 'Levski', systeme: 'nyx', km: 22_000_000, noms: ['levski'], autour: ['delamar'], puis: null },
] });

/** Le carnet de l'écran Session (stockage local) : minuteurs en cours et finis, tournée, équipage, affaires. */
export function carnet(maintenant) {
  const lot = (id, marchandise, scu, de, vers, charge = false, livre = false) => ({ id, marchandise, scu, de, vers, charge, livre });
  return {
    minuteurs: [
      { id: 'a', genre: 'raffinage', nom: 'Quantainium, 32 SCU', lieu: 'ARC-L1', debut: maintenant - 95 * MIN, fin: maintenant + 47 * MIN, annonce: false },
      { id: 'b', genre: 'vaisseau', nom: 'Prospector', lieu: 'Area18', debut: maintenant - 4 * MIN, fin: maintenant + 3 * MIN, annonce: false },
      { id: 'c', genre: 'rendezvous', nom: 'Départ en groupe', lieu: 'Seraphim Station', debut: maintenant - 30 * MIN, fin: maintenant + 26 * 60 * MIN, annonce: false },
      { id: 'd', genre: 'raffinage', nom: 'Laranite', lieu: 'HUR-L2', debut: maintenant - 200 * MIN, fin: maintenant - 12 * MIN, annonce: false },
    ],
    contrats: [
      { id: 'c1', nom: 'Livraison : composants médicaux', recompense: 62_000, lots: [lot('l1', 'Medical Supplies', 24, 'Lorville', 'Area18', true), lot('l2', 'Medical Supplies', 16, 'Lorville', 'Port Tressler')] },
      { id: 'c2', nom: 'Fret planétaire moyen', recompense: 88_500, lots: [lot('l3', 'Titane', 48, 'Area18', 'New Babbage'), lot('l4', 'Quartz', 12.5, 'Baijini Point', 'Hangar de Bob')] },
      { id: 'c3', nom: 'Petite course', recompense: 9_000, lots: [lot('l5', 'Aluminium', 4, 'Everus Harbor', 'Lorville', true, true)] },
    ],
    capacite: 96, equipage: [{ nom: 'Moi', parts: 1.5 }, { nom: 'Équipier 1', parts: 1 }, { nom: 'Équipier 2', parts: 1 }], caisse: 0, gains: 184_000, frais: 12_500,
    depots: [['Armure lourde complète', '1', 'Lorville'], ['Or raffiné', '12 SCU', 'ARC-L1'], ['Fusil P4-AR et chargeurs', '6', 'Lorville'], ['Stylos médicaux', '20', 'Area18'], ['Prospector (outils de minage)', '', 'Area18']]
      .map(([quoi, quantite, lieu], i) => ({ id: `d${i}`, quoi, quantite, lieu, noteLe: maintenant - (i + 1) * 9 * 60 * MIN })),
    notes: 'Reprendre la chasse aux plans à Magda. Vendre le quartz avant de partir.', objectif: { nom: 'Prospector', montant: 2_061_000 },
  };
}

/** Les repères de l'écran Entraide : le joueur est posé sur Daymar, dans son repère tournant. */
export function entraide(maintenant, racine) {
  const paquet = (f) => JSON.parse(readFileSync(join(racine, 'donnees/patchs/5.0.0', f), 'utf8'));
  const astre = paquet('carte.json').astres.find((a) => a.id === 'stanton-daymar'), r = paquet('rotations.json').astres.find((a) => a.id === 'stanton-daymar');
  const ici = paquet('carte.json').lieux.find((l) => l.repere === 'stanton-daymar' && l.genre === 'avant_poste').pos_km.map((x) => x * 1000);
  const autour = (dx, dy) => { const p = [ici[0] + dx, ici[1] + dy, ici[2]], k = Math.hypot(...ici) / Math.hypot(...p); return p.map((x) => x * k); };
  const releve = (local, le) => {
    const a = (((le - Date.UTC(2020, 0, 1)) / (r.periode_h * 3_600_000)) % 1) * 2 * Math.PI + (r.phase_deg * Math.PI) / 180;
    return { le, p: [local[0] * Math.cos(a) - local[1] * Math.sin(a) + astre.pos_km[0] * 1000, local[0] * Math.sin(a) + local[1] * Math.cos(a) + astre.pos_km[1] * 1000, local[2] + astre.pos_km[2] * 1000] };
  };
  const repere = (id, type, pos, plus = {}) => ({ id, type, detail: null, nom: '', note: '', de: '', ancre: { systeme: 'stanton', corps: 'stanton-daymar', pos }, approximatif: false, creeLe: maintenant - 50 * MIN, finLe: null, recu: false, ...plus });
  return {
    suivre: true, guide: 'grotte', pseudo: '', systeme: null, mortVue: 0,
    avant: releve(autour(-2600, 900), maintenant - 100_000), dernier: releve(autour(-1400, 700), maintenant - 25_000),
    reperes: [
      repere('grotte', 'minerai', autour(9000, 4000), { nom: 'Grotte aux gemmes', note: 'Entrée côté nord, ROC laissé devant' }),
      repere('aide', 'secours', autour(30_000, -52_000), { detail: 'soins', note: 'Jambe cassée, pirates partis', de: 'Équipier 1', creeLe: maintenant - 12 * MIN, finLe: maintenant + 48 * MIN, recu: true }),
      repere('danger', 'danger', autour(400_000, 0), { detail: 'interdiction', creeLe: maintenant - 20 * MIN, finLe: maintenant + 40 * MIN, recu: true }),
      repere('mort', 'mort', autour(-20_000, 14_000), { note: 'Position copiée 4 min avant', creeLe: maintenant - 90 * MIN }),
      repere('cutlass', 'vaisseau', autour(120_000, 60_000), { nom: 'Cutlass posé', creeLe: maintenant - 300 * MIN }),
    ],
  };
}
