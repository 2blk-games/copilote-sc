// Les commandes vocales : bouton tenu, phrase, UNE action ou une réponse (ADR 0032). Fenêtre principale seulement.
import { propre, repondre, vocabulaire, type CommandeVocale, type Lecture } from '@copilote/voix';
import { vaisseauLeDit } from './ordinateur-de-bord.svelte';
import paquet from '../../../donnees/patchs/5.0.0/voix.json';
import { api } from './api';
import { etat } from './etat.svelte';
import { aller } from './navigation.svelte';
import { ecouter } from './pont';
import { basculerHud, raccourcisVoulus } from './raccourcis.svelte';
import { reglages } from './reglages.svelte';
import { carnet } from './session.svelte';
import { bip, chargerModele, dire, ecran, moteur, ordre, repeter, surEntendu, taire, veilleur } from './voix.svelte';
import { comprendre, executer, reponse, type Entendu } from './voix-execution';
import { direAuHud } from './voix-hud';
import { annoncesActives, commandesActives, enregistrerVoix, voix } from './voix-reglages.svelte';

const ACTIONS: Record<string, string> = paquet.commandes;
const mots = $derived(vocabulaire(voix.commandes.choix, voix.commandes.phrases));

export interface Essai { t: number; texte: string; commande: CommandeVocale | null; lecture: Lecture | null; suite: string; /** Essai dans les réglages : rien n'est parti vers le jeu. */ essai: boolean }

export const ecoute = $state({
  /** repos ; ouverture du micro ; écoute ; transcription. */
  phase: 'repos' as 'repos' | 'ouverture' | 'ecoute' | 'calcul',
  /** Les dernières phrases, la plus récente d'abord. */
  derniers: [] as Essai[],
});

let essaiEnCours = false;
let garde: ReturnType<typeof setTimeout> | undefined;

/** Ouvre le micro. `essai` : depuis l'écran de réglage, rien ne partira vers le jeu. */
export async function commencer(essai = false) {
  if (ecoute.phase !== 'repos') return;
  if (!moteur.vue?.moteur || !moteur.vue.modeles.find((m) => m.id === 'ecoute')?.present) {
    if (!essai) dire('La reconnaissance n\'est pas installée.');
    return;
  }
  if (!moteur.ecoutePrete) {
    void chargerModele('ecoute');
    dire('Je me prépare, réessaie dans un instant.');
    return;
  }
  essaiEnCours = essai;
  ecoute.phase = 'ouverture';
  taire();
  direAuHud('ecoute');
  if (!(await ordre({ op: 'ecouter', micro: voix.commandes.micro }))) reposer();
}

/** Le bouton est relâché. */
export async function finir() {
  if (ecoute.phase !== 'ouverture' && ecoute.phase !== 'ecoute') return;
  ecoute.phase = 'calcul';
  // Si le moteur ne répond pas, le bouton doit rester utilisable.
  clearTimeout(garde);
  garde = setTimeout(reposer, 15_000);
  if (!(await ordre({ op: 'fin' }))) reposer();
}

function reposer() {
  clearTimeout(garde);
  ecoute.phase = 'repos';
  direAuHud(null);
}

function noter(x: Essai) {
  ecoute.derniers = [x, ...ecoute.derniers].slice(0, 12);
  if (!x.essai) void api.voixNoter({ entendu: x.texte, commande: x.commande?.id ?? null, proche: x.lecture?.proches[0]?.id ?? null, score: x.lecture?.proches[0]?.score ?? null, suite: x.suite }).catch(() => {});
}

function refuser(phrase: string) {
  const mode = voix.commandes.reponse;
  if (mode === 'bip') bip('refus');
  else if (mode !== 'aucune') dire(phrase);
}

async function traiter(x: Entendu) {
  const essai = essaiEnCours;
  reposer();
  const lu = comprendre(x, mots, voix.commandes);
  if (lu.sorte === 'rien') return;
  const fiche = { t: Date.now(), texte: x.texte, essai };
  if (lu.sorte === 'refus') {
    noter({ ...fiche, commande: null, lecture: lu.lecture, suite: lu.dire });
    direAuHud('refus', x.texte ? `« ${x.texte} »` : lu.dire);
    refuser(lu.dire);
    return;
  }
  const c = lu.commande;
  direAuHud('compris', c.nom);
  if (essai) {
    noter({ ...fiche, commande: c, lecture: lu.lecture, suite: c.genre === 'jeu' ? 'Compris, rien envoyé' : 'Compris' });
    if (c.genre === 'question') dire(repondreA(c), { unique: true });
    else bip('compris');
    return;
  }
  if (c.genre === 'question') {
    noter({ ...fiche, commande: c, lecture: lu.lecture, suite: 'Répondu' });
    // Une question attend une réponse, même quand le joueur a coupé les confirmations.
    dire(repondreA(c), { unique: true });
    return;
  }
  if (c.genre === 'app') {
    noter({ ...fiche, commande: c, lecture: lu.lecture, suite: 'Fait' });
    dansLApp(c.id);
    return;
  }
  // La réponse suffit : l'annonce du même changement se tait.
  if (c.annonce && voix.commandes.reponse !== 'aucune') veilleur.taire(c.annonce, Date.now() + 9000);
  const suite = await executer(c, { etat: () => etat, envoyer: () => api.voixAction(ACTIONS[c.id]), attendre: (ms) => new Promise((r) => setTimeout(r, ms)) }, voix.commandes.reponse === 'verifiee');
  noter({ ...fiche, commande: c, lecture: lu.lecture, suite: SUITES[suite] });
  const r = reponse(c, suite, voix.commandes.reponse, vaisseauLeDit(c.annonce));
  if (r.dire) dire(r.dire);
  if (r.bip) bip(r.bip);
}

const SUITES = { deja: 'Déjà fait, rien envoyé', pas_en_jeu: 'Jeu pas lancé', indisponible: 'Pas possible ici', refusee: 'Refusé par le jeu', faite: 'Fait, vu dans le jeu', sans_effet: 'Envoyé, pas de réaction vue', envoyee: 'Envoyé' };

const repondreA = (c: CommandeVocale) =>
  repondre(c.id, etat, { maintenant: Date.now(), phrases: voix.phrases, depart: reglages.depart, minuteurs: carnet.minuteurs.map((m) => ({ nom: propre(m.nom || m.lieu || 'Minuteur'), fin: m.fin })) });

const NIVEAUX = ['discret', 'normal', 'bavard'] as const;

function dansLApp(id: string) {
  if (id === 'repete') { dire(repeter() || 'Je n\'ai encore rien dit.'); return; }
  if (id === 'silence') { taire(); return; }
  if (id === 'hud') { void basculerHud(); return; }
  if (id === 'parle_moins' || id === 'parle_plus') {
    const i = NIVEAUX.indexOf(voix.niveau) + (id === 'parle_plus' ? 1 : -1);
    if (!annoncesActives()) { dire('Mes annonces sont coupées.'); return; }
    if (i < 0) { dire('Je ne dis déjà que les dangers.'); return; }
    if (i > 2) { dire('Je dis déjà tout.'); return; }
    voix.niveau = NIVEAUX[i];
    enregistrerVoix();
    dire(['D\'accord, seulement les dangers.', 'D\'accord, l\'essentiel.', 'D\'accord, je te dis tout.'][i]);
    return;
  }
  const module = id.replace(/^ecran_/, '');
  aller(module);
  bip('compris');
}

/** La touche du clavier, relue quand elle ou les raccourcis changent. */
export async function reglerTouche() {
  const touche = commandesActives() ? voix.commandes.touche || null : null;
  try {
    await api.voixTouche(touche, raccourcisVoulus().map((r) => r.touche));
  } catch (e) {
    moteur.erreur = String(e);
  }
}

/** À appeler une fois, après `demarrerVoix`. */
export async function demarrerCommandes() {
  surEntendu((x) => void traiter(x), () => { if (ecoute.phase !== 'repos') ecoute.phase = 'calcul'; });
  await ecouter<{ id: string; bas: boolean }>('bouton-tenu', ({ id, bas }) => {
    if (id !== 'parler' || !commandesActives()) return;
    // Dans l'écran de réglage, avec le clavier : c'est un essai.
    if (bas) void commencer(ecran.ouvert && document.hasFocus());
    else void finir();
  });
  $effect.root(() => {
    $effect(() => { if (moteur.micro && ecoute.phase === 'ouverture') ecoute.phase = 'ecoute'; });
    $effect(() => {
      void [commandesActives(), voix.commandes.touche, JSON.stringify(raccourcisVoulus())];
      void reglerTouche();
    });
  });
}
