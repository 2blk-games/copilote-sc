// Mesure ce que coûte chaque changement d'écran : temps où l'interface est figée (tâches de plus de 50 ms)
// et la plus longue, à la première ouverture puis à la suivante. Le vaisseau est un vrai modèle si on le donne.
//   node outils/apercu/fluidite.mjs [--vaisseau <fichier.glb>] [--dist <dossier>] [--frein 1] [--filtre 'Vol|Général']
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { poserFauxTauri, reponses, uex } from './faux-jeu.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { values: o } = parseArgs({ options: { vaisseau: { type: 'string' }, dist: { type: 'string', default: join(RACINE, 'app/dist') }, frein: { type: 'string', default: '1' }, scene: { type: 'string', default: 'croisiere' }, filtre: { type: 'string', default: '' } } });
const dist = resolve(o.dist);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const serveur = createServer((q, r) => {
  const chemin = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (chemin === '/__vaisseau' && o.vaisseau) { r.writeHead(200); return r.end(readFileSync(o.vaisseau)); }
  const f = normalize(join(dist, chemin === '/' ? 'index.html' : chemin));
  if (!f.startsWith(dist + sep) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
  r.end(readFileSync(f));
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const adresse = `http://127.0.0.1:${serveur.address().port}/`;
const { chromium } = createRequire(join(execSync('npm root -g').toString().trim(), 'x.js'))('playwright');
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1100, height: 640 }, deviceScaleFactor: 1, locale: 'fr-FR' });
page.on('pageerror', (e) => console.log('exception', e.message));
await page.route((u) => u.origin !== new URL(adresse).origin && !/^(data|blob):/.test(u.protocol), (r) => {
  const u = new URL(r.request().url());
  if (u.hostname === 'api.uexcorp.uk') return r.fulfill({ json: { status: 'ok', data: uex(u.pathname.replace(/^\/2\.0\//, ''), RACINE) }, headers: { 'access-control-allow-origin': '*' } });
  return r.abort();
});
await page.addInitScript(poserFauxTauri, { ...reponses(RACINE, o.scene, {}), etiquette: 'principale', vaisseau: !!o.vaisseau });
await page.addInitScript(() => {
  // Ici, sans carte graphique, dessiner figerait l'interface ; chez le joueur, la carte s'en charge à part.
  // On coupe donc le dessin lui-même : reste ce que l'app fait faire à l'interface.
  for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[f] = () => { window.__dessins = (window.__dessins ?? 0) + 1; };
  window.__longues = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longues.push(e.duration); }).observe({ type: 'longtask', buffered: true });
});
if (o.frein !== '1') await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(o.frein) });

const filtre = new RegExp(o.filtre);
const mesurer = async (titre, ouvrir) => {
  await page.evaluate(() => (window.__longues = [], window.__dessins = 0));
  if (!filtre.test(titre)) return;
  const debut = Date.now();
  await ouvrir();
  // fini quand rien n'a figé l'interface pendant une seconde
  await page.evaluate(async () => { let n = -1; while (n !== window.__longues.length) { n = window.__longues.length; await new Promise((r) => setTimeout(r, 2500)); if (window.__longues.length > 60) break; } });
  const l = await page.evaluate(() => window.__longues);
  const dessins = await page.evaluate(() => window.__dessins) / ((Date.now() - debut) / 1000);
  console.log(`${titre.padEnd(28)} figé ${String(Math.round(l.reduce((a, b) => a + b, 0))).padStart(5)} ms, au pire ${String(Math.round(Math.max(0, ...l))).padStart(5)} ms, ${Math.round(dessins)} dessins par seconde`);
};
const modules = ['Lancement', 'Missions', 'Session', 'Trading', 'Minage', 'Plans', 'Hangar', 'Commandes', 'Carte', 'Encyclopédie', 'Paramètres'];
const menu = page.getByRole('navigation', { name: 'Modules' });
const entree = (nom) => menu.getByRole('button', { name: nom, exact: true });
const onglet = (nom) => page.getByRole('group', { name: 'Écrans', exact: true }).getByRole('button', { name: nom, exact: true });
// Aux commandes, l'app s'ouvre toute seule sur l'écran Vol : son premier modèle se charge ici.
await mesurer('Démarrage sur Vol', () => page.goto(adresse));
for (const tour of ['1re fois', '2e fois']) {
  await entree('Tableau de bord').click();
  for (const e of ['Vol', 'Général']) await mesurer(`${e} (${tour})`, () => onglet(e).click({ timeout: 20000 }));
  await entree('Paramètres').click();
  for (const m of modules) await mesurer(`${m} (${tour})`, () => entree(m).click({ timeout: 20000 }));
}
await navigateur.close();
serveur.close();
