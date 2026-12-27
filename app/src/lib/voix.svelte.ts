// La voix du Copilote (ADR 0032) : le moteur à part, ce qui se dit et comment. Rien ne part sur Internet.
// Seule la fenêtre principale parle et écoute (sinon chaque fenêtre détachée répéterait).
import { annonceSeDit, doublonsDuVaisseau, relireVaisseau } from './ordinateur-de-bord.svelte';
import { COMMANDES, phrasesToutesFaites, TOUTES_ANNONCES, Veilleur, type Phrase } from '@copilote/voix';
import { api, type VueVoix } from './api';
import { annoncesTenue } from './alertes-hud.svelte';
import { annonceDepart, suivreDepart } from './depart.svelte';
import { etat, horloge } from './etat.svelte';
import { ecouter } from './pont';
import { PHRASES_FIXES, type Entendu } from './voix-execution';
import { annoncesActives, commandesActives, voix } from './voix-reglages.svelte';

export interface Appareil { id: string; nom: string }

/** L'état du moteur, pour l'écran de réglage. */
export const moteur = $state({
  vue: null as VueVoix | null,
  voixPrete: false,
  ecoutePrete: false,
  /** En train d'ouvrir un modèle. */
  charge: { voix: false, ecoute: false },
  telechargement: null as { id: string; etape: 'telechargement' | 'installation'; part: number } | null,
  micros: [] as Appareil[],
  sorties: [] as Appareil[],
  microWindows: null as string | null,
  sortieWindows: null as string | null,
  /** Le micro est ouvert. */
  micro: false,
  niveau: 0,
  parle: false,
  erreur: '',
  /** Pourquoi le micro n'a rien donné la dernière fois ; vide dès qu'une phrase passe. */
  panneMicro: null as { cause: string; detail: string } | null,
});

/** L'écran de réglage est affiché : le moteur se prépare même sans partie. */
export const ecran = $state({ ouvert: false });

const modelePresent = (id: string) => !!moteur.vue?.moteur && !!moteur.vue.modeles.find((m) => m.id === id)?.present;
const partie = $derived(etat.contexte !== null || etat.connexions?.telemetrie === 'connectee');
const veutParler = $derived((annoncesActives() || commandesActives()) && voix.moteur === 'naturelle' && modelePresent('voix') && (partie || ecran.ouvert));
const veutEcouter = $derived(modelePresent('ecoute') && ((commandesActives() && partie) || ecran.ouvert));

export async function relireVoix() {
  try {
    moteur.vue = await api.voixEtat();
  } catch (e) {
    console.error('voix', e);
  }
}

/** Passe un ordre au moteur. Un échec se note, il ne casse rien d'autre. */
export async function ordre(o: Record<string, unknown>): Promise<boolean> {
  try {
    await api.voixOrdre(o);
    return true;
  } catch (e) {
    moteur.erreur = String(e);
    return false;
  }
}

export async function chargerModele(quoi: 'voix' | 'ecoute') {
  if (moteur.charge[quoi]) return;
  moteur.charge[quoi] = true;
  if (!(await ordre({ op: 'charger', quoi }))) moteur.charge[quoi] = false;
}

export async function telecharger(id: 'voix' | 'ecoute') {
  moteur.erreur = '';
  moteur.telechargement = { id, etape: 'telechargement', part: 0 };
  try {
    await api.voixTelecharger(id);
  } catch (e) {
    if (String(e) !== 'Annulé.') moteur.erreur = String(e);
  } finally {
    moteur.telechargement = null;
    await relireVoix();
  }
}

export async function supprimerModele(id: 'voix' | 'ecoute') {
  try {
    await api.voixSupprimer(id);
  } catch (e) {
    moteur.erreur = String(e);
  }
  eteindre();
  await relireVoix();
}

function eteindre() {
  Object.assign(moteur, { voixPrete: false, ecoutePrete: false, charge: { voix: false, ecoute: false }, micro: false, niveau: 0, parle: false });
}

// --- Parler ---------------------------------------------------------------------------------------

let numero = 0;
/** La dernière phrase dite, pour « répète ». */
let derniere = '';
/** Phrases venues pendant que le joueur parlait : dites ensuite, si elles sont encore fraîches. */
let attente: { phrase: string; t: number }[] = [];
const FRAICHEUR_MS = 5000;

export const voixWindows = () => ('speechSynthesis' in window ? speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('fr')) : []);

function direWindows(phrase: string, urgent: boolean) {
  if (!('speechSynthesis' in window)) return;
  if (urgent) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(phrase);
  u.lang = 'fr-FR';
  u.volume = voix.volume;
  u.rate = voix.vitesse;
  const voulues = voixWindows();
  const choisie = voulues.find((v) => v.name === voix.voixWindows) ?? voulues[0];
  if (choisie) u.voice = choisie;
  speechSynthesis.speak(u);
}

export interface Facon {
  /** Coupe ce qui se dit. */
  urgent?: boolean;
  /** La phrase change à chaque fois (chiffres, noms) : ne pas la garder sur le disque. */
  unique?: boolean;
  /** Essai dans les réglages : ce moteur-là, même coupé. */
  timbre?: number;
}

/** Dit une phrase, tout de suite, quels que soient les réglages d'annonces. */
export function dire(phrase: string, f: Facon = {}) {
  if (!phrase) return;
  derniere = phrase;
  if (moteur.micro && !f.urgent) { attente.push({ phrase, t: Date.now() }); return; }
  if (voix.moteur === 'naturelle' && moteur.voixPrete) {
    void ordre({ op: 'dire', id: ++numero, texte: phrase, timbre: f.timbre ?? voix.timbre, vitesse: voix.vitesse, volume: voix.volume, sortie: voix.sortie, urgent: !!f.urgent, garder: !f.unique })
      .then((parti) => { if (!parti) direWindows(phrase, !!f.urgent); });
  } else direWindows(phrase, !!f.urgent);
}

export const repeter = () => derniere;

export function taire() {
  attente = [];
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (moteur.voixPrete) void ordre({ op: 'taire' });
}

export function bip(sorte: 'ouvert' | 'ferme' | 'compris' | 'refus') {
  if (moteur.ecoutePrete || moteur.voixPrete) void ordre({ op: 'bip', sorte, volume: voix.volume, sortie: voix.sortie });
}

const selon = (p: Phrase) => (voix.phrases === 'completes' ? p.complet : p.court);

/** Une annonce calculée ailleurs dans l'app (minuteur, essai de graphismes) : suit les réglages du joueur. */
export function annoncer(id: string, phrase: string) {
  const a = TOUTES_ANNONCES.find((x) => x.id === id);
  if (annoncesActives() && (!a || annonceSeDit(a))) dire(phrase);
}

// --- Écouter le jeu et le moteur ------------------------------------------------------------------

export const veilleur = new Veilleur();
let recu: (x: Entendu) => void = () => {};
let trop: () => void = () => {};
/** Ce que devient une phrase entendue (voix-commandes.svelte.ts). */
export function surEntendu(f: (x: Entendu) => void, tropLong: () => void) { recu = f; trop = tropLong; }

interface Message { ev: string; quoi?: 'voix' | 'ecoute' | 'micro' | 'sortie'; message?: string; ouvert?: boolean; v?: number; id?: number; micros?: Appareil[]; sorties?: Appareil[]; micro_windows?: string | null; sortie_windows?: string | null; texte?: string; confiance?: number | null; raison?: Entendu['raison']; cause?: string; accrocs?: number }

let pannes: number[] = [];

/** Gardée à l'écran, et au journal avec les mots de Windows : sans eux, la cause se devine. */
function enPanne(cause: string, detail: string) {
  moteur.panneMicro = { cause, detail };
  void api.voixNoter({ panne_micro: cause, detail }).catch(() => {});
}

function surMessage(m: Message) {
  if (m.ev === 'niveau') moteur.niveau = m.v ?? 0;
  else if (m.ev === 'pret') {
    if (m.quoi === 'voix') { moteur.voixPrete = true; moteur.charge.voix = false; preparer(); }
    if (m.quoi === 'ecoute') { moteur.ecoutePrete = true; moteur.charge.ecoute = false; }
  } else if (m.ev === 'micro') {
    moteur.micro = !!m.ouvert;
    if (m.ouvert) { if (voix.commandes.bip) bip('ouvert'); return; }
    moteur.niveau = 0;
    const fraiches = attente.filter((a) => Date.now() - a.t < FRAICHEUR_MS);
    attente = [];
    for (const a of fraiches) dire(a.phrase);
  } else if (m.ev === 'parle') moteur.parle = true;
  else if (m.ev === 'dit') moteur.parle = false;
  else if (m.ev === 'entendu') {
    if (m.raison === 'muet' || m.raison === 'faible') enPanne(m.raison, '');
    else if (m.texte) moteur.panneMicro = null;
    recu({ texte: m.texte ?? '', confiance: m.confiance, raison: m.raison });
  }
  else if (m.ev === 'trop_long') trop();
  else if (m.ev === 'appareils') Object.assign(moteur, { micros: m.micros ?? [], sorties: m.sorties ?? [], microWindows: m.micro_windows ?? null, sortieWindows: m.sortie_windows ?? null });
  else if (m.ev === 'erreur' && m.quoi === 'micro') {
    moteur.micro = false;
    enPanne(m.cause ?? 'autre', m.message ?? '');
    recu({ texte: '', raison: 'panne', cause: m.cause });
  } else if (m.ev === 'erreur') {
    moteur.erreur = m.message ?? 'Le moteur de voix a rencontré une erreur.';
    if (m.quoi === 'voix' || m.quoi === 'ecoute') moteur.charge[m.quoi] = false;
  } else if (m.ev === 'arret') {
    eteindre();
    // Tombé tout seul : on le relance, sauf s'il tombe sans arrêt.
    pannes = [...pannes.filter((t) => Date.now() - t < 600_000), Date.now()];
    if (pannes.length < 3) relance++;
    else moteur.erreur = 'Le moteur de voix s\'arrête sans cesse. La voix de Windows prend le relais ; redémarre le Copilote pour réessayer.';
  }
}

let relance = $state(0);

/** Fabrique d'avance les phrases fixes, quand rien d'autre ne presse. */
function preparer() {
  if (!moteur.voixPrete) return;
  const textes = new Set<string>();
  if (commandesActives()) {
    PHRASES_FIXES.forEach((p) => textes.add(p));
    if (voix.commandes.reponse === 'verifiee') COMMANDES.forEach((c) => c.fait && textes.add(c.fait));
  }
  if (annoncesActives()) for (const a of TOUTES_ANNONCES) if (annonceSeDit(a)) phrasesToutesFaites(a).forEach((p) => textes.add(selon(p)));
  void ordre({ op: 'preparer', textes: [...textes], timbre: voix.timbre, vitesse: voix.vitesse });
}

/** À appeler une fois, dans la fenêtre principale. */
export async function demarrerVoix() {
  await ecouter<Message>('voix', surMessage);
  await ecouter<{ id: string; etape: 'telechargement' | 'installation'; part: number }>('voix-telechargement', (t) => { if (moteur.telechargement) moteur.telechargement = t; });
  await relireVoix();
  $effect.root(() => {
    suivreDepart();
    $effect(() => { if (partie || ecran.ouvert) void relireVaisseau(); });
    // Un modèle prend de la mémoire : il n'est ouvert que s'il sert, et refermé ensuite.
    $effect(() => {
      void relance;
      if (veutParler) { if (!moteur.voixPrete) void chargerModele('voix'); }
      else if (moteur.voixPrete) { moteur.voixPrete = false; void ordre({ op: 'decharger', quoi: 'voix' }); }
    });
    $effect(() => {
      void relance;
      if (veutEcouter) { if (!moteur.ecoutePrete) void chargerModele('ecoute'); }
      else if (moteur.ecoutePrete) { moteur.ecoutePrete = false; void ordre({ op: 'decharger', quoi: 'ecoute' }); }
    });
    $effect(() => {
      void [voix.timbre, voix.vitesse, voix.phrases, voix.niveau, annoncesActives(), commandesActives(), voix.commandes.reponse, JSON.stringify(voix.choix)];
      // Le temps que le joueur finisse de bouger son curseur.
      const t = setTimeout(preparer, 1500);
      return () => clearTimeout(t);
    });
    $effect(() => {
      if (!annoncesActives()) return;
      const dites = veilleur.relever($state.snapshot(etat) as typeof etat, horloge.maintenant, voix, [...annoncesTenue(), annonceDepart()], doublonsDuVaisseau());
      // Un danger d'abord, puis une hauteur : ils coupent le reste, qui se dit ensuite.
      dites.sort((a, b) => Number(b.danger) - Number(a.danger) || Number(b.direct) - Number(a.direct));
      dites.forEach((d, i) => {
        // Une hauteur dite après coup serait fausse : elle n'attend pas que le joueur ait fini de parler.
        if (d.direct && moteur.micro) return;
        const phrase = selon(d.phrase);
        dire(phrase, { urgent: (d.danger || d.direct) && i === 0, unique: !phrasesToutesFaites(TOUTES_ANNONCES.find((a) => a.id === d.id)!).some((p) => selon(p) === phrase) });
      });
    });
  });
}
