// Les commandes du moteur Rust (app/src-tauri/src/lib.rs), typées.
import { invoke } from '@tauri-apps/api/core';
import type { ActionJeu, EvenementJournal } from '@copilote/domaine';

export interface Config {
  dossierJeu: string | null;
  dossierDonnees: string | null;
  telemetrie: boolean;
  assistantFait: boolean;
  demo: boolean;
  masquerCaptures: boolean;
}

export interface VueConfig {
  config: Config;
  dossierDonnees: string;
  fichierConfig: string;
}

export interface InfoDossierJeu {
  valide: boolean;
  gameLog: boolean;
  version: string | null;
  sauvegardes: number;
  motDePasseTrouve: boolean;
  telemetrieUserCfg: boolean;
}

export interface EtatCommandes {
  fichier: string | null;
  erreur: string | null;
  profil: {
    peripheriques: { genre: string; instance: number; produit: string }[];
    liaisons: { carte: string; action: string; entree: string }[];
  };
  materiel: { sticksThrustmaster: number | null; gremlin: boolean | null };
}

export const api = {
  lireConfig: () => invoke<VueConfig>('lire_config'),
  enregistrerConfig: (config: Config) => invoke<void>('enregistrer_config', { config }),
  detecterJeu: () => invoke<string[]>('detecter_jeu'),
  inspecterDossierJeu: (chemin: string) => invoke<InfoDossierJeu>('inspecter_dossier_jeu', { chemin }),
  activerTelemetrieUserCfg: (chemin: string) => invoke<void>('activer_telemetrie_user_cfg', { chemin }),
  enregistrerMotDePasse: (motDePasse: string) => invoke<void>('enregistrer_mot_de_passe', { motDePasse }),
  derniersEvenements: (n: number, genre?: string) =>
    invoke<EvenementJournal[]>('derniers_evenements', { n, genre: genre ?? null }),
  statsJournal: () => invoke<{ total: number; parGenre: [string, number][]; fichier: string }>('stats_journal'),
  importerHistorique: () => invoke<{ fichiers: number; evenements: number }>('importer_historique'),
  /** `ecran` (2e écran complet) ou `panneau-<id>`. */
  ouvrirFenetre: (vue: string) => invoke<void>('ouvrir_fenetre', { vue }),
  fenetreFocusable: (focusable: boolean) => invoke<void>('fenetre_focusable', { focusable }),
  etatCommandes: () => invoke<EtatCommandes>('etat_commandes'),
  actionsJeu: () => invoke<ActionJeu[]>('actions_jeu'),
  /** Une action par appui du joueur, jamais automatiquement (licence du SDK). */
  declencherAction: (nom: string, maintienMs?: number) =>
    invoke<StatutAction>('declencher_action', { nom, maintienMs: maintienMs ?? null }),
};

export type StatutAction = 'ok' | 'inconnue' | 'carte_inactive' | 'trop_rapide' | 'echec' | 'maintien_interdit' | 'bloquee';

/** Active ou coupe le mode démo, en gardant le reste des réglages. */
export async function basculerDemo(demo: boolean) {
  const { config } = await api.lireConfig();
  await api.enregistrerConfig({ ...config, demo });
}
