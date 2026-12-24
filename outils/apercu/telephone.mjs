// Le panneau du téléphone vu dans un Chromium réglé comme un Pixel, servi par le vrai serveur Rust
// (exemple `vitrine` de crates/telephone) : appairage par le code, flux, commandes, captures.
//   npm run build -w app && cargo build -p telephone --example vitrine
//   node outils/apercu/telephone.mjs --sortie /tmp/tel [--filtre vol] [--echelle 2]
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { reponses } from './faux-jeu.mjs';
import { SCENES, carnet } from './scenes.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { values: o } = parseArgs({ options: { sortie: { type: 'string', default: '/tmp/telephone' }, filtre: { type: 'string', default: '' }, echelle: { type: 'string', default: '2' } } });
const { chromium } = createRequire(join(execSync('npm root -g').toString().trim(), 'x.js'))('playwright');

// Le résumé que l'app calcule (app/src/lib/minage-bilan.ts), figé pour les captures.
const ROCHE = { verdict: 'cassable', titre: 'Cassable', conseil: '', gaz: 0.62, masse: 5240, resistance: 18, instabilite: 0, vaisseau: 'MOLE', lectureAuto: true,
  lasers: [{ nom: 'Arbor MH2', gaz: 0.62, choisi: true }, { nom: 'Arbor MH2', gaz: 0.62, choisi: false }, { nom: 'Helix II', gaz: 0.48, choisi: false }] };
// La tenue de la scène, telle que l'app la résume (app/src/lib/telephone.svelte.ts).
const TENUE = { plage: { min: -31, max: 61 }, arret: [0.2, 0.3], radiation: { capacite: 26000, dissipation: 145.8 }, alerte: null };
const FROID = { ton: 'attention', origine: 'mesure', genre: 'froid', court: 'trop froid pour ta tenue', titre: 'Trop froid pour ta tenue', texte: '' };
const tmp = mkdtempSync(join(tmpdir(), 'vitrine-'));
const fichiers = ['scene', 'carnet', 'actions'].map((n) => join(tmp, `${n}.json`));
// Écrit à côté puis renomme : le serveur ne lit jamais un fichier à moitié écrit.
const poserScene = (nom) => { poserCarnet(nom); writeFileSync(`${fichiers[0]}.neuf`, JSON.stringify(SCENES[nom](Date.now(), 'x'))); renameSync(`${fichiers[0]}.neuf`, fichiers[0]); };
const { commandes } = reponses(RACINE, 'croisiere', {});
const actions = commandes.actions_jeu;
const poserCarnet = (nom) => {
  writeFileSync(`${fichiers[1]}.neuf`, JSON.stringify({ minuteurs: carnet(Date.now()).minuteurs, favoris: actions.slice(0, 9).map((a) => a.nom), roche: ROCHE, tenue: { ...TENUE, alerte: nom === 'froid' ? FROID : null } }));
  renameSync(`${fichiers[1]}.neuf`, fichiers[1]);
};
poserScene('croisiere');
writeFileSync(fichiers[2], JSON.stringify(actions));

const serveur = spawn(join(RACINE, 'target/debug/examples/vitrine'), [join(RACINE, 'app/dist'), ...fichiers]);
let journal = '';
serveur.stdout.on('data', (d) => (journal += d));
serveur.stderr.pipe(process.stderr);
process.on('exit', () => serveur.kill());
while (!/adresse (\S+)\n/.test(journal)) await new Promise((ok) => setTimeout(ok, 50));
const adresse = /adresse (\S+)\n/.exec(journal)[1];

const navigateur = await chromium.launch();
const TAILLES = { paysage: { width: 832, height: 384 }, portrait: { width: 412, height: 839 }, petit: { width: 640, height: 320 } };
const contexte = await navigateur.newContext({ ignoreHTTPSErrors: true, viewport: TAILLES.paysage, deviceScaleFactor: Number(o.echelle), isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris',
  userAgent: 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36' });
// Sans écran, Chromium refuse la permission que Chrome donne d'office sur un téléphone.
await contexte.grantPermissions(['screen-wake-lock']).catch((e) => console.log(e.message.split('\n')[0]));
const page = await contexte.newPage();
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(`exception : ${e.message}`));
page.on('console', (m) => { if (/error|warning/.test(m.type())) erreurs.push(`console : ${m.text()}`); });
mkdirSync(o.sortie, { recursive: true });
const verifier = (vrai, quoi) => { console.log(`${vrai ? '✓' : '✗'} ${quoi}`); if (!vrai) process.exitCode = 1; };
const nav = page.getByRole('navigation');
const onglet = (nom) => nav.getByRole('button', { name: nom, exact: true }).tap();
/** Ouvre une page par le menu du premier onglet (deux touchers si une autre page est affichée). */
const ouvrir = async (nom) => {
  const direct = nav.locator('button.direct');
  for (let i = 0; i < 2 && await direct.getAttribute('aria-expanded') !== 'true'; i++) await direct.tap();
  const grille = page.getByRole('button', { name: 'Pages', exact: true });
  if (await grille.count()) await grille.tap();
  await page.getByRole('region', { name: 'Ouvrir une page' }).getByRole('button', { name: nom, exact: true }).tap();
};
const affichee = () => nav.locator('button.actif span').innerText();

/** Texte coupé ou bloc rogné. */
const defauts = () => page.evaluate(() => [...document.querySelectorAll('.panneau *')].flatMap((e) => {
  const s = getComputedStyle(e), dx = e.scrollWidth - e.clientWidth, dy = e.scrollHeight - e.clientHeight, t = e.textContent.trim().slice(0, 40);
  if (!e.clientWidth || e.closest('svg')) return [];
  const r = [];
  if (s.textOverflow === 'ellipsis' && dx > 1) r.push(`coupé : ${t}`);
  if (s.overflowY === 'hidden' && s.textOverflow !== 'ellipsis' && dy > 2) r.push(`rogné (${dy}) : ${e.className} ${t}`);
  if (/^(SECTION|LI|BUTTON|MAIN)$/.test(e.tagName) && s.overflowY === 'visible' && (dy > 2 || dx > 2)) r.push(`déborde (${dx},${dy}) : ${e.tagName} ${t}`);
  if (e.tagName === 'BUTTON' && e.offsetParent && Math.min(e.offsetWidth, e.offsetHeight) < 36) r.push(`cible petite ${e.offsetWidth}×${e.offsetHeight} : ${t || e.ariaLabel}`);
  return r;
}).filter((x, i, l) => l.indexOf(x) === i));

await page.goto(adresse);
await page.getByRole('heading', { name: 'Relié à ton PC' }).waitFor();
verifier(!page.url().includes('#'), 'appairé, le code a quitté l\'adresse');
verifier(await page.evaluate(() => isSecureContext && 'wakeLock' in navigator), 'page chiffrée : l\'écran peut rester allumé');
await page.screenshot({ path: join(o.sortie, 'accueil.png') });
await page.getByRole('button', { name: 'Afficher le panneau' }).tap();
await page.waitForTimeout(300);
verifier(await page.evaluate(() => !!document.fullscreenElement), 'plein écran');
verifier(await page.getByRole('button', { name: /écran peut s'éteindre/ }).count() === 0, 'écran tenu allumé (verrou de veille obtenu)');
// Chromium ne redimensionne pas une page en plein écran.
await page.evaluate(() => document.exitFullscreen());

const VUES = [['vol', 'croisiere', 'Vol'], ['combat', 'combat', 'Combat'], ['missile', 'missile', 'Combat'], ['saut', 'quantum', 'Vol'], ['pose', 'pose', 'Vol'], ['pied', 'pied', 'À pied'], ['froid', 'froid', 'À pied'], ['ferme', 'vide', 'Vol'],
  ['minage', 'minage', 'Minage'], ['cargaison', 'cargaison', 'Cargaison'], ['menu', 'croisiere', null],
  ['actions', 'croisiere', 'Actions'], ['mission', 'croisiere', 'Mission'], ['minuteurs', 'croisiere', 'Minuteurs']];
for (const [t, taille] of Object.entries(TAILLES)) {
  await page.setViewportSize(taille);
  for (const [nom, scene, ong] of VUES) {
    const titre = `${nom}-${t}`;
    if (o.filtre && !new RegExp(o.filtre).test(titre)) continue;
    poserScene(scene);
    if (['Actions', 'Mission', 'Minuteurs'].includes(ong)) await onglet(ong);
    else if (ong) await ouvrir(ong);
    else if (await nav.locator('button.direct').getAttribute('aria-expanded') !== 'true') await nav.locator('button.direct').tap();
    await page.waitForTimeout(650);
    await page.screenshot({ path: join(o.sortie, `${titre}.png`) });
    if (nom === 'menu') {
      if (await nav.locator('button.direct').getAttribute('aria-expanded') !== 'true') await nav.locator('button.direct').tap();
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(o.sortie, `${titre}.png`) });
      await page.getByRole('button', { name: 'Régler' }).tap();
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(o.sortie, `reglages-${t}.png`) });
    }
    if (nom === 'actions') {
      await page.getByRole('button', { name: 'Favoris', exact: true }).tap();
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(o.sortie, `favoris-${t}.png`) });
      await page.getByRole('button', { name: 'Énergie', exact: true }).tap();
    }
    const d = await defauts();
    console.log(`  ${titre}${d.length ? '\n    · ' + d.join('\n    · ') : ''}`);
  }
}

// Les pages suivent la situation, sauf sous le doigt ; un choix à la main tient jusqu'à la suivante.
await page.setViewportSize(TAILLES.paysage);
const attendrePage = async (nom, ms) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await affichee() === nom) return true; await page.waitForTimeout(100); } return false; };
const envoisAvant = () => (journal.match(/commande declencher_action/g) ?? []).length;
const avantPages = envoisAvant();
poserScene('croisiere');
await ouvrir('Vol');
await page.waitForTimeout(10_000);
for (const [scene, nom, ms] of [['minage', 'Minage', 3500], ['missile', 'Combat', 2500], ['pied', 'À pied', 11_000], ['croisiere', 'Vol', 3500]]) {
  poserScene(scene);
  verifier(await attendrePage(nom, ms), `situation « ${scene} » : page ${nom} ouverte seule`);
  if (scene === 'minage') await page.screenshot({ path: join(o.sortie, 'page-ouverte-seule.png') });
}
await onglet('Mission');
await page.waitForTimeout(3000);
verifier(await affichee() === 'Mission', 'page choisie à la main : elle tient');
await nav.locator('button.direct').tap();
await nav.locator('button.direct').tap();
await page.getByRole('button', { name: 'Régler' }).tap();
await page.locator('label', { hasText: 'mode minage' }).locator('select').selectOption('minuteurs');
await ouvrir('Vol');
poserScene('minage');
verifier(await attendrePage('Minuteurs', 4500), 'réglage du joueur : le minage ouvre Minuteurs');
poserScene('croisiere');
await attendrePage('Vol', 4500);
await nav.locator('button.direct').tap();
await page.getByRole('switch').tap();
await ouvrir('Vol');
poserScene('combat');
await page.waitForTimeout(3000);
verifier(await affichee() === 'Vol', 'pages automatiques coupées : rien ne bouge');
verifier(envoisAvant() === avantPages, 'aucun changement de page n\'a envoyé d\'action au jeu');

// Le verrou : fermé, un appui n'envoie rien ; gardé 1 s, un appui envoie une action et une seule.
await page.setViewportSize(TAILLES.paysage);
poserScene('croisiere');
await ouvrir('Vol');
await page.waitForTimeout(500);
const envois = () => (journal.match(/commande declencher_action/g) ?? []).length;
const feux = page.getByRole('button', { name: /^Feux/ });
await feux.tap();
await page.waitForTimeout(300);
verifier(envois() === 0, 'verrou fermé : rien ne part');
await page.screenshot({ path: join(o.sortie, 'verrou-ferme.png') });
const verrou = await page.getByRole('button', { name: /déverrouiller/ }).boundingBox();
await page.mouse.move(verrou.x + 20, verrou.y + 20);
await page.mouse.down();
await page.waitForTimeout(1150);
await page.mouse.up();
await feux.tap();
await page.waitForTimeout(300);
verifier(envois() === 1, 'verrou ouvert : un appui, une action');
await page.screenshot({ path: join(o.sortie, 'verrou-ouvert.png') });
await onglet('Minuteurs');
await page.getByRole('button', { name: '15 min' }).tap();
await page.waitForTimeout(200);
verifier(/commande minuteur .*"dureeS":900/.test(journal), 'minuteur demandé au PC');

// Le PC s'arrête : le panneau le dit et cesse d'être utilisable.
await ouvrir('Vol');
serveur.kill();
await page.getByText('PC injoignable').waitFor({ timeout: 15000 });
verifier(await page.locator('main[inert]').count() === 1, 'PC arrêté : panneau grisé');
await page.screenshot({ path: join(o.sortie, 'perdu.png') });
const vraies = erreurs.filter((e) => !/ERR_CONNECTION|Failed to load resource/.test(e));
verifier(!vraies.length, `aucune erreur de page ${vraies.join(' | ')}`);
await navigateur.close();
process.exit();
