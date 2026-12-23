// La liaison directe du téléphone, de bout en bout, dans un vrai Chromium qui NE fait PAS confiance au
// certificat du PC : la page publique (site/telephone, servie ici en local et déclarée « Internet »),
// la question du réseau local, le jumelage, les coupures, le retour sans rescanner.
//   npm run build -w app && cargo build -p telephone --example vitrine
//   node outils/apercu/telephone-direct.mjs [--sortie /tmp/tel]
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { reponses } from './faux-jeu.mjs';
import { SCENES, carnet } from './scenes.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { values: o } = parseArgs({ options: { sortie: { type: 'string', default: '/tmp/telephone' } } });
const { chromium } = createRequire(join(execSync('npm root -g').toString().trim(), 'x.js'))('playwright');
mkdirSync(o.sortie, { recursive: true });
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const verifier = (vrai, quoi) => { console.log(`${vrai ? '✓' : '✗'} ${quoi}`); if (!vrai) process.exitCode = 1; };

const tmp = mkdtempSync(join(tmpdir(), 'direct-'));
const fichiers = ['scene', 'carnet', 'actions'].map((n) => join(tmp, `${n}.json`));
const { commandes } = reponses(RACINE, 'croisiere', {});
writeFileSync(fichiers[0], JSON.stringify(SCENES.croisiere(Date.now(), 'x')));
writeFileSync(fichiers[1], JSON.stringify({ minuteurs: carnet(Date.now()).minuteurs, favoris: [] }));
writeFileSync(fichiers[2], JSON.stringify(commandes.actions_jeu));

let pc, journal;
async function allumerPc() {
  journal = '';
  pc = spawn(join(RACINE, 'target/debug/examples/vitrine'), [join(RACINE, 'app/dist'), ...fichiers], { env: { ...process.env, VITRINE_DOSSIER: join(tmp, 'pc') } });
  pc.stdout.on('data', (d) => (journal += d));
  pc.stderr.pipe(process.stderr);
  while (!/directe (\S+)\n/.test(journal)) await pause(50);
  return /directe [^#]+(#\S+)\n/.exec(journal)[1];
}
const eteindrePc = async () => { pc.kill('SIGKILL'); await pause(200); };
process.on('exit', () => pc?.kill());

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
let internet = true;
const site = createServer((q, r) => {
  const f = join(RACINE, 'site', new URL(q.url, 'http://x').pathname.replace('/copilote-sc/', '/').replace(/\/$/, '/index.html'));
  if (!internet) return q.socket.destroy();
  if (!existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[extname(f)] }).end(readFileSync(f));
});
await new Promise((ok) => site.listen(4099, '127.0.0.1', ok));
const PAGE = 'http://localhost:4099/copilote-sc/telephone/';

// `chromium` complet (pas la version réduite) : c'est lui qui a la question du réseau local.
const navigateur = await chromium.launch({ channel: 'chromium', args: ['--ip-address-space-overrides=127.0.0.1:4099=public'] });
async function telephone(accorder = true) {
  const c = await navigateur.newContext({ viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true, locale: 'fr-FR',
    userAgent: 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36' });
  await c.grantPermissions(accorder ? ['screen-wake-lock', 'local-network-access'] : ['screen-wake-lock']);
  const page = await c.newPage();
  page.erreurs = [];
  page.on('pageerror', (e) => page.erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/WebTransport|ERR_(QUIC|CONN|EMPTY|NETWORK|TIMED|ADDRESS|BLOCKED_BY_LOCAL)/.test(m.text())) page.erreurs.push(m.text()); });
  return page;
}
const relie = (p, ms = 12000) => p.getByRole('heading', { name: 'Relié à ton PC' }).waitFor({ timeout: ms }).then(() => true, () => false);
const vitesse = (p, texte, ms = 15000) => p.locator('.panneau main:not(.perime)').getByText(texte, { exact: false }).first().waitFor({ timeout: ms }).then(() => true, () => false);

let invitation = await allumerPc();
const a = await telephone();
let t0 = Date.now();
await a.goto(PAGE + invitation);
verifier(await relie(a), `relié sans avertissement de certificat, ${Date.now() - t0} ms après l'ouverture de la page`);
if (process.exitCode) { console.log(await a.locator('body').innerText(), a.erreurs, 'autorisation', await a.evaluate(() => navigator.permissions.query({ name: 'local-network' }).then((p) => p.state, String))); process.exit(); }
verifier(!a.url().includes('#'), 'le code a quitté l\'adresse');
await a.getByRole('button', { name: 'Afficher le panneau' }).tap();
verifier(await vitesse(a, '912'), 'état du jeu reçu en direct');
verifier(await a.evaluate(() => isSecureContext && navigator.wakeLock.request('screen').then((v) => v.type === 'screen', () => false)), 'écran tenu allumé');
verifier(await a.getByRole('button', { name: /écran peut s'éteindre/ }).count() === 0, 'le panneau aussi tient l\'écran allumé');

const verrou = a.getByRole('navigation').getByRole('button').last();
const b = await verrou.boundingBox();
await a.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await a.mouse.down(); await pause(1300); await a.mouse.up();
await a.getByRole('button', { name: /^Feux/ }).tap(); await pause(400);
verifier((journal.match(/declencher_action/g) ?? []).length === 1, 'un appui, une action');

// Le PC s'arrête puis revient : même téléphone, pas de rescan.
await eteindrePc();
verifier(await a.getByText('PC injoignable').waitFor({ timeout: 15000 }).then(() => true, () => false), 'PC arrêté : le panneau le dit');
writeFileSync(fichiers[0], JSON.stringify(SCENES.combat(Date.now(), 'x')));
invitation = await allumerPc(); t0 = Date.now();
verifier(await vitesse(a, '214'), `PC relancé : le panneau repart seul (${Date.now() - t0} ms)`);

// L'icône de l'écran d'accueil, sans Internet : la page gardée suffit.
await a.evaluate(() => navigator.serviceWorker.ready); await pause(500);
internet = false; t0 = Date.now();
await a.goto(PAGE);
verifier(await relie(a), `rouvert sans Internet ni QR code (${Date.now() - t0} ms)`);
internet = true;

// La box a donné une autre adresse au PC : la première connue ne répond plus, une autre oui.
await a.evaluate(() => { const c = JSON.parse(localStorage.getItem('copilote.pc.v1')); if (c.empreintes.length < 30) throw new Error('empreintes de l\'année absentes'); localStorage.setItem('copilote.pc.v1', JSON.stringify({ ...c, hotes: ['192.168.77.99', ...c.hotes] })); });
t0 = Date.now();
await a.reload();
verifier(await relie(a), `adresse du PC changée : retrouvé (${Date.now() - t0} ms)`);

// Le navigateur gèle la page (écran éteint, autre appli), puis elle revient.
await a.getByRole('button', { name: 'Afficher le panneau' }).tap();
const cdp = await a.context().newCDPSession(a);
await cdp.send('Page.setWebLifecycleState', { state: 'frozen' }); await pause(4000);
writeFileSync(fichiers[0], JSON.stringify(SCENES.croisiere(Date.now(), 'x')));
await cdp.send('Page.setWebLifecycleState', { state: 'active' });
verifier(await vitesse(a, '912', 15000), 'retour de veille : à jour');

// Un deuxième téléphone, puis un code déjà pris.
const z = await telephone();
await z.goto(PAGE + invitation);
verifier(await relie(z), 'deuxième téléphone relié');
const tard = await telephone();
await tard.goto(PAGE + invitation);
verifier(await tard.getByText('QR code refusé').waitFor({ timeout: 8000 }).then(() => true, () => false), 'un code ne sert qu\'une fois');

// Un PC qui se ferait passer pour le nôtre n'a pas le bon certificat.
const faux = await telephone();
await faux.goto(PAGE + invitation.replace(/\.[\w-]{43}/g, `.${'A'.repeat(43)}`));
verifier(await faux.getByText('Le PC ne répond pas').waitFor({ timeout: 12000 }).then(() => true, () => false), 'certificat inconnu refusé');

// La question du navigateur, tant que rien n'est autorisé.
const neuf = await telephone(false);
await neuf.goto(PAGE + invitation);
await pause(800);
console.log('  réseau local :', await neuf.evaluate(() => navigator.permissions.query({ name: 'local-network' }).then((p) => p.state, String)), '·', (await neuf.locator('main').innerText()).replace(/\n+/g, ' / '));

// Ce que montre un vrai téléphone avant l'autorisation (ici, l'aperçu répond « pas encore demandé »).
const demande = await telephone();
await demande.addInitScript(() => { const q = navigator.permissions.query.bind(navigator.permissions); navigator.permissions.query = (d) => (d.name === 'local-network' ? Promise.resolve({ state: 'prompt' }) : q(d)); });
await demande.goto(PAGE + invitation);
await demande.getByRole('button', { name: 'Relier' }).waitFor();
await demande.screenshot({ path: join(o.sortie, 'direct-relier.png') });

const nu = await telephone();
await nu.goto(PAGE);
await nu.screenshot({ path: join(o.sortie, 'direct-nu.png') });
await tard.screenshot({ path: join(o.sortie, 'direct-refus.png') });
await faux.screenshot({ path: join(o.sortie, 'direct-absent.png') });
for (const [n, p] of Object.entries({ a, z, tard, faux, neuf, nu })) if (p.erreurs.length) verifier(false, `erreurs (${n}) : ${[...new Set(p.erreurs)].join(' | ')}`);
await navigateur.close(); site.close(); await eteindrePc();
process.exit();
