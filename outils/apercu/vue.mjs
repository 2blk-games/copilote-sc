// Aperçu de l'app hors de Windows : sert app/dist, simule le moteur Tauri et prend des captures.
//   node outils/apercu/vue.mjs --scene combat --route '#/tableau/vol' --taille 1600x900 --sortie vol.png
//   node outils/apercu/vue.mjs --tout /tmp/captures --taille 2560x1440
// Options et liste des routes : LISEZMOI.md, ou `--aide`.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { poserFauxTauri, reponses, uex } from './faux-jeu.mjs';
import { SCENES } from './scenes.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// Une route = ce que le joueur ouvre. Les fenêtres à part (#/ecran, #/panneau-…) ont une vraie adresse dans l'app ;
// les autres sont des clics dans la fenêtre principale : bouton du menu, puis onglet.
const ONGLETS = { general: 'Général', vol: 'Vol', pied: 'À pied', minage: 'Minage', trading: 'Trading', carte: 'Carte', actions: 'Actions', session: 'Session' };
const MODULES = { tableau: 'Tableau de bord', missions: 'Missions', session: 'Session', encyclopedie: 'Encyclopédie', hangar: 'Hangar', trading: 'Trading', carte: 'Carte', plans: 'Plans', minage: 'Minage', commandes: 'Commandes', lancement: 'Lancement', graphismes: 'Graphismes', parametres: 'Paramètres' };
const VUES_PLANS = { plans: 'Plans', wikelo: 'Wikelo', chasse: 'Ma chasse', rangs: 'Mes rangs' };
const VUES_HANGAR = { equipement: 'Équipement', armes: 'Armes', quantique: 'Quantique', comparer: 'Comparer', marche: 'Acheter, louer', flotte: 'Ma flotte', 'armes-pied': 'Armes à pied', armures: 'Armures', soins: 'Soins', vivres: 'Vivres' };
const VUES_TRADING = { routes: 'Routes', livraisons: 'Livraisons', loi: 'Loi', journal: 'Carnet de ventes', doc: 'Méthode' };
const VUES_MINAGE = { casse: 'Casse de roche', radar: 'Radar', pied: 'À pied et au ROC' };
const VUES_PARAMETRES = { reglages: 'Réglages', fonctions: 'Fonctions', voix: 'Voix', visage: 'Webcam et tête', telephone: 'Téléphone', traduction: 'Traduction du jeu', controle: 'Après une mise à jour', bugs: 'Bugs du jeu', versions: 'Versions', sauvegarde: 'Sauvegarde', souci: 'Un souci' };
const VUES_GRAPHISMES = { reglages: 'Réglages', mesures: 'Mesures', outils: 'Aller plus loin' };
const VUES_SESSION = { bilan: 'Bilan', historique: 'Historique', pertes: 'Pertes', partage: 'Partage', minuteurs: 'Minuteurs', tournee: 'Tournée', affaires: 'Mes affaires', entraide: 'Entraide', depart: 'Avant de partir', journal: 'Journal' };

// Ce que `--tout` parcourt : chaque écran, dans les scènes où il a quelque chose à montrer.
const TOURNEE = [
  ...['vide', 'croisiere', 'combat', 'gamelog'].map((s) => ['#/tableau/general', s]),
  ...['vide', 'croisiere', 'combat', 'missile', 'pannes', 'quantum', 'pose', 'demo'].map((s) => ['#/tableau/vol', s]),
  ...['vide', 'pied', 'blesse', 'froid', 'fournaise', 'combat'].map((s) => ['#/tableau/pied', s]),
  ...['vide', 'minage'].map((s) => ['#/tableau/minage', s]),
  ...['vide', 'cargaison'].map((s) => ['#/tableau/trading', s]),
  ['#/tableau/vol', 'hostile'], ['#/tableau/carte', 'quantum'], ['#/tableau/general', 'croisiere', { trajet: true }], ['#/carte', 'croisiere', { texte: 'levski', clic: ['css=.resultats li button', 'Tracer le trajet'] }], ['#/tableau/actions', 'vide'], ['#/tableau/actions', 'croisiere'],
  ...['trading', 'carte', 'minage', 'commandes'].flatMap((m) => [[`#/${m}`, 'vide'], [`#/${m}`, m === 'minage' ? 'minage' : 'croisiere']]),
  ...Object.keys(VUES_PLANS).map((v) => [`#/plans/${v}`, 'croisiere']), ['#/plans/plans', 'vide'], ['#/parametres', 'croisiere'], ['#/parametres/fonctions', 'vide'], ['#/parametres/fonctions', 'vide', { outils: 'aucun' }],
  ['#/missions', 'wikelo'], ['#/missions', 'vide'], ['#/missions', 'croisiere', { texte: 'quartz' }], ['#/tableau/general', 'wikelo'],
  ['#/ecran', 'combat'], ['#/ecran', 'vide'],
  ...Object.keys(VUES_SESSION).flatMap((v) => [[`#/session/${v}`, 'croisiere', { session: true }], [`#/session/${v}`, 'vide']]),
  ...['Gains', 'Pertes', 'Tout'].map((c) => ['#/session/historique', 'croisiere', { clic: [c === 'Pertes' ? 'css=.milieu .outils button:last-child' : c] }]), ['#/session/pertes', 'vide', { clic: ['Voir un exemple'] }], ['#/session/pertes', 'croisiere', { clic: ['À pied'] }],
  ['#/session/entraide', 'croisiere', { entraide: true }], ['#/session/entraide', 'croisiere', { entraide: true, clic: ["Demander de l'aide"] }], ['#/carte', 'croisiere', { entraide: true }],
  ['#/tableau/session', 'croisiere', { session: true }], ['#/tableau/session', 'vide'],
  ['#/encyclopedie', 'croisiere'], ...['casque', 'P4-AR', 'cutlass black', 'ouratite', 'Daymar', 'zzzz'].map((texte) => ['#/encyclopedie', 'croisiere', { texte }]),
  ['#/encyclopedie', 'croisiere', { texte: 'cutlass black', 'sans-uex': true }],
  ['#/hangar/equipement', 'vide'], ['#/hangar/equipement', 'croisiere'], ...['Mustang Alpha', 'Hammerhead', 'Freelancer DUR'].map((texte) => ['#/hangar/equipement', 'vide', { texte, clic: ['css=.champ li button'] }]),
  ['#/hangar/marche', 'croisiere'], ['#/hangar/marche', 'croisiere', { texte: 'roc', clic: ['css=.defile .nom'] }], ['#/hangar/marche', 'croisiere', { 'sans-uex': true }],
  ['#/hangar/armes', 'vide'], ['#/hangar/armes', 'vide', { texte: 'sledge' }], ['#/hangar/armes', 'vide', { texte: 'zzzz' }],
  ['#/hangar/flotte', 'vide'], ['#/hangar/flotte', 'croisiere', { flotte: true }],
  ['#/trading/livraisons', 'croisiere'], ['#/trading/livraisons', 'croisiere', { texte: 'teasa', clic: ['css=.champ .liste button'] }],
  ['#/trading/livraisons', 'croisiere', { texte: 'everus', clic: ['css=.champ .liste button', 'Là où je suis'] }], ['#/trading/livraisons', 'croisiere', { texte: 'zzzz' }],
  ...['journal', 'doc'].map((v) => [`#/trading/${v}`, 'croisiere']), ['#/minage/pied', 'croisiere'], ['#/minage/radar', 'minage', { texte: '7170' }], ['#/minage/radar', 'croisiere'],
  ['#/lancement', 'vide'], ...['a-faire', 'double', 'sans', 'nouveau'].map((setup) => ['#/lancement', 'vide', { setup }]), ['#/lancement', 'vide', { outils: 'aucun' }], ['#/', 'vide', { outils: 'question' }],
  ...['eteint', 'code', 'secours', 'bloque', 'relie'].map((telephone) => ['#/parametres/telephone', 'vide', { telephone }]),
  ['#/session/journal', 'vide'], ['#/parametres/visage', 'vide'], ['#/parametres/visage', 'croisiere'], ['#/parametres/visage', 'vide', { clic: ['Corriger', 'Allumer la webcam'] }], ['#/parametres/traduction', 'vide'], ['#/parametres/traduction', 'croisiere'],
  ...['coupee', 'annonces', 'telechargement', 'prete'].map((voix) => ['#/parametres/voix', 'croisiere', { voix, clic: voix === 'telechargement' ? ['css=.offre button'] : voix === 'prete' ? ['Tiens et parle', 'css=details:first-of-type summary'] : [] }]), ['#/parametres/voix', 'croisiere', { voix: 'prete', phrase: 'Coupe les moteurs.', clic: ['Tiens et parle'] }],
  ['#/parametres/bugs', 'pied'], ['#/carte', 'combat', { texte: 'beautiful glen', clic: ['css=.resultats li button', 'Tracer le trajet'] }],
  ...['installe', 'casse', 'fini'].map((controle) => ['#/parametres/controle', 'vide', { controle }]),
  ...Object.keys(VUES_GRAPHISMES).flatMap((v) => [[`#/graphismes/${v}`, 'croisiere'], [`#/graphismes/${v}`, 'vide', { pc: 'inconnu' }]]), ['#/graphismes/outils', 'vide', { pc: 'reshade' }],
  ['#/commandes', 'croisiere', { clic: ['Gauche', 'css=[data-commande="gachette"] .titre'] }],
  ['#/palette', 'croisiere'], ['#/palette', 'croisiere', { texte: 'daymar' }], ['#/palette', 'croisiere', { texte: 'où miner de la laranite' }],
  ...['sans', 'avec', 'erreur', 'plafond', 'lent'].map((ia) => ['#/palette', 'croisiere', { ia, texte: 'par où commencer le minage en solo ?', clic: ia === 'sans' || ia === 'plafond' ? [] : ["Demander à l'IA"] }]),
  ...['vaisseau', 'DRAK', 'BANU'].map((couleur) => ['#/parametres', 'croisiere', { couleur }]), ['#/tableau/vol', 'combat', { couleur: 'vaisseau' }], ['#/carte', 'croisiere', { couleur: 'ESPR' }],
  ['#/parametres/versions', 'vide'], ['#/parametres/versions', 'vide', { maj: '0.13.0-essai.320', clic: ['css=.canaux button:last-child'] }],
  ['#/parametres/souci', 'croisiere'], ['#/parametres/souci', 'croisiere', { souci: 'garde' }], ['#/parametres/souci', 'vide', { souci: 'panne' }], ['#/tableau/general', 'vide', { souci: 'panne' }],
  ['#/parametres/sauvegarde', 'vide'], ['#/parametres/sauvegarde', 'vide', { partage: 'moi', clic: ['Choisir un fichier'] }], ['#/parametres/sauvegarde', 'vide', { partage: 'casse', clic: ['Choisir un fichier'] }], ['#/parametres/sauvegarde', 'vide', { partage: 'avant' }], ['#/', 'vide', { outils: 'question', partage: 'autre', clic: ['J\'ai un fichier'] }],
  ['#/parametres', 'croisiere', { ia: 'avec', hud: 'complet' }],
];
const HUDS = [['croisiere', {}], ['croisiere', { trajet: true }], ['croisiere', { entraide: true }], ['croisiere', { session: true }], ['quantum', { session: true }], ['combat', {}], ['missile', {}], ['pied', {}], ['vide', { session: true }], ['menu', { session: true }]];
const PANNEAUX = ['situation', 'lieu', 'mission', 'gains', 'minuteurs', 'hangars', 'tournee', 'quantum', 'solde', 'vaisseau', 'coque', 'armes', 'defense', 'energie', 'commandes', 'journal', 'vol', 'pied', 'actions', 'minage', 'radar', 'hologramme', 'carte', 'commerce'];

const { values: o } = parseArgs({ options: {
  scene: { type: 'string', default: 'croisiere' }, route: { type: 'string', default: '#/' }, taille: { type: 'string', default: '1600x900' },
  sortie: { type: 'string', default: 'apercu.png' }, tout: { type: 'string' }, filtre: { type: 'string' }, dist: { type: 'string', default: join(RACINE, 'app/dist') },
  clic: { type: 'string', multiple: true, default: [] }, texte: { type: 'string' }, souris: { type: 'string' }, attente: { type: 'string', default: '900' }, maj: { type: 'string' },
  voix: { type: 'string', default: 'coupee' }, phrase: { type: 'string' },
  assistant: { type: 'boolean', default: false }, 'sans-modele': { type: 'boolean', default: false }, 'sans-commandes': { type: 'boolean', default: false }, 'touche-prise': { type: 'boolean', default: false }, aide: { type: 'boolean', default: false },
  souci: { type: 'string', default: 'rien' }, partage: { type: 'string', default: 'autre' },
  foip: { type: 'string', default: 'active' }, tenue: { type: 'string' }, couleur: { type: 'string' }, visage: { type: 'boolean', default: false }, vaisseau: { type: 'string' }, ia: { type: 'string', default: 'sans' }, setup: { type: 'string', default: 'pret' }, outils: { type: 'string', default: 'tous' }, telephone: { type: 'string', default: 'eteint' }, controle: { type: 'string', default: 'rien' }, pc: { type: 'string', default: 'connu' }, session: { type: 'boolean', default: false }, trajet: { type: 'boolean', default: false }, entraide: { type: 'boolean', default: false }, flotte: { type: 'boolean', default: false }, 'sans-uex': { type: 'boolean', default: false }, hud: { type: 'string' }, fond: { type: 'string', default: 'sombre' }, 'modele-stick': { type: 'string' },
} });
if (o.aide || !SCENES[o.scene]) {
  console.log(readFileSync(join(RACINE, 'outils/apercu/LISEZMOI.md'), 'utf8'));
  if (!o.aide) console.error(`Scène inconnue : ${o.scene}. Scènes : ${Object.keys(SCENES).join(', ')}`);
  process.exit(o.aide ? 0 : 1);
}
if (!existsSync(join(o.dist, 'index.html'))) { console.error(`Rien dans ${o.dist} : lance d'abord « npm run build -w app ».`); process.exit(1); }

function chargerPlaywright() {
  const ici = createRequire(import.meta.url);
  try { return ici('playwright'); } catch { return createRequire(join(execSync('npm root -g').toString().trim(), 'x.js'))('playwright'); }
}

// L'app est servie avec la même politique de sécurité que dans la vraie fenêtre : ce qu'elle bloque se voit ici.
const CSP = JSON.parse(readFileSync(join(RACINE, 'app/src-tauri/tauri.conf.json'), 'utf8')).app.security.csp.replace("default-src 'self'", "default-src 'self'; script-src 'self' 'unsafe-inline'");
// Ce qu'il y a derrière le HUD : l'espace, ou le sol clair d'une planète en plein jour (le pire cas).
const fond = (css) => `body::after { content: ''; position: fixed; inset: 0; z-index: -1; background: ${css}; }`;
const FONDS = { sombre: fond('radial-gradient(circle at 30% 40%, #1b2440, #04060c)'), clair: fond('linear-gradient(170deg, #dfe9f5 0 45%, #f4ead2 45% 70%, #cdb98f)') };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const dist = resolve(o.dist);
const serveur = createServer((q, r) => {
  const chemin = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  // Le modèle 3D du SOL-R n'est pas dans le dépôt (ADR 0015) : l'aperçu le lit là où on le lui indique.
  // La tenue portée, tirée du jeu du joueur : hors du dépôt elle aussi.
  if (chemin === '/__tenue' && o.tenue && existsSync(o.tenue)) { r.writeHead(200, { 'content-type': 'model/gltf-binary' }); return r.end(readFileSync(o.tenue)); }
  if (chemin === '/__vaisseau' && o.vaisseau && existsSync(o.vaisseau)) { r.writeHead(200, { 'content-type': 'model/gltf-binary' }); return r.end(readFileSync(o.vaisseau)); }
  if (chemin === '/__modele-stick' && o['modele-stick'] && existsSync(o['modele-stick'])) { r.writeHead(200, { 'content-type': 'model/gltf-binary' }); return r.end(readFileSync(o['modele-stick'])); }
  const f = normalize(join(dist, chemin === '/' ? 'index.html' : chemin));
  if (!f.startsWith(dist + sep) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'content-security-policy': CSP });
  r.end(readFileSync(f));
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const adresse = `http://127.0.0.1:${serveur.address().port}/`;
const navigateur = await chargerPlaywright().chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });

/** Ce qui se voit mal : débordements hors de la fenêtre, défilements, textes « undefined », « NaN »… */
function controler() {
  const defauts = [];
  const nom = (e) => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? '.' + e.className.replace(/svelte-\w+/g, '').trim().split(/\s+/).join('.') : ''}`;
  const texte = document.body.innerText;
  for (const mot of texte.match(/\b(undefined|NaN|\[object Object\]|Infinity)\b/g) ?? []) defauts.push(`texte « ${mot} »`);
  if (texte.trim().length < 15) defauts.push('écran vide');
  for (const e of document.querySelectorAll('body *')) {
    const s = getComputedStyle(e);
    if (s.visibility === 'hidden' || s.display === 'none') continue;
    const dy = e.scrollHeight - e.clientHeight, dx = e.scrollWidth - e.clientWidth;
    if (e.clientHeight > 0 && /auto|scroll/.test(s.overflowY) && dy > 1) defauts.push(`défile en hauteur : ${nom(e)} (+${dy})`);
    if (e.clientWidth > 0 && /auto|scroll/.test(s.overflowX) && dx > 1) defauts.push(`défile en largeur : ${nom(e)} (+${dx})`);
    if (e.clientHeight > 0 && s.overflowY === 'hidden' && dy > 3 && e.children.length && !e.closest('svg')) defauts.push(`rogné en hauteur : ${nom(e)}${e.querySelector(':scope > header h2') ? ` « ${e.querySelector(':scope > header h2').textContent.trim()} »` : ''} (${dy})`);
    if (e.clientWidth > 0 && s.overflowX === 'hidden' && s.textOverflow === 'ellipsis' && dx > 1) defauts.push(`texte coupé : ${nom(e)} « ${e.textContent.trim().slice(0, 50)} »`);
  }
  return [...new Set(defauts)];
}

async function capturer({ route, scene, taille, sortie, ...plus }) {
  const p = { ...o, ...plus }, { clic: clics, texte } = p;
  const [width, height] = taille.split('x').map(Number);
  const [module = '', sous] = route.replace(/^#?\/?/, '').split('/');
  const aPart = module === 'ecran' || module === 'hud' || module.startsWith('panneau-');
  const page = await navigateur.newPage({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'fr-FR', timezoneId: 'Europe/Paris', reducedMotion: 'reduce' });
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(`exception : ${e.message}`));
  // Chromium sans carte graphique se plaint de la lenteur de WebGL : ce n'est pas un défaut de l'app.
  page.on('console', (m) => { if (/error|warning/.test(m.type()) && !/GPU stall|GL Driver|WebGL/i.test(m.text())) erreurs.push(`console ${m.type()} : ${m.text()}`); });
  // Aucun appel ne sort : UEX reçoit des prix inventés, le reste est coupé.
  await page.route((u) => u.origin !== new URL(adresse).origin && !/^(data|blob):/.test(u.protocol), (r) => {
    const u = new URL(r.request().url());
    const entetes = { 'access-control-allow-origin': '*' };
    if (u.hostname === 'api.uexcorp.uk' && !p['sans-uex']) return r.fulfill({ json: { status: 'ok', data: uex(u.pathname.replace(/^\/2\.0\//, ''), RACINE) }, headers: entetes });
    if (u.hostname === 'api.star-citizen.wiki') return r.fulfill({ json: { data: [], meta: { last_page: 1 } }, headers: entetes });
    // La liste des bugs connus, relue en ligne : celle du dépôt.
    const paquet = u.hostname === 'raw.githubusercontent.com' && u.pathname.match(/\/(donnees\/patchs\/[\d.]+\/bugs-connus\.json)$/)?.[1];
    if (paquet) return r.fulfill({ json: JSON.parse(readFileSync(join(RACINE, paquet), 'utf8')), headers: entetes });
    return r.abort();
  });
  await page.addInitScript(poserFauxTauri, { ...reponses(RACINE, scene, { maj: p.maj, assistant: p.assistant, sansModele: p['sans-modele'], tenue: !!o.tenue, visage: p.visage, vaisseau: !!o.vaisseau, sansCommandes: p['sans-commandes'], souci: p.souci, partage: p.partage, ia: p.ia, foip: p.foip, setup: p.setup, couleur: p.couleur, outils: p.outils, telephone: p.telephone, touchePrise: p['touche-prise'], controle: p.controle, pc: p.pc, voix: p.voix, phrase: p.phrase, session: p.session, entraide: p.entraide, trajet: p.trajet, hud: p.hud, modeleStick: !!o['modele-stick'] }), vaisseau: !!o.vaisseau, etiquette: module === 'hud' ? 'hud' : aPart ? `f-${module}` : 'principale' });
  if (scene === 'minage') await page.addInitScript(() => localStorage.setItem('copilote.minage.v1', JSON.stringify({ masse: 6200, resistance: 24, instabilite: 0.3 })));
  if (module === 'plans' && sous && sous !== 'plans') await page.addInitScript((l) => localStorage.setItem('copilote.plans.v1', l), chasse());
  if (module === 'hangar' && sous === 'comparer') await page.addInitScript(() => localStorage.setItem('copilote.comparer.v1', JSON.stringify(['DRAK_Cutlass_Black', 'MISC_Freelancer', 'AEGS_Gladius'])));
  // Un moment noté en jeu hier soir, et des réglages importés avant-hier.
  if (p.souci === 'garde') await page.addInitScript(() => localStorage.setItem('copilote.soucis.v1', JSON.stringify([{ id: 'x', le: Date.now() - 65_000_000, ecran: 'Trading › routes', faits: [{ t: Date.now() - 65_300_000, sorte: 'ecran', texte: 'Trading › routes' }, { t: Date.now() - 65_010_000, sorte: 'erreur', texte: 'UEX ne répond pas', fois: 6 }] }])));
  if (p.partage === 'avant') await page.addInitScript(() => localStorage.setItem('copilote.partage.avant.v1', JSON.stringify({ le: Date.now() - 170_000_000, groupes: ['voix'], fichier: { copilote: 'reglages', format: 1, choix: { 'voix.volume': 0.4 } } })));
  if (p.flotte) await page.addInitScript((l) => localStorage.getItem('copilote.hangar.v1') ?? localStorage.setItem('copilote.hangar.v1', l), flotte());
  await page.goto(adresse + (aPart ? `#/${module}` : ''));
  await page.waitForTimeout(400);
  if (module === 'hud') await page.addStyleTag({ content: FONDS[p.fond] ?? FONDS.sombre }).catch(() => {});
  if (module === 'palette') { await page.keyboard.press('Control+k'); await page.locator('.palette .exemples').waitFor({ timeout: 15000 }).catch(() => erreurs.push('palette : données jamais prêtes')); }
  const clic = async (cible) => { await cible.first().click({ timeout: 12000 }).catch((e) => erreurs.push(`introuvable : ${e.message.split('\n').slice(0, 6).join(' | ')}`)); await page.waitForTimeout(250); };
  if (!aPart && MODULES[module] && module !== 'tableau') await clic(page.getByRole('navigation', { name: 'Modules' }).getByRole('button', { name: MODULES[module], exact: true }));
  const vue = { plans: VUES_PLANS, session: VUES_SESSION, hangar: VUES_HANGAR, trading: VUES_TRADING, minage: VUES_MINAGE, graphismes: VUES_GRAPHISMES, parametres: VUES_PARAMETRES }[module]?.[sous];
  if (sous) await clic(page.getByRole('group', { name: vue ? 'Vues' : 'Écrans', exact: true }).getByRole('button', { name: vue ? new RegExp(`^${vue}( \\(.*)?$`) : ONGLETS[sous], exact: true }));
  if (module === 'encyclopedie') await page.locator('.ecran .deux').waitFor({ timeout: 15000 }).catch(() => erreurs.push('encyclopédie : données jamais prêtes'));
  if (module === 'missions') await page.locator('.ecran .deux').waitFor({ timeout: 15000 }).catch(() => erreurs.push('missions : données jamais prêtes'));
  if (module === 'hangar') await page.locator('.corps input, .corps .tuile').first().waitFor({ timeout: 15000 }).catch(() => erreurs.push('hangar : données jamais prêtes'));
  if (texte) { await page.locator(module === 'hangar' ? 'main input[type=search]' : 'main input[type=search], .palette input, main input[type=text]')
    .last().fill(texte, { timeout: 4000 }).catch(() => erreurs.push('aucun champ de recherche ici')); await page.waitForTimeout(300); }
  for (const c of clics) await clic(c.startsWith('css=') ? page.locator(c.slice(4)) : page.getByRole('button', { name: c }));
  // La souris sur le modèle 3D : glisser de tant de pixels, puis tant de crans de molette.
  if (p.souris) {
    const [dx, dy, crans] = p.souris.split(',').map(Number);
    const b = await page.locator('.toile').first().boundingBox();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.waitForTimeout(Number(p.attente) / 2);
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up();
    if (crans) { await page.mouse.move(x + dx * 0.2, y - b.height / 4); await page.mouse.wheel(0, -100 * crans); };
  }
  await page.waitForTimeout(Number(o.attente) + (o.maj ? 4200 : 0) + (module === 'trading' ? 1500 : 0) + (/ency|palette/.test(module) ? 500 : 0));
  await page.screenshot({ path: sortie });
  const inconnues = await page.evaluate(() => window.__apercuInconnues);
  const defauts = await page.evaluate(controler);
  await page.close();
  return { erreurs: [...new Set([...erreurs, ...inconnues.map((c) => `commande sans réponse : ${c}`)])], defauts };
}

/** Une liste de chasse et des rangs, pour que ces vues ne soient pas vides. */
function chasse() {
  const m = JSON.parse(readFileSync(join(RACINE, 'donnees/patchs/5.0.0/missions.json'), 'utf8'));
  const gagnables = m.plans.filter((p) => !p.depart && p.recette?.length).filter((_, i) => i % 97 === 0).slice(0, 5).map((p) => `plan:${p.id}`);
  return JSON.stringify({ rangs: {}, manuels: {}, chasse: gagnables, coches: {} });
}

/** Une flotte de quatre vaisseaux : un surnommé et modifié, deux du même modèle, un modèle disparu du patch. */
function flotte() {
  const v = (cle, id, plus = {}) => ({ cle, id, surnom: '', note: '', choix: {}, ajouteLe: 1, ...plus });
  return JSON.stringify({ flotte: [v('a', 'DRAK_Cutlass_Black', { surnom: 'Le Corbeau', note: 'Assurance à vie, rangé à Area18', choix: { 2: 'KLWE_LaserRepeater_S3', 3: 'KLWE_LaserRepeater_S3' } }),
    v('b', 'RSI_Hermes'), v('c', 'RSI_Hermes', { surnom: 'Fret du groupe' }), v('d', 'ANCIEN_Modele_Disparu')] });
}

const dire = (titre, { erreurs, defauts }) => { console.log(`${erreurs.length ? '✗' : '✓'} ${titre}`); for (const e of erreurs) console.log(`    ${e}`); for (const d of defauts) console.log(`    · ${d}`); return erreurs.length; };
let rate = 0;
if (o.tout) {
  mkdirSync(o.tout, { recursive: true });
  const liste = [...TOURNEE.map(([route, scene, plus = {}]) => ({ route, scene, taille: o.taille, ...plus })),
    ...HUDS.flatMap(([scene, plus]) => ['complet', 'bande'].flatMap((hud) => ['sombre', 'clair'].map((fond) => ({ route: '#/hud', scene, taille: hud === 'bande' ? '900x46' : '400x290', hud, fond, ...plus })))), ...PANNEAUX.map((p) => ({ route: `#/panneau-${p}`, scene: p === 'pied' ? 'pied' : p === 'minage' ? 'minage' : 'combat', taille: '440x340', session: /minuteurs|tournee/.test(p) }))];
  for (const c of liste) {
    const nom = `${c.route.replace(/^#\//, '').replaceAll('/', '-')}_${c.scene}${['texte', 'ia', 'setup', 'outils', 'souci', 'partage', 'telephone', 'hud', 'fond'].map((k) => c[k] && `_${c[k]}`).filter(Boolean).join('').normalize('NFD').replace(/[^\w-]+/g, '-')}${c.session ? '_carnet' : ''}${c.entraide ? `_reperes${c.clic?.length ?? ''}` : ''}${c.trajet ? '_trajet' : ''}${c.flotte ? '_flotte' : ''}${c['sans-uex'] ? '_sans-uex' : ''}_${c.taille}`;
    if (o.filtre && !new RegExp(o.filtre).test(nom)) continue;
    rate += dire(nom, await capturer({ ...c, sortie: join(o.tout, `${nom}.png`) }));
  }
} else {
  mkdirSync(dirname(resolve(o.sortie)), { recursive: true });
  rate += dire(`${o.route} (${o.scene}, ${o.taille}) → ${o.sortie}`, await capturer({ route: o.route, scene: o.scene, taille: o.taille, sortie: o.sortie }));
}
await navigateur.close();
serveur.close();
process.exitCode = rate ? 1 : 0;
