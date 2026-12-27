// Les nouveautés du Copilote, une fiche par fichier dans nouveautes/ (ADR 0037).
// Une nouveauté est « en test » jusqu'à ce que Nate la confirme ; son statut se déduit des dates, il n'est jamais écrit.
//
//   node outils/versions/nouveautes.mjs verifier            fiches bien formées (CI)
//   node outils/versions/nouveautes.mjs liste [--json]      toutes les fiches et leur statut
//   node outils/versions/nouveautes.mjs essai --numero 310 --publique 0.12.0 [--precedent f.json] --sortie dossier
//                                                           version de test : numéro, fiches, patch note (CI)
//   node outils/versions/nouveautes.mjs publier 0.13.0 [--sans-essai]
//                                                           marque les fiches et écrit la section du CHANGELOG
//   node outils/versions/nouveautes.mjs controler [--sans-essai]
//                                                           refuse une version publique avec du non confirmé (CI)
import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CHAMPS = ['id', 'titre', 'resume', 'etapes', 'pr', 'idee', 'entre_le', 'version_test', 'publie_dans', 'confirme_le', 'corriger'];
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const NUMERO = /^\d+\.\d+\.\d+$/;

export const statut = (f) => (f.corriger ? 'a_corriger' : f.confirme_le ? 'confirme' : 'en_test');

/** Ce qui cloche dans une fiche, en clair. Vide si tout va bien. */
export function defauts(f, fichier) {
  const d = [];
  const texte = (v) => typeof v === 'string' && v.trim() !== '';
  for (const c of CHAMPS) if (!(c in f)) d.push(`champ « ${c} » absent`);
  for (const c of Object.keys(f)) if (!CHAMPS.includes(c)) d.push(`champ « ${c} » inconnu`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.id ?? '')) d.push('id : minuscules, chiffres et tirets seulement');
  if (`${f.id}.json` !== fichier) d.push(`le fichier doit s'appeler ${f.id}.json`);
  if (!texte(f.titre)) d.push('titre vide');
  if (!texte(f.resume)) d.push('resume vide');
  if (!Array.isArray(f.etapes) || !f.etapes.length || !f.etapes.every(texte)) d.push('etapes : au moins une étape pour essayer');
  if (f.pr !== null && !Number.isInteger(f.pr)) d.push('pr : un numéro ou null');
  if (!JOUR.test(f.entre_le ?? '')) d.push('entre_le : AAAA-MM-JJ');
  if (f.confirme_le !== null && !JOUR.test(f.confirme_le ?? '')) d.push('confirme_le : AAAA-MM-JJ ou null');
  if (f.publie_dans !== null && !NUMERO.test(f.publie_dans ?? '')) d.push('publie_dans : un numéro de version ou null');
  for (const c of ['idee', 'version_test', 'corriger']) if (f[c] !== null && !texte(f[c])) d.push(`${c} : un texte ou null`);
  if (f.confirme_le && f.corriger) d.push('confirme_le et corriger ne vont pas ensemble');
  return d;
}

export function lire(dossier = join(RACINE, 'nouveautes')) {
  const fiches = [];
  const erreurs = [];
  for (const nom of readdirSync(dossier).filter((n) => n.endsWith('.json')).sort()) {
    try {
      const f = JSON.parse(readFileSync(join(dossier, nom), 'utf8'));
      erreurs.push(...defauts(f, nom).map((e) => `nouveautes/${nom} : ${e}`));
      fiches.push(f);
    } catch (e) {
      erreurs.push(`nouveautes/${nom} : ${e.message}`);
    }
  }
  return { fiches, erreurs };
}

const morceaux = (v) => v.split('-')[0].split('.').map(Number);
export function comparer(a, b) {
  const [x, y] = [morceaux(a), morceaux(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** Le numéro d'une version de test : toujours au-dessus de la version publique, toujours en dessous de la suivante. */
export function numeroEssai(code, publique, numero) {
  let base = code;
  if (publique && comparer(code, publique) <= 0) {
    const [majeur, mineur] = morceaux(publique);
    base = `${majeur}.${mineur + 1}.0`;
  }
  return `${base}-essai.${numero}`;
}

/** Pose la version de test où chaque fiche est entrée : celle déjà connue de l'essai d'avant, sinon celle-ci. */
export function dater(fiches, precedentes, version) {
  const connues = new Map(precedentes.map((f) => [f.id, f.version_test]));
  return fiches.map((f) => (f.publie_dans ? f : { ...f, version_test: f.version_test ?? connues.get(f.id) ?? version }));
}

const ligne = (f) => `- **${f.titre}** : ${f.resume}`;
const avecEtapes = (f) => [ligne(f), ...(f.corriger ? [`  - À corriger : ${f.corriger}`] : []), ...f.etapes.map((e, i) => `  ${i + 1}. ${e}`)].join('\n');

/** Le patch note complet d'une version de test (page GitHub). */
export function noteEssai(fiches, version) {
  const reste = fiches.filter((f) => statut(f) !== 'confirme');
  const bloc = (titre, l, rendu) => (l.length ? [`## ${titre}`, '', l.map(rendu).join('\n'), ''] : []);
  return [
    ...bloc('Nouveau dans cette version de test', reste.filter((f) => f.version_test === version), avecEtapes),
    ...bloc('Déjà en test, pas encore confirmé', reste.filter((f) => !f.publie_dans && f.version_test !== version), avecEtapes),
    ...bloc('Déjà publié, jamais confirmé', reste.filter((f) => f.publie_dans), avecEtapes),
    ...bloc('Confirmé, prêt pour la version publique', fiches.filter((f) => statut(f) === 'confirme' && !f.publie_dans), ligne),
  ].join('\n').trim();
}

/** Le résumé court pour la bulle de l'app. */
export function noteBulle(fiches, version) {
  const reste = fiches.filter((f) => statut(f) !== 'confirme');
  const neuves = reste.filter((f) => f.version_test === version);
  const tete = neuves.length ? neuves.map((f) => `- ${f.titre}`) : ['Corrections, sans nouveauté à essayer.'];
  return [...tete, '', `À essayer en tout : ${reste.length}. La liste est dans Paramètres › Versions.`].join('\n');
}

/** Ce qui empêche de publier pour tout le monde. */
export function blocages(fiches, version, sansEssai) {
  const b = fiches.filter((f) => !f.publie_dans).map((f) => `${f.id} : pas marquée, lance « nouveautes.mjs publier ${version} »`);
  if (!sansEssai) b.push(...fiches.filter((f) => f.publie_dans === version && statut(f) !== 'confirme').map((f) => `${f.id} : ${statut(f) === 'a_corriger' ? 'à corriger' : 'pas confirmée par Nate'}`));
  return b;
}

/** Ajoute les nouveautés à la section de la version dans le journal, sans toucher à ce qui y est déjà écrit. */
export function completerJournal(journal, version, fiches) {
  const puces = fiches.map((f) => `- ${f.titre} : ${f.resume}`).join('\n');
  const titre = new RegExp(`^## ${version.replaceAll('.', '\\.')}(?!\\S).*$`, 'm');
  const ici = titre.exec(journal);
  if (ici) return `${journal.slice(0, ici.index + ici[0].length)}\n\n${puces}${journal.slice(ici.index + ici[0].length)}`;
  const premiere = journal.search(/^## /m);
  const ou = premiere < 0 ? journal.length : premiere;
  return `${journal.slice(0, ou)}## ${version}\n\n${puces}\n\n${journal.slice(ou)}`;
}

function ecrire(f) {
  writeFileSync(join(RACINE, 'nouveautes', `${f.id}.json`), `${JSON.stringify(f, null, 2)}\n`);
}

function arreter(lignes) {
  console.error(lignes.join('\n'));
  process.exit(1);
}

function principal() {
  const { values: o, positionals: [ordre, argument] } = parseArgs({
    allowPositionals: true,
    options: { json: { type: 'boolean' }, numero: { type: 'string' }, publique: { type: 'string' }, precedent: { type: 'string' }, sortie: { type: 'string' }, 'sans-essai': { type: 'boolean' } },
  });
  const { fiches, erreurs } = lire();
  if (erreurs.length) arreter(erreurs);
  const code = JSON.parse(readFileSync(join(RACINE, 'app/src-tauri/tauri.conf.json'), 'utf8')).version;

  if (ordre === 'verifier') {
    console.log(`${fiches.length} fiches, ${fiches.filter((f) => statut(f) !== 'confirme').length} pas encore confirmées.`);
  } else if (ordre === 'liste') {
    if (o.json) console.log(JSON.stringify(fiches.map((f) => ({ ...f, statut: statut(f) })), null, 2));
    else for (const f of fiches) console.log(`${statut(f).padEnd(11)} ${(f.publie_dans ?? f.version_test ?? '-').padEnd(18)} ${f.id}`);
  } else if (ordre === 'essai') {
    if (!/^\d+$/.test(o.numero ?? '') || !o.sortie) arreter(['essai : --numero et --sortie sont nécessaires']);
    const version = numeroEssai(code, o.publique, o.numero);
    let avant = [];
    // Le tout premier essai n'a pas de liste précédente.
    try { if (o.precedent) avant = JSON.parse(readFileSync(o.precedent, 'utf8')); } catch { console.log('Pas de liste précédente.'); }
    const datees = dater(fiches, avant, version);
    datees.forEach(ecrire);
    mkdirSync(o.sortie, { recursive: true });
    writeFileSync(join(o.sortie, 'nouveautes.json'), JSON.stringify(datees.map((f) => ({ ...f, statut: statut(f) })), null, 2));
    writeFileSync(join(o.sortie, 'bulle.txt'), noteBulle(datees, version));
    writeFileSync(join(o.sortie, 'note.md'), noteEssai(datees, version));
    writeFileSync(join(o.sortie, 'tauri.json'), JSON.stringify({ version }));
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
    console.log(version);
  } else if (ordre === 'publier') {
    if (!NUMERO.test(argument ?? '')) arreter(['publier : donne le numéro, par exemple 0.13.0']);
    const lot = fiches.filter((f) => !f.publie_dans).map((f) => ({ ...f, publie_dans: argument }));
    const b = blocages(lot, argument, o['sans-essai']);
    if (b.length) arreter(['Pas encore prêt pour tout le monde :', ...b]);
    if (!lot.length) { console.log('Aucune nouveauté à publier.'); return; }
    const journal = join(RACINE, 'CHANGELOG.md');
    writeFileSync(journal, completerJournal(readFileSync(journal, 'utf8'), argument, lot));
    lot.forEach(ecrire);
    console.log(`${lot.length} nouveautés dans la ${argument}.`);
  } else if (ordre === 'controler') {
    const b = blocages(fiches, code, o['sans-essai']);
    if (b.length) arreter([`La ${code} ne peut pas être publiée :`, ...b]);
    console.log(`La ${code} peut être publiée.`);
  } else {
    arreter(['Ordres : verifier, liste, essai, publier, controler']);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
