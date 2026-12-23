// L'écran du téléphone reste-t-il allumé ? Le navigateur est poussé dans chaque cas difficile : verrou
// refusé, verrou repris par le téléphone, API absente, retour d'arrière-plan, longue partie en temps accéléré.
// Ce qui tient vraiment l'écran d'un téléphone ne se voit que sur un téléphone : ici on vérifie que le
// verrou est tenu et redemandé, et que la vidéo muette joue en même temps.
//   node outils/apercu/telephone-veille.mjs [--sortie /tmp/tel]
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { SCENES } from './scenes.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { values: o } = parseArgs({ options: { sortie: { type: 'string', default: '/tmp/telephone' } } });
const { chromium } = createRequire(join(execSync('npm root -g').toString().trim(), 'x.js'))('playwright');
mkdirSync(o.sortie, { recursive: true });
const verifier = (vrai, quoi) => { console.log(`${vrai ? '✓' : '✗'} ${quoi}`); if (!vrai) process.exitCode = 1; };

const navigateur = await chromium.launch();
/** Un PC et un téléphone neufs ; `avant` s'exécute dans la page avant tout. */
async function essai(nom, avant, suite) {
  const tmp = mkdtempSync(join(tmpdir(), 'veille-'));
  const fichiers = ['scene', 'carnet', 'actions'].map((n) => join(tmp, `${n}.json`));
  writeFileSync(fichiers[0], JSON.stringify(SCENES.croisiere(Date.now(), 'x')));
  writeFileSync(fichiers[1], '{}');
  writeFileSync(fichiers[2], '[]');
  const serveur = spawn(join(RACINE, 'target/debug/examples/vitrine'), [join(RACINE, 'app/dist'), ...fichiers]);
  let journal = '';
  serveur.stdout.on('data', (d) => (journal += d));
  serveur.stderr.pipe(process.stderr);
  while (!/adresse (\S+)\n/.test(journal)) await new Promise((ok) => setTimeout(ok, 50));
  const contexte = await navigateur.newContext({ ignoreHTTPSErrors: true, viewport: { width: 832, height: 384 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  await contexte.grantPermissions(['screen-wake-lock']);
  const page = await contexte.newPage();
  await page.addInitScript(() => {
    const w = window; w.__v = { demandes: 0, verrou: null };
    const vrai = navigator.wakeLock?.request.bind(navigator.wakeLock);
    if (vrai) navigator.wakeLock.request = async (g) => { w.__v.demandes++; if (w.__refuser) throw new DOMException('non', 'NotAllowedError'); return (w.__v.verrou = await vrai(g)); };
  });
  if (avant) await page.addInitScript(avant);
  try {
    await page.goto(/adresse (\S+)\n/.exec(journal)[1]);
    await page.getByRole('button', { name: 'Afficher le panneau' }).tap();
    await page.waitForTimeout(2500);
    console.log(nom);
    await suite(page, contexte, serveur);
  } finally {
    await contexte.close();
    serveur.kill();
  }
}
const lu = (page) => page.evaluate(async () => {
  const v = document.querySelector('video.t-veille');
  const t = v?.currentTime;
  await new Promise((ok) => setTimeout(ok, 1500));
  return { verrou: !!window.__v.verrou && !window.__v.verrou.released, demandes: window.__v.demandes, video: !!v && !v.paused && v.currentTime > t, muette: v?.muted,
    couvre: v ? v.offsetWidth / innerWidth : 0, dessous: v ? document.elementFromPoint(400, 200) !== v : true };
});
const alerte = (page) => page.getByRole('button', { name: /écran peut s'éteindre/ }).count();

await Promise.all([
  essai('Cas normal', null, async (page) => {
    const e = await lu(page);
    verifier(e.verrou && e.video, 'verrou tenu et vidéo muette en lecture, ensemble');
    verifier(e.muette && e.couvre > 0.99 && e.dessous, 'vidéo muette, plein écran, sous le panneau');
    await page.evaluate(() => window.__v.verrou.release());
    await page.waitForTimeout(700);
    const f = await lu(page);
    verifier(f.verrou && f.demandes === e.demandes + 1, 'verrou repris par le téléphone : redemandé aussitôt');
    await page.evaluate(() => document.querySelector('video.t-veille').pause());
    await page.waitForTimeout(3500);
    verifier((await lu(page)).video, 'vidéo mise en pause par le téléphone : relancée');
  }),
  essai('Verrou refusé (économie de batterie)', () => { window.__refuser = true; }, async (page) => {
    const e = await lu(page);
    verifier(!e.verrou && e.video, 'la vidéo prend le relais');
    verifier(await alerte(page) === 0, 'aucune fausse alerte');
    await page.evaluate(() => { window.__refuser = false; });
    await page.waitForTimeout(3500);
    verifier((await lu(page)).verrou, 'verrou repris dès que le téléphone l\'accepte');
  }),
  essai('Navigateur sans verrou d\'écran', () => { delete Navigator.prototype.wakeLock; }, async (page) => {
    verifier((await lu(page)).video, 'la vidéo tient seule');
    verifier(await alerte(page) === 0, 'aucune fausse alerte');
  }),
  essai('Ni verrou ni vidéo', () => { window.__refuser = true; HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('non', 'NotAllowedError')); }, async (page) => {
    await page.waitForTimeout(2000);
    verifier(await alerte(page) === 1, 'le panneau le dit clairement : « L\'écran peut s\'éteindre »');
    await page.screenshot({ path: join(o.sortie, 'ecran-peut-s-eteindre.png') });
  }),
  essai('Le PC s\'arrête en pleine partie', null, async (page, _, serveur) => {
    serveur.kill();
    await page.getByText('PC injoignable').waitFor({ timeout: 15_000 });
    const e = await lu(page);
    verifier(e.verrou && e.video, 'coupure courte : l\'écran reste allumé pendant qu\'on réessaie');
  }),
]);

// Trois heures de jeu sans toucher le téléphone, en temps accéléré ; le téléphone reprend le verrou toutes les 10 min.
{
  let coupures = 0, tours = 0;
  await essai('Longue partie', null, async (page) => {
    await page.clock.install();
    await page.reload();
    await page.getByRole('button', { name: 'Afficher le panneau' }).tap();
    for (let i = 0; i < 18; i++) {
      await page.evaluate(() => window.__v.verrou?.release());
      // Des sauts de 30 s : chaque minuteur de la page passe au moins une fois par saut.
      for (let j = 0; j < 20; j++) await page.clock.fastForward(30_000);
      await page.waitForTimeout(100);
      tours++;
      if (!(await page.evaluate(() => !!window.__v.verrou && !window.__v.verrou.released))) coupures++;
    }
  });
  verifier(tours === 18 && coupures === 0, `trois heures simulées, 18 reprises : ${coupures} coupure`);
}
await navigateur.close();
process.exit();
