// L'assistant côté app : il réunit les paquets du patch pour la recherche et les questions
// reconnues (gratuites, sur ce PC), puis parle au moteur Rust pour les questions à l'IA.
// La position du joueur sert aux tris par distance ici même ; elle n'est jamais envoyée, pas plus que
// ses touches et ses rangs : les outils de l'IA travaillent sur un contexte à part, sans rien du joueur.
import { listen } from '@tauri-apps/api/event';
import {
  cleQuestion, consignes, creerOutilsIa, creerSources, libelleEtape, OUTILS,
  type Contexte, type Modele, type Source,
} from '@copilote/assistant';
import { Atlas, trouverLieu, type PaquetCarte } from '@copilote/carte';
import * as enc from '@copilote/encyclopedie';
import type { Liaison } from '@copilote/commandes';
import type { PaquetGisements } from '@copilote/minage';
import { api, type ReponseIa, type VueIa } from './api';
import { paquetCommandes } from './commandes';
import { etat } from './etat.svelte';
import { chargerEncyclopedie, chargerPrix } from './encyclopedie.svelte';
import { chargerPlans, donnees, mesPlans } from './plans.svelte';

export interface Pret { contexte: Contexte; source: Source }

/**
 * L'encyclopédie vue comme une source de l'assistant, pour ses objets et ses vaisseaux
 * (lieux, matériaux et plans ont déjà leur source, avec les distances depuis le joueur).
 */
function sourceEncyclopedie(index: enc.Index): Source {
  const SIENS: enc.GenreFiche[] = ['objet', 'vaisseau'];
  return {
    chercher(texte, options = {}) {
      const genres = options.genres ? SIENS.filter((g) => options.genres!.includes(g)) : SIENS;
      if (!genres.length) return [];
      // Ses notes vont de 0 à 100 et plus ; celles de l'assistant de 0 à 1.
      return enc.chercher(index, texte, { genres, max: options.max }).map((t) => ({ fiche: t.fiche, note: Math.min(0.99, t.note / 100) }));
    },
    lire(id) {
      if (!SIENS.some((g) => id.startsWith(`${g}:`))) return null;
      const d = enc.lireFiche(index, id);
      if (!d) return null;
      const { fichier: _fichier, source: _source, confiance: _confiance, ...reste } = d;
      return { ...reste, donnees: `fichiers du jeu ${index.version_jeu} ; prix : relevés UEX` };
    },
  };
}

let pret: Promise<Pret> | null = null;
let liaisons: Liaison[] = [];

/** Charge les paquets au premier besoin (quelques Mo) : l'app démarre sans eux. */
export function preparer(): Promise<Pret> {
  pret ??= Promise.all([
    import('../../../donnees/patchs/5.0.0/carte.json'),
    import('../../../donnees/patchs/5.0.0/gisements.json'),
    chargerEncyclopedie(),
    chargerPlans(),
  ]).then(([carte, gisements, index]) => {
    // Les prix des boutiques viennent de UEX (gardés un jour sur le PC) ; sans eux la recherche marche quand même.
    void chargerPrix().catch(() => {});
    const g = gisements.default as unknown as PaquetGisements;
    const contexte: Contexte = {
      versionJeu: g.version_jeu,
      atlas: new Atlas(carte.default as unknown as PaquetCarte),
      gisements: g,
      catalogue: donnees()!.cat,
      commandes: paquetCommandes,
      liaisons,
      mesRangs: mesPlans.rangs,
      ici: null,
      sources: [sourceEncyclopedie(index)],
    };
    return { contexte, source: creerSources(contexte) };
  }).catch((e) => {
    pret = null;
    throw e;
  });
  return pret;
}

/** Met à jour ce qui bouge d'une question à l'autre : le lieu du joueur, ses rangs, ses touches. */
export async function rafraichir(p: Pret, avecTouches = false) {
  p.contexte.ici = etat.lieu ? trouverLieu(p.contexte.atlas, [...etat.lieu.chemin]) : null;
  p.contexte.mesRangs = mesPlans.rangs;
  if (avecTouches) {
    try {
      liaisons = (await api.etatCommandes()).profil.liaisons;
      p.contexte.liaisons = liaisons;
    } catch { /* fichier du jeu introuvable : les touches par défaut suffisent */ }
  }
}

// ---- l'IA

export const ia = $state({
  vue: null as VueIa | null,
  enCours: false,
  /** Ce que l'IA fait en ce moment, en phrases (« Cherche ouratite dans les données »). */
  etapes: [] as string[],
});

export async function chargerIa() {
  try {
    ia.vue = await api.iaEtat();
  } catch { /* hors de l'app (aperçu dans un navigateur) : pas d'IA */ }
}

export interface Gardee { texte: string; sources: { url: string; titre: string }[]; coutUsd: number; modele: Modele; le: string; fin: ReponseIa['fin'] }
const CLE = 'copilote.assistant.reponses.v1';
const GARDEES_MAX = 60;

function lireGardees(): Record<string, Gardee> {
  try {
    return JSON.parse(localStorage.getItem(CLE) ?? '{}');
  } catch {
    return {};
  }
}
const cleGardee = (question: string, p: Pret, modele: Modele, web: boolean) =>
  [p.contexte.versionJeu, modele, web ? 'web' : 'local', cleQuestion(question)].join('|');

/** Une réponse déjà payée pour la même question, le même patch et le même modèle. */
export function dejaRepondu(question: string, p: Pret): Gardee | null {
  const r = ia.vue?.reglages;
  return r ? lireGardees()[cleGardee(question, p, r.modele, r.web)] ?? null : null;
}

let ecoute: Promise<unknown> | null = null;
/** Les outils de l'IA, créés à la première question payante. */
let outilsIa: ReturnType<typeof creerOutilsIa> | null = null;
function ecouter() {
  ecoute ??= Promise.all([
    // Claude demande une donnée : elle est lue ici, dans les paquets de l'app, et renvoyée au moteur.
    listen<{ id: number; nom: string; entree: Record<string, unknown> }>('ia-outil', ({ payload }) => {
      if (!ia.enCours || !outilsIa) return void api.iaResultatOutil(payload.id, null, 'Aucune question en cours.');
      try {
        void api.iaResultatOutil(payload.id, outilsIa(payload.nom, payload.entree), null);
      } catch (e) {
        void api.iaResultatOutil(payload.id, null, e instanceof Error ? e.message : String(e));
      }
    }),
    listen<{ genre: string; nom?: string; entree?: Record<string, unknown>; recherches?: number }>('ia-etape', ({ payload }) => {
      const texte =
        payload.genre === 'outil' ? libelleEtape(payload.nom ?? '', payload.entree ?? {}) :
        payload.genre === 'web' ? `Cherche sur le web (${payload.recherches} recherche${(payload.recherches ?? 0) > 1 ? 's' : ''})` :
        ia.etapes.length ? 'Rédige la réponse' : 'Réfléchit à la question';
      if (ia.etapes.at(-1) !== texte) ia.etapes.push(texte);
    }),
  ]);
  return ecoute;
}

/** Pose la question à Claude. À n'appeler que sur un clic : c'est payant. */
export async function demander(question: string, p: Pret, precedents: { question: string; reponse: string }[]): Promise<Gardee> {
  const reglages = ia.vue!.reglages;
  await ecouter();
  outilsIa ??= creerOutilsIa(p.contexte);
  ia.enCours = true;
  ia.etapes = [];
  try {
    const r = await api.iaDemander({
      question, precedents,
      consignes: consignes(p.contexte.versionJeu, reglages.web),
      outils: OUTILS,
      web: reglages.web,
    });
    ia.vue = r.etat;
    const gardee: Gardee = { texte: r.texte, sources: r.sources, coutUsd: r.coutUsd, modele: r.modele, le: new Date().toISOString(), fin: r.fin };
    if (r.fin === 'complete' && !precedents.length) {
      const toutes = Object.entries({ ...lireGardees(), [cleGardee(question, p, reglages.modele, reglages.web)]: gardee });
      toutes.sort((a, b) => b[1].le.localeCompare(a[1].le));
      localStorage.setItem(CLE, JSON.stringify(Object.fromEntries(toutes.slice(0, GARDEES_MAX))));
    }
    return gardee;
  } finally {
    ia.enCours = false;
  }
}

export const annuler = () => api.iaAnnuler();
