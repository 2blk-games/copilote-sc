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
const ONGLETS = { general: 'Général', vol: 'Vol', pied: 'À pied', minage: 'Minage', trading: 'Trading', carte: 'Carte', actions: 'Actions' };
const MODULES = { tableau: 'Tableau de bord', journal: 'Journal', trading: 'Trading', carte: 'Carte', plans: 'Plans', traduction: 'Traduction', minage: 'Minage', commandes: 'Commandes', parametres: 'Paramètres' };
const VUES_PLANS = { plans: 'Plans', wikelo: 'Wikelo', chasse: 'Ma chasse', rangs: 'Mes rangs' };

// Ce que `--tout` parcourt : chaque écran, dans les scènes où il a quelque chose à montrer.
const TOURNEE = [
  ...['vide', 'croisiere', 'combat', 'gamelog'].map((s) => ['#/tableau/general', s]),
  ...['vide', 'croisiere', 'combat', 'missile', 'quantum', 'pose', 'demo'].map((s) => ['#/tableau/vol', s]),
  ...['vide', 'pied', 'combat'].map((s) => ['#/tableau/pied', s]),
  ...['vide', 'minage'].map((s) => ['#/tableau/minage', s]),
  ...['vide', 'cargaison'].map((s) => ['#/tableau/trading', s]),
  ['#/tableau/carte', 'quantum'], ['#/tableau/actions', 'vide'], ['#/tableau/actions', 'croisiere'],
  ...['trading', 'carte', 'minage', 'journal', 'traduction', 'commandes'].flatMap((m) => [[`#/${m}`, 'vide'], [`#/${m}`, m === 'minage' ? 'minage' : 'croisiere']]),
  ...Object.keys(VUES_PLANS).map((v) => [`#/plans/${v}`, 'croisiere']), ['#/plans/plans', 'vide'], ['#/parametres', 'croisiere'],
  ['#/ecran', 'combat'], ['#/ecran', 'vide'],
];
const PANNEAUX = ['situation', 'lieu', 'mission', 'gains', 'quantum', 'solde', 'vaisseau', 'coque', 'armes', 'defense', 'energie', 'commandes', 'journal', 'vol', 'pied', 'actions', 'minage', 'hologramme', 'carte', 'commerce'];

const { values: o } = parseArgs({ options: {
  scene: { type: 'string', default: 'croisiere' }, route: { type: 'string', default: '#/' }, taille: { type: 'string', default: '1600x900' },
  sortie: { type: 'string', default: 'apercu.png' }, tout: { type: 'string' }, filtre: { type: 'string' }, dist: { type: 'string', default: join(RACINE, 'app/dist') },
  clic: { type: 'string', multiple: true, default: [] }, texte: { type: 'string' }, attente: { type: 'string', default: '900' }, maj: { type: 'string' },
  assistant: { type: 'boolean', default: false }, 'sans-modele': { type: 'boolean', default: false }, 'sans-commandes': { type: 'boolean', default: false }, aide: { type: 'boolean', default: false },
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
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const dist = resolve(o.dist);
const serveur = createServer((q, r) => {
  const chemin = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const f = normalize(join(dist, chemin === '/' ? 'index.html' : chemin));
  if (!f.startsWith(dist + sep) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'content-security-policy': CSP });
  r.end(readFileSync(f));
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const adresse = `http://127.0.0.1:${serveur.address().port}/`;
const navigateur = await chargerPlaywright().chromium.launch();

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
    if (e.clientHeight > 0 && s.overflowY === 'hidden' && dy > 3 && e.children.length && !e.closest('svg')) defauts.push(`rogné en hauteur : ${nom(e)} (${dy})`);
    if (e.clientWidth > 0 && s.overflowX === 'hidden' && s.textOverflow === 'ellipsis' && dx > 1) defauts.push(`texte coupé : ${nom(e)} « ${e.textContent.trim().slice(0, 50)} »`);
  }
  return [...new Set(defauts)];
}

async function capturer({ route, scene, taille, sortie, clics = [], texte }) {
  const [width, height] = taille.split('x').map(Number);
  const [module = '', sous] = route.replace(/^#?\/?/, '').split('/');
  const aPart = module === 'ecran' || module.startsWith('panneau-');
  const page = await navigateur.newPage({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'fr-FR', timezoneId: 'Europe/Paris', reducedMotion: 'reduce' });
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(`exception : ${e.message}`));
  // Chromium sans carte graphique se plaint de la lenteur de WebGL : ce n'est pas un défaut de l'app.
  page.on('console', (m) => { if (/error|warning/.test(m.type()) && !/GPU stall|GL Driver|WebGL/i.test(m.text())) erreurs.push(`console ${m.type()} : ${m.text()}`); });
  // Aucun appel ne sort : UEX reçoit des prix inventés, le reste est coupé.
  await page.route((u) => u.origin !== new URL(adresse).origin && !/^(data|blob):/.test(u.protocol), (r) => {
    const u = new URL(r.request().url());
    const entetes = { 'access-control-allow-origin': '*' };
    if (u.hostname === 'api.uexcorp.uk') return r.fulfill({ json: { status: 'ok', data: uex(u.pathname.replace(/^\/2\.0\//, '')) }, headers: entetes });
    if (u.hostname === 'api.star-citizen.wiki') return r.fulfill({ json: { data: [], meta: { last_page: 1 } }, headers: entetes });
    return r.abort();
  });
  await page.addInitScript(poserFauxTauri, { ...reponses(RACINE, scene, { maj: o.maj, assistant: o.assistant, sansModele: o['sans-modele'], sansCommandes: o['sans-commandes'] }), etiquette: aPart ? `f-${module}` : 'principale' });
  if (scene === 'minage') await page.addInitScript(() => localStorage.setItem('copilote.minage.v1', JSON.stringify({ masse: 6200, resistance: 24, instabilite: 0.3 })));
  if (module === 'plans' && sous && sous !== 'plans') await page.addInitScript((l) => localStorage.setItem('copilote.plans.v1', l), chasse());
  await page.goto(adresse + (aPart ? `#/${module}` : ''));
  await page.waitForTimeout(400);
  const clic = async (cible) => { await cible.first().click({ timeout: 4000 }).catch((e) => erreurs.push(`introuvable : ${e.message.split('\n')[0]}`)); await page.waitForTimeout(250); };
  if (!aPart && MODULES[module] && module !== 'tableau') await clic(page.getByRole('navigation', { name: 'Modules' }).getByRole('button', { name: MODULES[module], exact: true }));
  if (sous) await clic(page.getByRole('group', { name: module === 'plans' ? 'Vues' : 'Écrans', exact: true }).getByRole('button', { name: module === 'plans' ? new RegExp(`^${VUES_PLANS[sous]}`) : ONGLETS[sous], exact: true }));
  for (const c of clics) await clic(c.startsWith('css=') ? page.locator(c.slice(4)) : page.getByRole('button', { name: c }));
  if (texte) { await page.locator('input[type=search], input[type=text]').first().fill(texte); await page.waitForTimeout(300); }
  await page.waitForTimeout(Number(o.attente) + (o.maj ? 4200 : 0) + (module === 'trading' ? 1500 : 0));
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

const dire = (titre, { erreurs, defauts }) => { console.log(`${erreurs.length ? '✗' : '✓'} ${titre}`); for (const e of erreurs) console.log(`    ${e}`); for (const d of defauts) console.log(`    · ${d}`); return erreurs.length; };
let rate = 0;
if (o.tout) {
  mkdirSync(o.tout, { recursive: true });
  const liste = [...TOURNEE.map(([route, scene]) => ({ route, scene, taille: o.taille })), ...PANNEAUX.map((p) => ({ route: `#/panneau-${p}`, scene: p === 'pied' ? 'pied' : p === 'minage' ? 'minage' : 'combat', taille: '440x340' }))];
  for (const c of liste) {
    const nom = `${c.route.replace(/^#\//, '').replaceAll('/', '-')}_${c.scene}_${c.taille}`;
    if (o.filtre && !new RegExp(o.filtre).test(nom)) continue;
    rate += dire(nom, await capturer({ ...c, sortie: join(o.tout, `${nom}.png`) }));
  }
} else {
  mkdirSync(dirname(resolve(o.sortie)), { recursive: true });
  rate += dire(`${o.route} (${o.scene}, ${o.taille}) → ${o.sortie}`, await capturer({ route: o.route, scene: o.scene, taille: o.taille, sortie: o.sortie, clics: o.clic, texte: o.texte }));
}
await navigateur.close();
serveur.close();
process.exitCode = rate ? 1 : 0;
