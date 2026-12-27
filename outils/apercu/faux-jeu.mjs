// Le faux moteur Tauri : une réponse plausible à chaque commande appelée par l'app (app/src/lib/api.ts),
// aux événements et aux plugins. `reponses()` prépare les données côté Node, `poserFauxTauri()` tourne dans la page.
import { historique, pertes } from './historique.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLE_TENUE, SCENES, carnet, entraide, evenements, trajet } from './scenes.mjs';
import { mannequin, vaisseau } from './modele.mjs';

let catalogue = null;
const lire = (racine, f) => readFileSync(join(racine, f), 'utf8');

/** Deux SOL-R 2 bien remplis : chaque bouton envoie un bouton vJoy, une partie a une couche « Modifier ». */
function commandes(racine) {
  const paquet = JSON.parse(lire(racine, 'donnees/patchs/5.0.0/commandes.json'));
  const cartes = ['spaceship_movement', 'spaceship_weapons', 'spaceship_missiles', 'spaceship_targeting', 'spaceship_defensive', 'spaceship_power', 'spaceship_mining', 'seat_general', 'lights_controller', 'vehicle_mfd', 'player'];
  const file = [];
  for (let i = 0; file.length < 150; i++) for (const c of cartes) { const a = paquet.actions.filter((x) => x.carte === c && !x.id.startsWith('v_engineering_assignment') && (x.nom_fr || x.nom_en))[i]; if (a) file.push(a); }
  const boutons = Array.from({ length: 44 }, (_, i) => i + 1);
  const entrees = [], biblio = [], liaisons = new Map();
  const lier = (a, entree) => { if (!liaisons.has(a.carte)) liaisons.set(a.carte, []); liaisons.get(a.carte).push(`<action name="${a.id}"><rebind input="${entree}"/></action>`); };
  const poser = (dev, vjoy, mode, genre, n, sortie) => {
    const id = `${dev}-${mode === 'Modifier' ? 'm' : 's'}-${genre}-${n}`;
    entrees.push(`<input><device-id>${dev}</device-id><input-type>${genre}</input-type><mode>${mode}</mode><input-id>${n}</input-id><action-configuration><root-action>r-${id}</root-action><behavior>${genre}</behavior></action-configuration></input>`);
    biblio.push(`<action id="r-${id}" type="root"><actions><action-id>v-${id}</action-id></actions></action><action id="v-${id}" type="map-to-vjoy"><property type="int"><name>vjoy-device-id</name><value>${vjoy}</value></property><property type="int"><name>vjoy-input-id</name><value>${sortie}</value></property><property type="input_type"><name>vjoy-input-type</name><value>${genre}</value></property></action>`);
  };
  // Les priorités d'énergie sur le chapeau droit du stick droit, les « moins » dans la couche « Modifier ».
  const ENERGIE = { 41: 'weapons', 43: 'shields', 44: 'engine' }, energie = (n, quoi, sens) => lier({ carte: 'spaceship_power', id: `v_engineering_assignment_${quoi}_${sens}` }, `js2_button${n}`);
  let k = 0;
  for (const [dev, vjoy] of [['aaaa', 1], ['bbbb', 2]]) {
    for (const n of boutons) {
      if (dev === 'aaaa' && n === 28) continue;
      poser(dev, vjoy, 'SCM Mode', 'button', n, n);
      const quoi = dev === 'bbbb' && ENERGIE[n];
      if (quoi) { poser(dev, vjoy, 'Modifier', 'button', n, n + 50); energie(n, quoi, 'increase'); energie(n, quoi, 'max'); energie(n + 50, quoi, 'decrease'); continue; }
      if (dev === 'bbbb' && n === 40) { lier({ carte: 'spaceship_power', id: 'v_engineering_assignment_reset' }, 'js2_button40'); continue; }
      if (n % 7 !== 0) lier(file[k++], `js${vjoy}_button${n}`);
      // Laissés libres par le jeu : les pages du Copilote (app/src/lib/boutons.ts).
      if (dev === 'bbbb' && n >= 9 && n <= 17) { poser(dev, vjoy, 'Modifier', 'button', n, n + 50); continue; }
      if (n % 3 === 0) { poser(dev, vjoy, 'Modifier', 'button', n, n + 50); lier(file[k++], `js${vjoy}_button${n + 50}`); }
    }
    for (const n of [1, 2, 3, 4, 5, 6]) poser(dev, vjoy, 'SCM Mode', 'axis', n, n);
  }
  entrees.push('<input><device-id>aaaa</device-id><input-type>button</input-type><mode>SCM Mode</mode><input-id>28</input-id><action-configuration><root-action>r-mod</root-action><behavior>button</behavior></action-configuration></input>');
  biblio.push('<action id="r-mod" type="root"><actions><action-id>c-mod</action-id></actions></action><action id="c-mod" type="change-mode"><property type="string"><name>change-type</name><value>Temporary</value></property><target-mode><property type="string"><name>name</name><value>Modifier</value></property></target-mode></action>');
  for (const [id, axe] of [['v_pitch', 'js2_y'], ['v_yaw', 'js2_x'], ['v_roll', 'js2_rotz'], ['v_strafe_lateral', 'js1_x'], ['v_strafe_vertical', 'js1_y'], ['v_strafe_longitudinal', 'js1_z']]) lier({ carte: 'spaceship_movement', id }, axe);
  lier({ carte: 'spaceship_movement', id: 'v_action_du_patch_d_avant' }, 'js1_button51');
  const vjoys = [1, 2].map((i) => `<options type="joystick" instance="${i}" Product="vJoy Device  {BEAD1234-0000-0000-0000-504944564944}"/>`).join('');
  const cartesXml = [...liaisons].map(([c, l]) => `<actionmap name="${c}">${l.join('')}</actionmap>`).join('');
  return {
    fichier: 'D:\\Jeux\\StarCitizen\\LIVE\\user\\client\\0\\Profiles\\default\\actionmaps.xml', erreur: null,
    profil: { peripheriques: [1, 2].map((instance) => ({ genre: 'joystick', instance, produit: 'vJoy Device' })), liaisons: [] },
    materiel: { sticksThrustmaster: 2, gremlin: true },
    actuel: { nom: 'actionmaps.xml', chemin: 'actionmaps.xml', xml: `<ActionMaps><ActionProfiles version="1" optionsVersion="2" rebindVersion="2" profileName="default">${vjoys}<modifiers />${cartesXml}</ActionProfiles></ActionMaps>` },
    profils: [{ nom: 'layout_REFERENCE_exported.xml', chemin: 'layout_REFERENCE_exported.xml', xml: lire(racine, 'packages/commandes/tests/fixtures/profil.xml') }],
    gremlin: { nom: 'SOL-R.xml', chemin: 'SOL-R.xml', xml: `<?xml version="1.0" ?><profile version="14"><inputs>${entrees.join('')}</inputs><library>${biblio.join('')}</library><modes><mode>SCM Mode</mode><mode parent="SCM Mode">Modifier</mode></modes><settings><startup-mode>SCM Mode</startup-mode></settings><devices><device><device-id>aaaa</device-id><device-name>Sol-R [L] Flightstick</device-name></device><device><device-id>bbbb</device-id><device-name>Sol-R [R] Flightstick</device-name></device></devices></profile>` },
  };
}

/** L'assistant IA : `ia` = sans (pas de clé), avec, erreur, plafond, lent (reste en cours). */
function assistantIa(ia) {
  const vue = {
    cle: ia !== 'sans', reglages: { modele: 'equilibre', plafondUsd: 5, web: true }, mois: '2026-12', depenseUsd: ia === 'plafond' ? 5.02 : ia === 'sans' ? 0 : 0.84, questions: ia === 'sans' ? 0 : 11, resteUsd: ia === 'plafond' ? 0 : ia === 'sans' ? 5 : 4.16,
    sites: [{ domaine: 'robertsspaceindustries.com', fiable_pour: 'annonces et notes de version officielles', limite: null }, { domaine: 'starcitizen.tools', fiable_pour: 'histoire, vaisseaux et lieux', limite: 'certaines pages datent d’une version précédente' }],
  };
  const etat = { ...vue, depenseUsd: 0.91, resteUsd: 4.09, questions: 12 };
  return {
    ia_etat: vue, ia_enregistrer_cle: { ...vue, cle: true }, ia_enregistrer_reglages: vue, ia_resultat_outil: null, ia_annuler: null,
    ia_demander: {
      texte: 'Pour débuter le minage, prends la **Prospector** et commence par les lunes de Hurston.\n\n- **Aberdeen** : beaucoup de gisements au sol, mais chaude (prévois la combinaison).\n- **Arial** : moins fréquentée, relief facile.\n\nRaffine ensuite à HUR-L1 : la raffinerie est dans la station, donc sans descendre au sol.',
      sources: [{ url: 'https://starcitizen.tools/Prospector', titre: 'Prospector - Star Citizen Wiki' }], outils: ['chercher'], coutUsd: 0.071, modele: 'equilibre', fin: 'complete', etat,
    },
  };
}

const qualite = (phrasesFrPct, textesVariablePerdue, accents) => ({ versionJeu: '5.0.0', luLe: '2026-12-21', phrasesFrPct, textesVariablePerdue, accents });
const TRADUCTIONS = {
  catalogue: [
    { id: 'circuspes', nom: 'Circuspes', auteurs: 'la communauté francophone de traduction.circuspes.fr', page: 'https://traduction.circuspes.fr/fr/', licence: 'Aucune licence publiée (téléchargée depuis le site des auteurs, jamais redistribuée)', resume: 'Français naturel, relu par la communauté, et presque aucune information du jeu perdue.', pointsFaibles: ['Quelques textes provisoires de CIG restent en anglais.'], recommandee: true, qualite: qualite(98.7, 1, true) },
    { id: 'scefra', nom: 'SCEFRA', auteurs: 'SPEED0U et la communauté SCEFRA', page: 'https://github.com/SPEED0U/Scefra', licence: 'CC BY-NC-ND 4.0 (fichier non modifié, crédit à SPEED0U)', resume: "La plus couvrante d'un cheveu. Base ChatGPT corrigée par la communauté.", pointsFaibles: ['Des phrases traduites mot à mot, quelques contresens.', '233 textes ont perdu une information variable (lieu, vaisseau, numéro).'], recommandee: false, qualite: qualite(98.9, 233, true) },
    { id: '404trad', nom: '404Trad', auteurs: '[404]Raz0rLegend, avec le pack de MrKraken', page: 'https://github.com/Raz0rLegend/404-VerseTrad', licence: "Aucune licence publiée (téléchargée depuis la page de l'auteur, jamais redistribuée)", resume: 'Français naturel et infos en plus dans les contrats, mais écrite sans accents.', pointsFaibles: ['Aucun accent dans tout le jeu.', "21 fiches d'armes citent le mauvais fabricant."], recommandee: false, qualite: qualite(96.7, 3, false) },
  ],
  etat: { installee: { id: 'circuspes', version: '5.0.0 du 20/12', installeeLe: '2026-12-21' }, active: true, fichierChange: false, jeuMisAJour: false, langueEnCours: 'french_(france)' },
  dossierJeu: 'D:\\Jeux\\Roberts Space Industries\\StarCitizen\\LIVE', versionJeu: '5.0.0', jeuOuvert: false,
};

const VISAGE = {
  valeurs: { FoIPCameraRotation: 1, HeadtrackingSource: 2, HeadtrackingThirdPersonCameraToggle: 1, HeadTrackingFacewareYawMultiplier: 8, HeadTrackingFacewarePitchMultiplier: 8, HeadtrackingInactivityTime: 2 },
  cameraChoisie: true, camera: { nom: 'HD Pro Webcam C920', largeur: 1920, hauteur: 1080, ips: 30, format: 'MJPG' }, jeuOuvert: false, peutRevenir: false,
};

/** Ce que le joueur a choisi, avec `foip` : active (et le suivi) ou coupee. */
const FOIP = { active: { EnableFacewareSystemLive: 1, HeadtrackingToggle: 1 }, coupee: { EnableFacewareSystemLive: 0, FoIPCameraRotation: 0 } };

/** Écran Lancement : `setup` = pret (tout est réglé), a-faire (rien n'est lancé), double (sticks visibles, Gremlin ouvert), sans (rien d'installé). */
function lancement(setup) {
  const exe = 'D:\\Jeux\\Joystick\\Joystick Gremlin\\joystick_gremlin.exe', dossier = 'D:\\Jeux\\Joystick\\Preset SOL-R 2\\';
  const pret = setup === 'pret', sans = setup === 'sans';
  const profil = (nom, jours) => ({ nom, chemin: `${dossier}${nom}.xml`, modifieMs: Date.now() - jours * 86_400_000, sticks: ['Sol-R [L] Flightstick', 'Sol-R [R] Flightstick'], modes: ['SCM Mode', 'Modifier', 'Nav Mode', 'Auxiliary Mode'] });
  const hidhide = (cache) => sans ? { installe: false, version: null, actif: false, inverse: false, applis: [], appareils: [], erreur: null } : {
    installe: true, version: '1.5.230.0', actif: cache, inverse: false, applis: cache ? [setup === 'nouveau' ? exe.replace('Joystick Gremlin', 'R15') : exe] : [], erreur: null,
    appareils: [
      { cle: 'VID_044F&PID_0001', nom: 'Sol-R [L] Flightstick', vjoy: false, cache, visible: !cache }, { cle: 'VID_044F&PID_0002', nom: 'Sol-R [R] Flightstick', vjoy: false, cache, visible: !cache },
      { cle: 'VID_1234&PID_BEAD', nom: 'vJoy - Virtual Joystick', vjoy: true, cache: false, visible: true },
    ],
  };
  const gremlin = (lance) => ({ exe: sans ? null : exe, version: sans ? null : pret ? '16.2.0' : '15.0.0', lance, charge: sans ? null : `${dossier}SOL-R 2 Nate.xml`, choisi: sans ? null : `${dossier}SOL-R 2 Nate.xml`, profils: sans ? [] : [profil('SOL-R 2 Nate', 3), profil('SOL-R 2 minage', 21)] });
  const axes = [32767, 32767, 32767, 32767, 32767, 0];
  return {
    lancement_gremlin: gremlin(pret || setup === 'double'), lancement_hidhide: hidhide(pret || setup === 'nouveau'), lancement_masquer: hidhide(true),
    lancement_manettes: sans ? [] : [0, 1].map((index) => ({ index, vjoy: true, axes, boutons: 0, chapeau: 65535 })),
    lancement_jeu: { lance: false, lanceur: sans ? null : 'C:\\Program Files\\Roberts Space Industries\\RSI Launcher\\RSI Launcher.exe', lanceurOuvert: pret, lanceurVisible: pret },
    lancement_ouvrir_gremlin: null, lancement_fermer_gremlin: null, lancement_copier_profil: `${dossier}copie.xml`, lancement_ouvrir_lanceur: null,
    // Relevé le 27/12/2026 : la 16.2 de Gremlin ; la 1.5.230 de HidHide est toujours la dernière proposée.
    versions_outils: [{ outil: 'gremlin', etiquette: 'Release_16.2', publieeLe: '2026-11-16T10:00:00Z' }, { outil: 'hidhide', etiquette: 'v1.5.230.0', publieeLe: '2024-05-12T10:00:00Z' }],
  };
}

/** Panneau sur téléphone : `eteint`, `code` (QR code affiché), `secours` (page publique absente), `bloque` (pare-feu fermé) ou `relie`. Le QR code est un dessin d'aperçu, il ne mène nulle part. */
function telephone(cas) {
  const taille = 33, repere = (x, y) => [[0, 0], [taille - 7, 0], [0, taille - 7]].find(([a, b]) => x >= a - 1 && x <= a + 7 && y >= b - 1 && y <= b + 7);
  let trace = '', graine = 7;
  for (let y = 0; y < taille; y++) for (let x = 0; x < taille; x++) {
    graine = (graine * 1103515245 + 12345) % 2147483648;
    const r = repere(x, y);
    const bord = r && Math.max(Math.abs(x - r[0] - 3), Math.abs(y - r[1] - 3));
    if (r ? bord !== 2 && bord !== 4 : graine % 97 < 47) trace += `M${x} ${y}h1v1h-1z`;
  }
  const marche = cas !== 'eteint';
  const vue = { actif: marche, port: marche ? 29420 : null, erreur: null, actions: true, adresses: [{ ip: '192.168.1.24', carte: 'Ethernet' }, { ip: '192.168.56.1', carte: 'VirtualBox' }], codeS: ['code', 'secours', 'bloque'].includes(cas) ? 540 : null,
    appareils: cas === 'relie' ? [{ id: 'a', nom: 'Android · Chrome', ajouteLe: Date.now() - 864e5, vuLe: Date.now(), connecte: true }, { id: 'b', nom: 'iPad · Safari', ajouteLe: Date.now() - 9 * 864e5, vuLe: Date.now() - 3 * 864e5, connecte: false }] : [] };
  return { telephone_etat: vue, telephone_activer: vue, telephone_actions: vue, telephone_retirer: vue, telephone_carnet: null, telephone_inviter: { adresse: 'https://192.168.1.24:29420', directe: cas !== 'secours', qr: { taille, trace } }, telephone_pare_feu: cas === 'bloque' ? 'ferme' : 'ouvert', telephone_ouvrir_pare_feu: 'ouvert' };
}

/** La voix : `coupee` (rien d'installé), `annonces` (voix de Windows), `telechargement` ou `prete` (tout est là). `phrase` : ce que le moteur « entend ». */
function voix(cas) {
  const la = cas === 'prete';
  return {
    reglages: cas === 'coupee' ? null : { active: true, niveau: 'normal', moteur: cas === 'annonces' ? 'windows' : 'naturelle', choix: { argent: true }, commandes: { actives: la, phrases: la ? { train_sortir: ['pattes dehors'] } : {} } },
    commandes: {
      voix_etat: { moteur: true, telechargement: null, modeles: [{ id: 'voix', taille: 128_774_318, present: la }, { id: 'ecoute', taille: 488_140_948, present: la }] },
      voix_vaisseau: { verbosite: null, volume: 1 }, voix_telecharger: null, voix_annuler_telechargement: null, voix_supprimer: null, voix_arreter: null, voix_ordre: null, voix_action: 'ok', voix_noter: null, voix_touche: null,
    },
  };
}

/** Après une mise à jour du jeu : `rien` (même version), `installe` (pas encore joué), `casse` (deux pannes en jeu) ou `fini`. */
function controle(cas, racine) {
  const actions = JSON.parse(lire(racine, 'donnees/patchs/5.0.0/actions-telemetrie.json')).actions.map((a) => a.id);
  const joue = cas !== 'rien' && cas !== 'installe';
  const avant = ['entree_univers', 'contrat_accepte', 'quantum_route', 'armure_portee', 'vente_marchandise'];
  return {
    installe: { version: '5.0.205.51942', patch: '5.0.0', construit: 'Tue Dec 22 2026' }, installationEnCours: false,
    precedente: cas === 'rien' ? null : '5.0.205.33738', joueLe: joue ? Date.now() - 1_800_000 : null,
    preuves: { connectee: joue, enJeuLe: joue ? Date.now() - 1_500_000 : null, solde: cas === 'fini', lieu: joue, vaisseau: joue, vol: joue, pied: joue, actions: !joue ? null : cas === 'fini' ? actions : actions.filter((a) => a !== 'v_lights') },
    vus: !joue ? [] : cas === 'fini' ? avant.map((g) => [g, 2]) : [['entree_univers', 1], ['armure_portee', 5]], avant, fiches: null, comparable: false,
  };
}

/** Écran Graphismes : `connu` (le PC et les bilans réels du 24 décembre), `inconnu` (jeu jamais lancé), `reshade`, ou une autre machine, inventée : `amd`, `intel`, `portable`. Les essais et les minutes sont inventés. */
function graphismes(cas, jeuOuvert) {
  const V = '5.0.205.51942', AVANT = '5.0.205.33738', H = 3_600_000, maintenant = Date.now();
  if (cas === 'inconnu') return { valeurs: {}, profil: 'b', jeuOuvert: false, peutRevenir: false, materiel: null, bilans: [], reshade: null, minutes: [], essais: [] };
  const niveaux = Object.fromEntries(['TextureQuality', 'Fog', 'ShadowMaps', 'ShadowScreenSpace', 'Shading', 'PostProcessing', 'Particles', 'ObjectDetail', 'ObjectViewDistance', 'PlanetScatter', 'PlanetTerrainVirtualTextures', 'TextureDetail', 'TextureFiltering', 'WaterSim', 'WaterCaustics'].map((n) => [`SysSpec_${n}`, 3]));
  const valeurs = { ...niveaux, SysSpec_PlanetVolumetricClouds: 4, SysSpec_GasCloud: 4, SysSpec_TextureGround: 4, MotionBlur: 0, FilmGrain: 0, ChromaticAberration: 0, GameTelemetryDebugInfo: 1 };
  const bilan = (tsMs, version, dureeS, imagesS, principalMs, carteMs, tranches) => ({ tsMs, version, images: Math.round(dureeS * imagesS), dureeS, imagesS, imageMs: 1000 / imagesS, principalMs, carteMs, tranches, memoireMaxMo: 30476 });
  const essai = (il, nom, imagesS, imagesSBas, vsync) => ({ tsMs: maintenant - il * H, versionJeu: V, donnees: { nom, imagesS, imagesSBas, ecart: 5.2, principalMs: 10.2, carteMs: 7.6, vramMo: 7400, serveurS: 28, lieu: 'New Babbage', secondes: 120, reglages: { ...valeurs, VSync: vsync } } });
  const minutes = (versionJeu, profil, lieu, n, imagesS, imagesSBas, carteMs) => Array.from({ length: n }, (_, i) => ({ tsMs: maintenant - H - i * 60_000, versionJeu, donnees: { imagesS, imagesSBas, principalMs: 10.4, renduMs: 6, carteMs, vramMo: 7400, vramBudgetMo: 11100, serveurS: 28, lieu, secondes: 60, profil } }));
  const autre = {
    amd: { carte: 'AMD Radeon RX 6700 XT', vramMo: 12272, pilote: '26.12.1', hz: 60, largeur: 1920, hauteur: 1080 },
    intel: { carte: 'Intel(R) Arc(TM) B580 Graphics', vramMo: 12216, pilote: '32.0.101.8331', hz: 165 },
    portable: { carte: 'Intel(R) UHD Graphics', vramMo: 128, meilleureCarte: 'NVIDIA GeForce RTX 4060 Laptop GPU', hz: 60, largeur: 1920, hauteur: 1080 },
  }[cas];
  return {
    valeurs, profil: 'a', jeuOuvert, peutRevenir: true,
    materiel: { processeur: 'Intel(R) Core(TM) i9-9900K CPU @ 3.60GHz', coeursLogiques: 16, memoireMo: 32684, carte: 'NVIDIA GeForce RTX 5070', vramMo: 11943, pilote: '621.47', vulkan: true, largeur: 2560, hauteur: 1440, hz: 144.001, modeFenetre: 'Borderless', rendu: [1707, 960], hdr: false, dlssDisponible: !autre, dlssDemarre: false, ...autre },
    bilans: autre ? [] : [bilan(maintenant - 48 * H, V, 5210, 62.9, 10.1, 7.4, [72.2, 0.4, 27, 0.2, 0.1, 0.1, 0, 0, 0]), bilan(maintenant - 70 * H, AVANT, 3600, 58.4, 11.2, null, [60, 0.6, 38, 0.8, 0.4, 0.2, 0, 0, 0])],
    reshade: cas === 'reshade' ? { version: '6.7.3.2098', fichiers: ['ReShade.ini', 'ReShade.log', 'reshade-shaders'], demarre: true, effets: true, prereglage: false } : null,
    minutes: [...minutes(V, 'a', 'New Babbage', 34, 61.8, 48, 7.9), ...minutes(V, 'a', 'Daymar', 12, 74.2, 66, 7.1), ...minutes(AVANT, 'c', 'New Babbage', 22, 55.3, 41, 8.8)],
    essais: [essai(1, 'VSync coupée', 84.6, 71.2, 0), essai(2, 'Départ', 62.1, 48.3, 1)],
  };
}

/** Toutes les réponses pour une scène. `options` : maj (version proposée), assistant (premier lancement), sansModele, ia, session, hud. */
/** Un fichier de réglages reçu : `moi` porte aussi le matériel et la flotte. */
const partage = (pour) => ({ copilote: 'reglages', format: 1, pour: pour === 'moi' ? 'moi' : 'autre', version: '0.13.0', cree_le: '2026-12-26', choix: {
  'reglages.horsMenu': ['plans', 'carte'], 'reglages.auto.maj': false, 'reglages.hud.actif': true, 'reglages.hud.ancre': 'bas-gauche', 'reglages.hud.marge': 48, favoris: ['v_toggle_landing_system'],
  'reglages.raccourcis': { hud: 'F9' }, 'voix.active': true, 'voix.niveau': 'bavard', 'voix.volume': 0.55, 'trading.budget': 2_500_000, 'trading.zone': 2, 'reglage.de.demain': 1,
  ...(pour === 'moi' ? { 'reglages.outils.webcam': false, 'lancement.lanceur': false, 'ia.plafondUsd': 12, 'plans.chasse': ['plan:a', 'plan:b'] } : {}),
} });

export function reponses(racine, scene, options = {}) {
  const maintenant = Date.now();
  const missions = JSON.parse(lire(racine, 'donnees/patchs/5.0.0/missions.json'));
  const contrat = missions.contrats.find((c) => c.plans?.length) ?? missions.contrats[0];
  const etat = SCENES[scene](maintenant, contrat.ids[0]);
  const journal = evenements(maintenant);
  const parGenre = Object.entries(Object.groupBy(journal, (e) => e.genre)).map(([g, l]) => [g, l.length]);
  const vide = scene === 'vide';
  const parole = voix(options.voix ?? 'coupee');
  const { minutes, essais, ...pc } = graphismes(options.pc ?? 'connu', !vide);
  // Les actions de la démo, lues dans le Rust pour rester à jour avec elle.
  const actions = [...lire(racine, 'crates/telemetrie/src/demo.rs').matchAll(/^\s+\("(\w+)", "([^"]+)"\),$/gm)].map(([, nom, categorie]) => ({ nom, categorie, maintien: nom === 'v_invoke_ping' }));
  return {
    ia: options.ia ?? 'sans',
    phrase: options.phrase ?? 'Sort le train.',
    stockage: {
      ...(options.session ? { 'copilote.session.v1': JSON.stringify(carnet(maintenant)) } : {}),
      ...(options.entraide ? { 'copilote.reperes.v1': JSON.stringify(entraide(maintenant, racine)) } : {}),
      ...(options.trajet ? { 'copilote.trajet.v1': JSON.stringify({ plan: trajet(), arriveLe: null, poseLe: maintenant }) } : {}),
      ...(parole.reglages ? { 'copilote.voix.v1': JSON.stringify(parole.reglages) } : {}),
      'copilote.reglages.v1': JSON.stringify({
        ...(options.couleur ? { couleur: options.couleur } : {}),
        ...(options.hud ? { hud: { actif: true, ancre: 'haut-droite', marge: 32, forme: options.hud } } : {}),
        ...(options.outils === 'question' ? {} : { outils: { sticks: !['aucun', 'webcam'].includes(options.outils), webcam: !['aucun', 'sticks'].includes(options.outils), voix: options.outils !== 'aucun' } }),
      }),
    },
    binaires: options.sansModele ? {} : { 'rsi_hermes.glb': vaisseau().toString('base64'), 'misc_prospector.glb': vaisseau().toString('base64'), 'pilote.glb': mannequin().toString('base64') },
    commandes: {
      etat_courant: etat,
      lire_config: {
        config: { dossierJeu: 'D:\\Jeux\\Roberts Space Industries\\StarCitizen\\LIVE', dossierDonnees: null, telemetrie: true, assistantFait: !options.assistant, demo: scene === 'demo', masquerCaptures: false, starbreaker: null, profilGremlin: null },
        dossierDonnees: 'C:\\Users\\joueur\\AppData\\Local\\CopiloteSC', fichierConfig: 'C:\\Users\\joueur\\AppData\\Roaming\\CopiloteSC\\config.json',
      },
      noms_du_jeu: {}, enregistrer_config: null, lire_preferences: {}, garder_preference: null, enregistrer_mot_de_passe: null, activer_telemetrie_user_cfg: null, ouvrir_fenetre: null, fenetre_focusable: null,
      detecter_jeu: ['D:\\Jeux\\Roberts Space Industries\\StarCitizen\\LIVE'],
      inspecter_dossier_jeu: { valide: true, gameLog: true, version: '5.0.0', sauvegardes: 42, motDePasseTrouve: true, telemetrieUserCfg: true, actionsAutorisees: true },
      derniers_evenements: vide ? [] : journal,
      stats_journal: vide ? { total: 0, parGenre: [], fichier: 'C:\\Users\\joueur\\AppData\\Local\\CopiloteSC\\journal.sqlite' } : { total: 18_432, parGenre, fichier: 'C:\\Users\\joueur\\AppData\\Local\\CopiloteSC\\journal.sqlite' },
      historique_evenements: vide ? [] : [...historique(maintenant), ...journal.map((e) => ({ ...e, id: e.id + 1e6 }))].sort((a, b) => a.ts_ms - b.ts_ms),
      lire_pertes: vide ? [] : pertes(maintenant), lire_perte: null, annoter_perte: null, effacer_perte: null, garder_minute: maintenant - 25 * 60_000,
      importer_historique: { fichiers: 12, evenements: 3480 },
      lire_scan: null, regler_hud: null, regler_raccourcis: options.touchePrise ? [{ id: 'hud', raison: 'prise' }] : [], revenir_au_jeu: null, regler_boutons: null, poser_sur_le_jeu: null, 'plugin:event|emit_to': null, ...assistantIa(options.ia ?? 'sans'),
      hologrammes_index: options.sansModele ? null : { version_jeu: '5.0.0', tenues: options.tenue ? [{ cle: options.visage ? CLE_TENUE.split('+').slice(1).join('+') : CLE_TENUE, fichier: 'tenue-apercu.glb', rendu: 4, personnage: 'Moi.chf@1' }] : [], vaisseaux: { rsi_hermes: { nom: 'RSI Hermes', fichier: 'rsi_hermes.glb', genre: 'vaisseau', rendu: 3 }, misc_prospector: { nom: 'MISC Prospector', fichier: 'misc_prospector.glb', genre: 'vaisseau' } } },
      generer_hologramme: null, regler_personnage: null,
      personnages: { liste: [{ fichier: 'Moi.chf', modifieLe: 1_798_000_000 }, { fichier: 'Ancien.chf', modifieLe: 1_790_000_000 }], choix: null, visageDecouvert: !!options.visage, empreinte: 'Moi.chf@1' },
      modele_stick_present: !!options.modeleStick, telecharger_modele_stick: null,
      etat_commandes: options.sansCommandes ? { fichier: null, erreur: 'Dossier du jeu non choisi', profil: { peripheriques: [], liaisons: [] }, materiel: { sticksThrustmaster: null, gremlin: null }, actuel: null, profils: [], gremlin: null } : commandes(racine),
      ecrire_profil_commandes: 'D:\\Jeux\\StarCitizen\\LIVE\\user\\client\\0\\controls\\mappings\\layout_essai.xml',
      ...lancement(options.setup ?? 'pret'), ...telephone(options.telephone ?? 'eteint'), ...parole.commandes,
      actions_jeu: etat.actionsDisponibles ? actions : [],
      declencher_action: 'ok', copier_texte: null, suivre_position: null, lire_position: null, noms_du_jeu: { Stanton_Nyx_JPStation: 'Porte de Nyx', Nyx_Stanton_JPStation: 'Porte de Stanton' },
      lire_graphismes: pc, enregistrer_graphismes: { ...pc, peutRevenir: true }, revenir_graphismes: { ...pc, peutRevenir: false }, mesures_graphismes: { minutes, essais }, // De quoi finir un essai lancé dans les premières secondes (--attente 135000).
      direct_graphismes: Array.from({ length: 150 }, (_, i) => [maintenant + i * 1000, { imagesS: 70 + (i % 7), imageMs: 13.7, principalMs: 12.9, renduMs: 8.1, carteMs: 9.3, vramMo: 7600, vramBudgetMo: 11100, pingMs: 31, serveurS: 29 }]),
      garder_essai_graphismes: null, effacer_mesures_graphismes: null, preparer_preset_graphismes: 'C:\\Users\\joueur\\AppData\\Local\\CopiloteSC\\reshade\\Copilote.ini',
      // D'après un vrai profil 5.0 (22 décembre 2026) : image tournée de 90°.
      comparer_fiches: { differents: [] }, lire_controle: controle(options.controle ?? 'rien', racine),
      lire_visage: { ...VISAGE, valeurs: { ...VISAGE.valeurs, ...FOIP[options.foip ?? 'active'] }, jeuOuvert: !vide }, enregistrer_visage: { ...VISAGE, valeurs: { ...VISAGE.valeurs, ...FOIP.active, FoIPCameraRotation: 0 }, peutRevenir: true }, revenir_visage: VISAGE,
      lire_traductions: { ...TRADUCTIONS, jeuOuvert: !vide && scene !== 'gamelog' }, installer_traduction: TRADUCTIONS, activer_traduction: TRADUCTIONS, desinstaller_traduction: { ...TRADUCTIONS, etat: { ...TRADUCTIONS.etat, installee: null, active: false } },
      souci_contexte: {
        jeu: '5.0.205.51942', dossierJeu: true, journal: true, starbreaker: true, vueWeb: '143.0.3650.96',
        messages: [{ le: maintenant - 200_000, texte: 'modèle 3D non fabriqué : délai dépassé' }],
        panne: options.souci === 'panne' ? { le: maintenant - 7_200_000, version: '0.12.0', texte: 'panicked at app/src-tauri/src/moteur.rs:120' } : null,
      },
      souci_oublier_panne: null, souci_copier: null, souci_enregistrer: 'C:\\Users\\joueur\\Documents\\copilote-souci-2026-12-27-14h20.txt',
      reglages_enregistrer: true, reglages_ouvrir: options.partage === 'casse' ? 'bonjour' : JSON.stringify(partage(options.partage)),
      version_publique: { rid: 8, currentVersion: '0.13.0-essai.349', version: '0.12.0', date: null, body: '', rawJson: {} },
      version_chercher: options.maj ? { rid: 7, currentVersion: '0.8.0', version: options.maj, date: null, body: 'Nouvel écran Plans et récompenses.\nÉcran Commandes : tes deux sticks dessinés.\nCorrections de l’écran Vol.', rawJson: {} } : null,
      'plugin:app|version': options.maj ? '0.8.0' : JSON.parse(lire(racine, 'app/package.json')).version,
      'plugin:dialog|open': null, 'plugin:opener|open_url': null, 'plugin:process|restart': null,
    },
  };
}

/** Tourne dans la page, avant l'app. Autonome : rien d'extérieur n'y est visible. */
export function poserFauxTauri({ commandes, binaires, etiquette, stockage = {}, ia, phrase, vaisseau }) {
  for (const [c, v] of Object.entries(stockage)) if (localStorage.getItem(c) === null) localStorage.setItem(c, v);
  const rappels = new Map(), ecoutes = new Map();
  let n = 0;
  const inconnues = (window.__apercuInconnues = []);
  const envoyer = (evenement, payload) => { for (const [id, e] of ecoutes) if (e.event === evenement) rappels.get(e.handler)?.({ event: evenement, id, payload }); };
  window.__apercuEnvoyer = envoyer;
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: etiquette }, currentWebview: { label: etiquette, windowLabel: etiquette } },
    transformCallback: (f) => { rappels.set(++n, f); return n; },
    unregisterCallback: (id) => rappels.delete(id),
    convertFileSrc: (f) => f,
    invoke: async (commande, args = {}) => {
      if (commande === 'plugin:event|listen') { ecoutes.set(++n, args); return n; }
      if (commande === 'plugin:event|unlisten') { ecoutes.delete(args.eventId); return null; }
      if (commande === 'modele_stick') return (await fetch('/__modele-stick')).arrayBuffer();
      if (commande === 'hologramme') {
        if (args.fichier === 'tenue-apercu.glb') return (await fetch('/__tenue')).arrayBuffer();
        if (vaisseau && args.fichier === 'rsi_hermes.glb') return (await fetch('/__vaisseau')).arrayBuffer();
        const b = binaires[args.fichier];
        if (!b) throw 'fichier absent';
        return Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer;
      }
      if (commande === 'historique_evenements') return structuredClone(commandes[commande].filter((e) => args.genres.includes(e.genre) && e.ts_ms >= args.depuisMs));
      if (commande === 'lire_perte') return structuredClone(commandes.lire_pertes.find((p) => p.tsMs === args.tsMs) ?? null);
      if (commande === 'effacer_perte') commandes.lire_pertes = commandes.lire_pertes.filter((p) => p.tsMs !== args.tsMs);
      if (commande === 'annoter_perte') { const p = commandes.lire_pertes.find((x) => x.tsMs === args.tsMs); if (p) Object.assign(p.donnees, { note: args.note, epingle: args.epingle }); }
      // Le vrai nettoyage est dans le moteur, testé là-bas : ici, le texte revient tel quel.
      if (commande === 'souci_nettoyer') return args.texte;
      if (commande === 'derniers_evenements') return structuredClone(commandes[commande].filter((e) => !args.genre || e.genre === args.genre).slice(0, args.n));
      if (commande === 'plugin:updater|download_and_install') {
        const canal = (message, index) => rappels.get(args.onEvent.id)?.({ message, index });
        canal({ event: 'Started', data: { contentLength: 100 } }, 0);
        canal({ event: 'Progress', data: { chunkLength: 62 } }, 1);
        return new Promise(() => {}); // reste à 62 %, le temps de la capture
      }
      if (commande === 'ia_demander') {
        envoyer('ia-etape', { genre: 'reflexion' });
        envoyer('ia-etape', { genre: 'outil', nom: 'chercher', entree: { texte: 'Prospector' } });
        envoyer('ia-outil', { id: 1, nom: 'chercher', entree: { texte: 'Prospector' } });
        envoyer('ia-etape', { genre: 'web', recherches: 1 });
        await new Promise((ok) => setTimeout(ok, ia === 'lent' ? 1e9 : 300));
        if (ia === 'erreur') throw 'La clé API a été refusée par Anthropic. Vérifie-la dans les réglages.';
      }
      if (commande === 'voix_telecharger') {
        envoyer('voix-telechargement', { id: args.id, etape: 'telechargement', part: 0.42 });
        return new Promise(() => {}); // reste à 42 %, le temps de la capture
      }
      if (commande === 'voix_ordre') {
        const o = args.ordre, dit = (m, ms) => setTimeout(() => envoyer('voix', m), ms);
        if (o.op === 'charger') dit({ ev: 'pret', quoi: o.quoi }, 30);
        if (o.op === 'appareils') dit({ ev: 'appareils', micros: [{ id: 'm1', nom: 'Microphone (HD Pro Webcam C920)' }], sorties: [{ id: 's1', nom: 'Casque (USB Audio)' }], micro_windows: 'Microphone (HD Pro Webcam C920)', sortie_windows: 'Casque (USB Audio)' }, 20);
        if (o.op === 'ecouter' && phrase?.startsWith('panne:')) { dit({ ev: 'erreur', quoi: 'micro', cause: phrase.slice(6), message: 'Access is denied. (os error -2147024891)' }, 20); return null; }
        if (o.op === 'ecouter') { dit({ ev: 'micro', ouvert: true }, 20); dit({ ev: 'niveau', v: 0.09 }, 40); }
        if (o.op === 'fin' && !phrase?.startsWith('panne:')) { dit({ ev: 'micro', ouvert: false }, 10); dit({ ev: 'entendu', texte: phrase, confiance: 0.94 }, 40); }
        return null;
      }
      if (commande === 'lancement_masquer') commandes.lancement_hidhide = commandes.lancement_masquer;
      if (commande === 'lancement_ouvrir_gremlin') commandes.lancement_gremlin.lance = true;
      if (commande === 'lancement_ouvrir_lanceur') commandes.lancement_jeu.lanceurOuvert = commandes.lancement_jeu.lanceurVisible = true;
      if (commande in commandes) return structuredClone(commandes[commande]);
      if (commande.startsWith('plugin:window|') || commande.startsWith('plugin:resources|')) return null;
      inconnues.push(commande);
      throw `Commande inconnue de l'aperçu : ${commande}`;
    },
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: (_, id) => ecoutes.delete(id) };
}

/** Quelques prix inventés, à la forme de l'API UEX, pour la page Trading et l'encyclopédie. */
export function uex(chemin, racine) {
  const lieux = [['Area18', 'ArcCorp'], ['Lorville', 'Hurston'], ['New Babbage', 'microTech'], ['Orison', 'Crusader'], ['Port Tressler', 'microTech'], ['Everus Harbor', 'Hurston'], ['Baijini Point', 'ArcCorp'], ['Seraphim', 'Crusader']];
  const biens = ['Laranite', 'Agricium', 'Gold', 'Titanium', 'Medical Supplies', 'Quartz', 'Tungsten', 'Beryl'];
  const terminaux = lieux.map(([nickname, orbit_name], i) => ({ id: i + 1, id_orbit: i, moon_name: null, nickname, orbit_name, planet_name: orbit_name, star_system_name: 'Stanton', faction_name: 'United Empire of Earth', city_name: i < 4 ? nickname : null, space_station_name: i < 4 ? null : nickname, max_container_size: 32, is_auto_load: 1, is_available_live: 1 }));
  // Les gemmes ne s'achètent nulle part : quelques acheteurs seulement, dont un avant-poste posé sur une lune.
  const gemmes = [['Janalite', 2_150_000], ['Hadanite', 1_180_000], ['Dolivine', 310_000], ['Aphorite', 152_000], ['Feynmaline', 402_000], ['Beradom', 268_000], ['Glacosite', 181_000]];
  terminaux.push({ id: 9, id_orbit: 3, moon_name: 'Daymar', nickname: 'Shubin SCD-1', orbit_name: 'Crusader', planet_name: 'Crusader', star_system_name: 'Stanton', faction_name: 'United Empire of Earth', city_name: null, space_station_name: null, max_container_size: 8, is_auto_load: 0, is_available_live: 1 });
  if (chemin.startsWith('terminals')) return terminaux;
  if (/^(items|vehicles)/.test(chemin)) {
    catalogue ??= JSON.parse(lire(racine, 'donnees/patchs/5.0.0/catalogue.json')).objets;
    const vendus = catalogue.filter((o) => o.genre !== 'vaisseau' && /P4-AR|MedPen|Laser Pointer|Helmet/i.test(o.nom)).slice(0, 120).concat(catalogue.filter((o) => /(Pen|Stick) \(|OxyPen/.test(o.nom)), catalogue.filter((o) => /Smoothie|Fat Free Ice/.test(o.nom)), catalogue.filter((o) => ['arme', 'armure', 'arme_vaisseau', 'composant'].includes(o.genre) && !/Helmet|P4-AR/.test(o.nom)).filter((_, i) => i % 5 < 3)), vaisseaux = catalogue.filter((o) => o.genre === 'vaisseau').sort((a, b) => /Cutlass|Hermes/.test(b.nom) - /Cutlass|Hermes/.test(a.nom)).slice(0, 60), roulants = catalogue.filter((o) => o.genre === 'vehicule');
    const releve = { date_added: 1_700_000_000, date_modified: Math.round(Date.now() / 1000) - 86_400 * 3 };
    // Des relevés de tous les âges : le plus vieux d'un article passe le mois.
    const age = (k) => ({ date_modified: releve.date_modified - 86_400 * 9 * k });
    if (chemin.startsWith('items_prices_all')) return vendus.flatMap((o, i) => terminaux.slice(0, 1 + (i % 8)).map((t, k) => ({ id: i * 10 + k, id_item: i, id_terminal: t.id, price_buy: 900 + i * 37 + k * 11, price_sell: 0, item_name: o.nom, item_uuid: o.id, terminal_name: `Boutique ${t.nickname}`, ...releve, ...age(k) })));
    if (chemin.startsWith('vehicles_')) return [...vaisseaux, ...roulants, { nom: 'Argo MPUV Tractor' }].filter((_, i) => i < 4 || !chemin.includes('rentals') || i % 3 === 0).flatMap((o, i) => terminaux.slice(0, 1 + (i % 3)).map((t, k) => ({ id: i * 10 + k, id_vehicle: i + 1, id_terminal: t.id, [chemin.includes('rentals') ? 'price_rent' : 'price_buy']: chemin.includes('rentals') ? 21_000 + i * 900 + k : 1_100_000 + i * 73_000, vehicle_name: o.nom.split(' ').slice(1).join(' '), terminal_name: `${chemin.includes('rentals') ? 'Loueur' : 'Vendeur'} ${t.nickname}`, ...releve })));
    return vaisseaux.map((o, i) => ({ id: i + 1, name: o.nom, name_full: o.nom, uuid: o.id, is_spaceship: 1, scu: /Hermes/.test(o.nom) ? 288 : (i * 37) % 5 ? 8 + ((i * 53) % 400) : 0, container_sizes: '1,2,4,8,16,24,32' }));
  }
  if (chemin.startsWith('commodities_prices_history')) return [];
  if (chemin.startsWith('commodities_prices_all')) return [...gemmes.flatMap(([commodity_name, prix], g) => [0, 1, 2, 4, 8].filter((i) => (i + g) % 4 !== 3).map((i, k) => (
    { id_commodity: biens.length + g + 1, id_terminal: terminaux[i].id, price_buy: 0, price_sell: Math.round(prix * (1 - k * 0.035 - (i === 8 ? 0.06 : 0))), scu_buy: 0, scu_buy_avg: 0, scu_sell: 12, scu_sell_avg: 10, date_modified: Math.round(Date.now() / 1000) - 3600 * (2 + i * 5), commodity_name, container_sizes: '1', status_sell: 2, price_buy_avg: 0, price_sell_avg: Math.round(prix * 0.95) }
  ))), ...biens.flatMap((commodity_name, c) => terminaux.slice(0, 8).map((t, i) => {
    const achat = (i + c) % 3 === 0, prix = 900 + c * 420;
    return { id_commodity: c + 1, id_terminal: t.id, price_buy: achat ? prix : 0, price_sell: achat ? 0 : Math.round(prix * (1.12 + ((i * 7 + c) % 5) / 40)), scu_buy: achat ? 900 : 0, scu_buy_avg: 800, scu_sell: achat ? 0 : 700, scu_sell_avg: 640, date_modified: Math.round(Date.now() / 1000) - 3600 * (1 + i), commodity_name, container_sizes: '1,2,4,8,16,24,32', status_sell: 3, price_buy_avg: prix, price_sell_avg: prix * 1.15 };
  }))];
  if (chemin.startsWith('commodities_prices')) return [];
  return [...biens, ...gemmes.map(([nom]) => nom)].map((name, i) => ({ id: i + 1, name, is_illegal: 0, is_temporary: 0 }));
}
