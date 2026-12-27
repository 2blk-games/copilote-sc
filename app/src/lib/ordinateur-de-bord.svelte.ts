// Ce que l'ordinateur de bord du vaisseau dit déjà, selon son réglage dans le jeu (ADR 0047). Lu, jamais écrit.
import paquet from '../../../donnees/patchs/5.0.0/ordinateur-de-bord.json';
import { doublonsVaisseau, laisseAuVaisseau, niveauVaisseau, seDit, type Annonce, type VoixVaisseau } from '@copilote/voix';
import { api } from './api';
import { voix } from './voix-reglages.svelte';

let lus = $state<VoixVaisseau | null>(null);
const doublons = $derived(doublonsVaisseau(paquet, lus));

export const REGLAGES_JEU = paquet.reglages;
export const doublonsDuVaisseau = () => doublons;
export const bavardageVaisseau = () => niveauVaisseau(paquet, lus);

/** Le jeu n'écrit ses options que de temps en temps : relu au début d'une partie et à l'ouverture des réglages. */
export async function relireVaisseau() {
  // Jeu introuvable ou fichier illisible : on s'en tient aux réglages d'origine du jeu.
  lus = await api.voixVaisseau().catch(() => null);
}

type Fiche = Pick<Annonce, 'id' | 'niveau'>;
export const annonceSeDit = (a: Fiche, choix = voix.choix) => seDit(a, { ...voix, choix }, doublons);
/** Le vaisseau s'en charge, et le joueur n'a pas demandé à entendre aussi le Copilote. */
export const vaisseauLeDit = (id: string | undefined) => !!id && voix.choix[id] !== true && laisseAuVaisseau(id, voix, doublons);
