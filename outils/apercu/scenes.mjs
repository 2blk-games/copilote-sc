// Les scènes de l'aperçu : un état en direct plausible par situation de jeu.
// Forme : packages/domaine/src/etat.ts. Les valeurs sont inventées, elles servent seulement à remplir les écrans.
const MIN = 60_000;

const NOMINAL = { pwr: 'normal', wpn: 'normal', thr: 'normal', shld: 'normal', cool: 'normal', qdrv: 'normal', radr: 'normal', prox: 'normal', hit: 'normal', misl: 'normal' };
const ENERGIE = { centrales: true, moteurs: true, armes: true, refroidissement: true, supportVie: true, gravite: true, capteurs: true, generateursBoucliers: true, emetteursBoucliers: true };

const pied = (p = {}) => ({ sante: 1, oxygene: 0.96, faim: 0.74, soif: 0.58, temperatureC: 37, poulsBpm: 74, intoxication: 0, graviteG: 1, exterieurC: 31, radiation: 0.1, respirable: true, ...p });
const vol = (v = {}) => ({
  vitesseMs: 236, altitudeM: null, altitudeRadarM: 0, vitesseVerticaleMs: 0, cap: 128, g: 1.1, gMax: 1.8, hydrogene: 0.81, quantumCarburant: 0.68,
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
  { missionId: 'm1', contratId, titre: 'Cease and Desist (Bill Gallaway)', donneur: 'Foxwell Enforcement', objectif: 'Neutraliser les 6 cibles près de Magda' },
  { missionId: 'm2', contratId: null, titre: 'Livraison : composants médicaux', donneur: 'Covalex Shipping', objectif: 'Livrer 4 caisses à Area18' },
];

const base = (maintenant, contratId) => ({
  mode: 'live', contexte: 'pilote', operateur: 'vol', menuOuvert: false,
  connexions: { telemetrie: 'connectee', gamelog: 'lecture' }, versionJeu: '5.0.0',
  lieu: { chemin: ['Stanton', 'Hurston', 'Lorville'], juridiction: 'Hurston Dynamics', armistice: false, crimeStat: 0, source: 'telemetrie' },
  solde: { aUEC: 1_284_500, debutSession: 1_250_000 },
  mission: { titre: 'Livraison : composants médicaux', donneur: 'Covalex Shipping', objectif: 'Livrer 4 caisses à Area18', faits: 1, total: 3, finLe: maintenant + 42 * MIN },
  contrats: contrats(contratId),
  quantum: { etat: 'pret', destination: null, etaS: null, distanceM: null, armement: 1, calibrage: null },
  vaisseau: vaisseau(), pied: pied(), vol: vol(), alarmes: { ...NOMINAL }, armes: null,
  actionsDisponibles: true, commerce: null,
});

export const SCENES = {
  vide: () => ({
    mode: 'live', contexte: null, operateur: null, menuOuvert: false, pied: null, vol: null, alarmes: null, armes: null, actionsDisponibles: false, commerce: null,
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
  quantum: (m, c) => ({
    ...base(m, c), lieu: { chemin: ['Stanton'], juridiction: null, armistice: false, crimeStat: 0, source: 'telemetrie' },
    quantum: { etat: 'voyage', destination: 'ArcCorp', etaS: 94, distanceM: 24_600_000_000, armement: 1, calibrage: 1 }, vol: vol({ vitesseMs: 0, quantumCarburant: 0.52 }),
  }),
  pose: (m, c) => ({
    ...base(m, c), pied: pied({ poulsBpm: 0 }), vol: vol({ vitesseMs: 0, atterri: true, train: 'sorti', altitudeM: 12, altitudeRadarM: 0, g: 1 }),
    vaisseau: vaisseau({ boucliers: { niveau: 0, faces: [0, 0, 0, 0] }, energie: { ...ENERGIE, armes: false, moteurs: false, generateursBoucliers: false, emetteursBoucliers: false }, portes: { ouvertes: true, verrouillees: false }, lumieres: false }),
    lieu: { chemin: ['Stanton', 'Hurston', 'Lorville'], juridiction: 'Hurston Dynamics', armistice: true, crimeStat: 0, source: 'telemetrie' },
  }),
  pied: (m, c) => ({
    ...base(m, c), contexte: 'pied', operateur: null, vaisseau: null, vol: null, alarmes: null, quantum: null, pied: pied({ sante: 0.86, faim: 0.44, soif: 0.21, poulsBpm: 92 }),
    lieu: { chemin: ['Stanton', 'ArcCorp', 'Area18'], juridiction: 'ArcCorp', armistice: true, crimeStat: 0, source: 'telemetrie' },
  }),
  minage: (m, c) => ({
    ...base(m, c), operateur: 'minage', vaisseau: vaisseau({ nom: 'MISC Prospector', classe: 'MISC_Prospector', constructeur: 'Musashi Industrial and Starflight Concern', boucliers: { niveau: 1, faces: [1] } }),
    lieu: { chemin: ['Stanton', 'Hurston', 'Aberdeen'], juridiction: 'Hurston Dynamics', armistice: false, crimeStat: 0, source: 'telemetrie' }, vol: vol({ vitesseMs: 3, altitudeM: 240, altitudeRadarM: 34 }),
  }),
  cargaison: (m, c) => ({ ...base(m, c), commerce: { scuABord: 96, dernier: 'achat', dernierLe: m - 4 * MIN } }),
  gamelog: (m, c) => ({
    ...SCENES.vide(), connexions: { telemetrie: 'deconnectee', gamelog: 'lecture' }, versionJeu: '5.0.0', contrats: contrats(c),
    lieu: { chemin: ['TheCollectorAsteroid_Stanton4'], juridiction: null, armistice: false, crimeStat: 0, source: 'gamelog' },
    mission: { titre: 'Cease and Desist (Bill Gallaway)', donneur: '', objectif: 'Go to Deathrite Lab', faits: 0, total: 0, finLe: null },
  }),
  demo: (m, c) => ({ ...SCENES.combat(m, c), mode: 'demo', connexions: { telemetrie: 'inactive', gamelog: 'lecture' } }),
};

/** Les derniers événements du journal, du plus récent au plus ancien. */
export function evenements(maintenant) {
  const l = [
    [0.4, 'telemetrie', 'solde', { aUEC: 1_284_500, ecart: 34_500 }],
    [1, 'gamelog', 'objectif_termine', { texte: 'Livrer 2 caisses à Lorville' }],
    [3, 'telemetrie', 'lieu', { chemin: ['Stanton', 'Hurston', 'Lorville'] }],
    [5, 'gamelog', 'plan_recu', { nom: 'LifeGuard Refill' }],
    [7, 'gamelog', 'quantum_arrivee', { vaisseau: 'RSI_Hermes' }],
    [9, 'gamelog', 'quantum_route', { vaisseau: 'RSI_Hermes', depart: 'ArcCorp', destination_id: '991533450110' }],
    [14, 'gamelog', 'achat_marchandise', { boutique: 'TDD_Area18', total: 31_500, guid: 'g', quantite_scu: 96 }],
    [18, 'gamelog', 'contrat_accepte', { mission_id: 'm', titre: 'Cease and Desist (Bill Gallaway)' }],
    [22, 'telemetrie', 'mission_suivie', { titre: 'Livraison : composants médicaux' }],
    [31, 'gamelog', 'achat_boutique', { boutique: 'SCShop_Novelty_Kiosk', article: 'Drink_bottle_vestal_01_a', prix: 40 }],
    [40, 'gamelog', 'lieu_inventaire', { code: 'TheCollectorAsteroid_Stanton4' }],
    [47, 'gamelog', 'entree_univers', {}],
    [48, 'gamelog', 'version_jeu', { version: '5.0.0' }],
  ];
  const tout = [...l, ...Array.from({ length: 40 }, (_, i) => { const [m, ...r] = l[i % l.length]; return [m + 60 * (1 + i), ...r]; })];
  return tout.map(([min, source, genre, donnees], i) => ({ id: 1000 - i, ts_ms: Math.round(maintenant - min * MIN), source, genre, version_jeu: '5.0.0', donnees }));
}
