// Les commandes du moteur Rust (app/src-tauri/src/lib.rs), typées.
import { invoke } from '@tauri-apps/api/core';
import type { EvenementJournal } from '@copilote/domaine';

export interface Config {
  dossierJeu: string | null;
  dossierDonnees: string | null;
  telemetrie: boolean;
  assistantFait: boolean;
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
  ouvrirTableau: () => invoke<void>('ouvrir_tableau'),
};
