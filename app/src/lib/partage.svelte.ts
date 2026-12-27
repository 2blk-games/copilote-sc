// Les réglages en fichier, côté effet : lire les écrans, écrire le fichier, reprendre celui qu'on ouvre.
import { api } from './api';
import { reglagesBugs } from './bugs.svelte';
import { modifierConfig } from './config';
import { maFlotte } from './hangar.svelte';
import { reglagesTrading } from './marche.svelte';
import { memoireEcrite } from './memoire';
import { minage } from './minage.svelte';
import { appliquer, exporter, lireFichier, nettoyerTextes, type Destinataire, type Fichier, type Groupe, type Photo } from './partage-reglages';
import { mesPlans } from './plans.svelte';
import { reglages } from './reglages.svelte';
import { CLE_FAVORIS } from './telephone.svelte';
import { voix } from './voix-reglages.svelte';
import { version } from './version.svelte';
import { lancement } from '../lancement/etat.svelte';

/** Ce qu'il y avait avant le dernier import, pour pouvoir revenir. Reste sur ce PC. */
const CLE_AVANT = 'copilote.partage.avant.v1';
/** Où chaque partie de la photo est rangée. `config` et `ia` appartiennent au moteur. */
const CLES = { reglages: 'copilote.reglages.v1', voix: 'copilote.voix.v1', lancement: 'copilote.lancement.v1', favoris: CLE_FAVORIS, trading: 'copilote.settings', minage: 'copilote.minage.v1', sol: 'copilote.minage.sol', plans: 'copilote.plans.v1', bugs: 'copilote.bugs.v1' } as const;
const CLE_FLOTTE = 'copilote.hangar.v1';

function favoris(): string[] {
  try { const f = JSON.parse(localStorage.getItem(CLE_FAVORIS) ?? '[]'); return Array.isArray(f) ? f.filter((x) => typeof x === 'string') : []; } catch { return []; }
}

export async function photographier(): Promise<Photo> {
  const [{ config }, ia] = await Promise.all([api.lireConfig(), api.iaEtat().catch(() => null)]);
  const vue = {
    reglages, voix, lancement: lancement.reglages, favoris: favoris(), trading: reglagesTrading, minage, plans: mesPlans, bugs: reglagesBugs, flotte: maFlotte.liste,
    sol: localStorage.getItem(CLES.sol) === 'main' ? 'main' : 'roc', ia: ia?.reglages ?? null,
    config: { modelesSurDemande: config.modelesSurDemande ?? false, sansBoiteNoire: config.sansBoiteNoire ?? false, sansAutonomie: config.sansAutonomie ?? false, masquerCaptures: config.masquerCaptures },
  };
  return $state.snapshot(vue) as unknown as Photo;
}

const jourLocal = () => new Date().toLocaleDateString('sv-SE');

/** Demande où ranger le fichier. Faux : le joueur a annulé. */
export async function exporterReglages(pour: Destinataire): Promise<boolean> {
  const f = await nettoyerTextes(exporter(await photographier(), pour, version.numero, jourLocal()), api.souciNettoyer);
  return api.reglagesEnregistrer(`${JSON.stringify(f, null, 2)}\n`);
}

export async function ouvrirReglages() {
  const texte = await api.reglagesOuvrir();
  return texte === null ? null : lireFichier(texte);
}

async function ecrire(avant: Photo, apres: Photo) {
  const change = (c: keyof Photo) => JSON.stringify(avant[c]) !== JSON.stringify(apres[c]);
  // Le moteur d'abord : s'il refuse, rien n'est encore changé dans l'interface.
  if (change('config')) await modifierConfig(apres.config);
  if (change('ia') && apres.ia) await api.iaEnregistrerReglages(apres.ia);
  for (const [partie, cle] of Object.entries(CLES) as [keyof typeof CLES, string][]) {
    if (change(partie)) localStorage.setItem(cle, partie === 'sol' ? apres.sol : JSON.stringify(apres[partie]));
  }
  if (change('flotte')) localStorage.setItem(CLE_FLOTTE, JSON.stringify({ flotte: apres.flotte }));
  await memoireEcrite();
}

/** Reprend ces groupes du fichier. Le Copilote doit ensuite être relancé : ses écrans lisent leurs réglages en s'ouvrant. */
export async function reprendreReglages(f: Fichier, groupes: Groupe[]) {
  const avant = await photographier();
  localStorage.setItem(CLE_AVANT, JSON.stringify({ le: Date.now(), fichier: exporter(avant, 'moi', version.numero, jourLocal()), groupes }));
  await ecrire(avant, appliquer(avant, f, groupes));
}

export interface Avant { le: number; fichier: Fichier; groupes: Groupe[] }
export function reglagesDAvant(): Avant | null {
  try {
    const a = JSON.parse(localStorage.getItem(CLE_AVANT) ?? 'null');
    return a && typeof a.le === 'number' && Array.isArray(a.groupes) ? { le: a.le, groupes: a.groupes, fichier: lireFichier(JSON.stringify(a.fichier)).fichier } : null;
  } catch { return null; }
}

/** Remet les groupes importés comme ils étaient. */
export async function revenirAvant(a: Avant) {
  const maintenant = await photographier();
  await ecrire(maintenant, appliquer(maintenant, a.fichier, a.groupes));
  localStorage.removeItem(CLE_AVANT);
  await memoireEcrite();
}
