// Mesure les gels de l'app (dossier dist) dans un Edge caché : node mesure.mjs <dossier>
import { createServer } from 'node:http'; import { readFileSync, existsSync } from 'node:fs'; import { spawn, spawnSync } from 'node:child_process'; import { join, extname } from 'node:path'; import { tmpdir } from 'node:os';
const dist = process.argv[2], navigateur = process.argv[3] ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const srv = createServer((q, r) => { let f = join(dist, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/' ) f = join(dist, 'index.html'); if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0, '127.0.0.1');
await new Promise((o) => srv.on('listening', o));
const port = 9333 + Math.floor(Math.random() * 500);
const nav = spawn(navigateur, ['--headless=new', '--no-first-run', '--no-sandbox', '--disable-gpu-shader-disk-cache', '--disable-extensions', '--window-size=1720,960', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmpdir(), 'copilote-diag-' + port)}`, 'about:blank'], { stdio: 'ignore' });
const dors = (ms) => new Promise((r) => setTimeout(r, ms));
const fin = () => { if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(nav.pid), '/T', '/F']); else nav.kill(); process.exit(0); };
setTimeout(() => { console.log('ARRET : trop long'); fin(); }, 85000);
let cible; for (let i = 0; i < 60 && !cible; i++) { await dors(200); try { cible = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
const ws = new WebSocket(cible.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const att = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (att.has(d.id)) att.get(d.id)(d.result); else if (d.method === 'Runtime.exceptionThrown') console.log('EXCEPTION', d.params.exceptionDetails.exception?.description?.slice(0, 400)); else if (d.method === 'Runtime.consoleAPICalled' && /error|warning/.test(d.params.type)) console.log(d.params.type, d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); };
const cdp = (method, params = {}) => new Promise((r) => { att.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (e) => (await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value;
function faux() {
  const cb = {}; let n = 0, ecoute;
  const E = { mode: 'live', contexte: 'a_pied', operateur: null, menuOuvert: false, pied: null, vol: null, alarmes: null, actionsDisponibles: true, commerce: null, connexions: { telemetrie: 'connectee', gamelog: 'lecture' }, versionJeu: '5.0', solde: 1000, vaisseau: null, quantum: null, mission: { titre: 'Livraison', donneur: 'Covalex', objectif: 'Livrer 4 caisses à Area18', faits: 1, total: 2, finLe: null }, lieu: { chemin: ['Stanton', 'Hurston', 'Lorville'], juridiction: null, armistice: true, crimeStat: 0, source: 'telemetrie' } };
  window.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } }, transformCallback: (f) => { cb[++n] = f; return n; }, unregisterCallback() {}, invoke: async (c, a) => { if (c === 'plugin:event|listen') { if (a.event === 'etat-direct') ecoute = a.handler; return 1; } if (c === 'etat_courant') return structuredClone(E); if (c === 'lire_config') return { config: { assistantFait: true, masquerCaptures: false } }; if (c === 'actions_jeu') return [{ nom: 'v_starmap', categorie: 'player', maintien: false }]; if (c === 'stats_journal') return { total: 0, parGenre: [], fichier: '' }; if (c.startsWith('dern')) return []; return null; } };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  setInterval(() => { E.solde++; cb[ecoute]?.({ event: 'etat-direct', id: 1, payload: structuredClone(E) }); }, 50);
  let d = performance.now(); window.__gel = 0; setInterval(() => { const t = performance.now(); window.__gel = Math.max(window.__gel, t - d); d = t; }, 10);
}
await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(${faux})()` });
await cdp('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/` }); await dors(2500);
const clic = (nom) => js(`(()=>{const b=[...document.querySelectorAll('button,a')].find(x=>x.textContent.trim()==='${nom}');b?.click();return !!b})()`);
const etape = async (nom, f, ms) => { await js('window.__gel=0'); const t = Date.now(), ok = await f(); await js('new Promise(r=>setTimeout(r,60))'); await dors(ms); console.log(`${nom} : plus long gel ${Math.round(await js('window.__gel'))} ms, total ${Date.now() - t} ms`, ok === false ? 'INTROUVABLE' : ''); };
await etape('Accueil', async () => {}, 1000);
await etape('Ouvrir Carte', () => clic('Carte'), 3000);
await etape('Carte au repos', async () => {}, 2000);
await etape('Plein et réparation', () => clic('Plein et réparation'), 1000);
await etape('Premier résultat', () => js(`(()=>{const b=document.querySelectorAll('.resultats li button')[1];b?.click();return !!b})()`), 2500);
for (let i = 1; i <= 4; i++) { await etape(`Quitter ${i}`, () => clic('Journal'), 300); await etape(`Rouvrir ${i}`, () => clic('Carte'), 1000); }
const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); (await import('node:fs')).writeFileSync(join(dist, '..', 'capture.jpg'), Buffer.from(data, 'base64'));
fin();
