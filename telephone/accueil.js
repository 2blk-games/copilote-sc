// Ouvre la liaison directe avec le PC (WebTransport), puis lance le panneau que le PC envoie.
// Le site ne reçoit rien : ce qui suit le « # » reste sur le téléphone, et le PC répond sur le
// réseau local, chiffré, avec un certificat reconnu par son empreinte.
const CLE = 'copilote.pc.v1';
const CLE_PAGE = 'copilote.page.v1';
const $ = (id) => document.getElementById(id);
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));

const lire = (cle) => { try { return JSON.parse(localStorage.getItem(cle)); } catch { return null; } };
const garder = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* plein ou interdit : on fera sans */ } };

/** Ce que le téléphone sait du PC : { hotes, port, empreintes, jeton }. */
let pc = lire(CLE);
/** Le code du QR code, tant qu'il n'a pas servi. */
let code = null;
let invitation = null;

export function lireInvitation(texte) {
  const m = /^((?:\d{1,3}(?:\.\d{1,3}){3},?)+)\.(\d{1,5})\.([0-9a-f]{32})((?:\.[\w-]{43})+)$/.exec(texte);
  return m && { hotes: m[1].split(',').filter(Boolean), port: +m[2], code: m[3], empreintes: m[4].slice(1).split('.') };
}

function montrer({ titre, texte = '', aide = '', bouton = null, secours = null }) {
  $('accueil').hidden = false;
  $('accueil').querySelector('h1').textContent = titre;
  $('texte').textContent = texte;
  $('aide').textContent = aide;
  $('bouton').hidden = !bouton;
  $('bouton').textContent = bouton?.[0] ?? '';
  $('bouton').onclick = bouton?.[1] ?? null;
  $('secours').hidden = !secours;
  if (secours) $('secours').href = secours;
}

const octets = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

let liaison = null;

async function ouvrir(hote) {
  const t = new WebTransport(`https://${hote}:${pc.port}/`, { serverCertificateHashes: pc.empreintes.map((e) => ({ algorithm: 'sha-256', value: octets(e) })) });
  t.closed.catch(() => {});
  await t.ready;
  return t;
}

/** Rejoint le PC par la première de ses adresses qui répond. Une seule liaison pour tout le panneau. */
function joindre(delai = 6000) {
  if (liaison) return liaison;
  const essais = pc.hotes.map(async (h, i) => {
    // L'adresse connue d'abord ; les autres suivent de près, sans attendre son échec.
    await attendre(i * 400);
    return { h, t: await ouvrir(h) };
  });
  const l = (liaison = Promise.race([
    Promise.any(essais),
    attendre(delai).then(() => { throw new Error('pc_absent'); }),
  ]).then(({ h, t }) => {
    for (const e of essais) e.then((x) => { if (x.t !== t) x.t.close(); }, () => {});
    pc.hotes = [h, ...pc.hotes.filter((x) => x !== h)];
    const finie = () => { if (liaison === l) liaison = null; };
    t.closed.then(finie, finie);
    return t;
  }));
  l.catch(() => { if (liaison === l) liaison = null; for (const e of essais) e.then((x) => x.t.close(), () => {}); });
  return l;
}

/** Coupe la liaison : la prochaine demande en ouvrira une neuve. */
async function couper() {
  const l = liaison;
  liaison = null;
  (await l?.catch(() => null))?.close();
}

async function envoyer(demande) {
  const t = await joindre();
  const flux = await t.createBidirectionalStream();
  const e = flux.writable.getWriter();
  await e.write(new TextEncoder().encode(JSON.stringify(demande)));
  await e.close();
  return flux.readable;
}

async function demander(demande, delai = 6000) {
  const lecture = (async () => JSON.parse(await new Response(await envoyer(demande)).text()))();
  lecture.catch(() => {});
  return Promise.race([lecture, attendre(delai).then(() => { throw new Error('pc_absent'); })]);
}

/** Le canal que le panneau utilise (voir app/src/telephone/canal.ts). */
const canal = {
  async jumele() { return (await demander({ q: 'session', jeton: pc.jeton ?? '' })).jumele; },
  async commande(nom, args) {
    const r = await demander({ q: 'commande', jeton: pc.jeton, nom, args });
    if (r.erreur) throw { refus: r.erreur };
    return r.ok;
  },
  /** Suit l'état du PC. `recu(nom, texte)` par événement, `coupe()` à la fin. Rend de quoi arrêter. */
  suivre(recu, coupe) {
    let actif = true, lecteur = null;
    (async () => {
      const lignes = (await envoyer({ q: 'flux', jeton: pc.jeton })).pipeThrough(new TextDecoderStream());
      lecteur = lignes.getReader();
      if (!actif) return lecteur.cancel();
      let reste = '';
      for (;;) {
        const { done, value } = await lecteur.read();
        if (done || !actif) break;
        reste += value;
        let fin;
        while ((fin = reste.indexOf('\n')) >= 0) {
          const { e, d } = JSON.parse(reste.slice(0, fin));
          reste = reste.slice(fin + 1);
          if (e === 'acces') memoriser(d);
          else recu(e, d);
        }
      }
    })().catch(() => {}).finally(() => { if (actif) coupe(); });
    return () => { actif = false; lecteur?.cancel().catch(() => {}); couper(); };
  },
  relancer: () => location.reload(),
};

/** Les adresses et les empreintes de l'année qui vient, données par le PC à chaque liaison. */
function memoriser(d) {
  if (!d?.empreintes?.length) return;
  const h = pc.hotes[0];
  // `localhost` et l'adresse qui vient de marcher restent devant.
  pc = { ...pc, port: d.port, empreintes: d.empreintes, hotes: [h, ...d.hotes.filter((x) => x !== h)] };
  garder(CLE, pc);
}

async function nomAppareil() {
  const modele = await navigator.userAgentData?.getHighEntropyValues(['model']).then((v) => v.model, () => '');
  if (modele) return modele;
  if (/iPad/.test(navigator.userAgent)) return 'iPad';
  if (/iPhone/.test(navigator.userAgent)) return 'iPhone';
  return /Android/.test(navigator.userAgent) ? 'Téléphone Android' : 'Navigateur';
}

/** Lance l'interface envoyée par le PC : elle a donc toujours la version du PC. */
async function lancer() {
  const connue = lire(CLE_PAGE);
  let page = await demander({ q: 'page', version: connue?.version ?? '' }, 20000);
  if (page.erreur) throw new Error(page.erreur);
  if (page.js) garder(CLE_PAGE, page);
  else page = connue;
  const style = document.createElement('style');
  style.textContent = page.css;
  document.head.append(style);
  window.__copiloteCanal = canal;
  const url = URL.createObjectURL(new Blob([page.js], { type: 'text/javascript' }));
  await import(url);
  URL.revokeObjectURL(url);
  // L'attente et son style s'en vont : le panneau a les siens, et rien ne doit s'y mêler.
  $('accueil').remove();
  document.querySelector('link[href="accueil.css"]')?.remove();
}

/** `local-network` : l'autorisation que Chrome demande avant de parler à un appareil de la maison. */
async function autorisation() {
  return navigator.permissions.query({ name: 'local-network' }).then((p) => p.state, () => 'granted');
}

const RAISONS = {
  code_perime: 'Ce QR code a déjà servi, ou il a plus de dix minutes. Affiche-en un nouveau sur le PC.',
  code_faux: 'Ce QR code n\'est plus le bon. Scanne celui affiché sur le PC.',
  ecriture: 'Le PC n\'a pas pu enregistrer ce téléphone. Regarde l\'écran Téléphone du Copilote.',
};
const SCANNER = 'Sur le PC, ouvre Paramètres › Téléphone dans le Copilote, puis scanne le QR code avec l\'appareil photo.';
const secours = () => invitation && code && `https://${invitation.hotes[0]}:${invitation.port}/#${code}`;

async function connecter() {
  montrer({ titre: 'Connexion au PC…', texte: (await autorisation()) === 'prompt' ? 'Si le navigateur demande l\'accès aux appareils du réseau local, touche «\u00a0Autoriser\u00a0».' : '' });
  // La question du navigateur peut rester ouverte un moment : on laisse le temps de la lire.
  const patience = (await autorisation()) === 'prompt' ? 60000 : 6000;
  try {
    await joindre(patience);
  } catch {
    if ((await autorisation()) === 'denied') {
      return montrer({ titre: 'Accès au réseau local refusé', texte: 'Touche l\'icône à gauche de l\'adresse, puis Autorisations, et autorise le réseau local.', bouton: ['Réessayer', connecter], secours: secours() });
    }
    montrer({ titre: 'Le PC ne répond pas', texte: 'Vérifie que le Copilote est ouvert, et que le téléphone est sur le même Wi-Fi que le PC.', aide: 'Je réessaie tout seul. Rien ne change ? L\'écran Téléphone du Copilote dit si Windows bloque.', bouton: ['Réessayer', () => location.reload()], secours: secours() });
    await attendre(2500);
    return document.hidden ? document.addEventListener('visibilitychange', () => connecter(), { once: true }) : connecter();
  }
  try {
    if (code) {
      const r = await demander({ q: 'jumeler', code, nom: await nomAppareil(), ancien: pc.jeton ?? null });
      code = null;
      if (r.jeton) {
        pc.jeton = r.jeton;
        garder(CLE, pc);
        // Le navigateur n'efface alors pas la liaison pour faire de la place.
        navigator.storage?.persist?.().catch(() => {});
      } else if (!(await canal.jumele())) {
        return montrer({ titre: 'QR code refusé', texte: RAISONS[r.erreur] ?? 'Le PC a refusé ce téléphone.' });
      }
    }
    await lancer();
  } catch (e) {
    if (e.message === 'page_absente') return montrer({ titre: 'Panneau introuvable', texte: 'Le PC n\'a pas trouvé l\'interface du téléphone. Réinstalle le Copilote.' });
    await couper();
    await attendre(1500);
    return connecter();
  }
}

async function demarrer() {
  invitation = lireInvitation(location.hash.slice(1));
  if (location.hash) history.replaceState(null, '', location.pathname);
  if (invitation) {
    // Le même téléphone rescanne : son ancien jeton part avec la demande, le PC remplace l'entrée.
    pc = { hotes: invitation.hotes, port: invitation.port, empreintes: invitation.empreintes, jeton: pc?.jeton };
    code = invitation.code;
  }
  if (!pc || (!pc.jeton && !code)) return montrer({ titre: 'Relier ce téléphone au Copilote', texte: SCANNER });
  if (!('WebTransport' in window)) {
    if (secours()) return location.replace(secours());
    return montrer({ titre: 'Navigateur trop ancien', texte: 'Mets à jour ce navigateur, ou ouvre cette page dans Chrome.' });
  }
  // Le navigateur ne pose sa question qu'après un appui.
  if ((await autorisation()) === 'prompt') {
    return montrer({ titre: 'Relier ce téléphone au PC', texte: 'Le navigateur va demander l\'accès aux appareils du réseau local. Touche «\u00a0Autoriser\u00a0» : c\'est ainsi qu\'il parle à ton PC.', bouton: ['Relier', connecter], secours: null });
  }
  connecter();
}

/** L'icône sur l'écran d'accueil : le navigateur la propose, le panneau montre le bouton. */
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__copiloteInstaller = e;
  window.dispatchEvent(new Event('copilote:installer'));
});

window.addEventListener('hashchange', () => { if (lireInvitation(location.hash.slice(1))) location.reload(); });
demarrer();
navigator.serviceWorker?.register('sw.js').catch(() => {});
