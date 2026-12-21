//! Copilote SC : démarrage de l'app, fenêtres et commandes appelées par l'interface.

mod config;
mod etat;
mod moteur;
mod secret;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{Manager, State, WebviewUrl, WebviewWindowBuilder};
use tokio::sync::mpsc;

use config::{Config, InfoDossierJeu};
use etat::{EtatDirect, Fusion};
use moteur::{Commande, Partage};

type Etat<'a> = State<'a, Arc<Partage>>;

#[tauri::command]
fn etat_courant(p: Etat) -> EtatDirect {
    p.etat.lock().unwrap().clone()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct VueConfig {
    config: Config,
    dossier_donnees: PathBuf,
    fichier_config: PathBuf,
}

#[tauri::command]
fn lire_config(p: Etat) -> VueConfig {
    VueConfig {
        config: p.config.lock().unwrap().clone(),
        dossier_donnees: p.dossier_donnees(),
        fichier_config: p.fichier_config.clone(),
    }
}

#[tauri::command]
fn enregistrer_config(p: Etat, config: Config) -> Result<(), String> {
    config
        .ecrire(&p.fichier_config)
        .map_err(|e| e.to_string())?;
    *p.config.lock().unwrap() = config;
    let _ = p.commandes.send(Commande::Reconfigurer);
    Ok(())
}

#[tauri::command]
fn detecter_jeu() -> Vec<PathBuf> {
    config::detecter_dossiers_jeu()
}

#[tauri::command]
fn inspecter_dossier_jeu(chemin: PathBuf) -> InfoDossierJeu {
    config::inspecter(&chemin)
}

#[tauri::command]
fn activer_telemetrie_user_cfg(chemin: PathBuf) -> Result<(), String> {
    config::activer_telemetrie_user_cfg(&chemin).map_err(|e| e.to_string())
}

#[tauri::command]
fn enregistrer_mot_de_passe(p: Etat, mot_de_passe: String) -> Result<(), String> {
    let mdp = mot_de_passe.trim();
    if !mdp.is_empty() {
        telemetrie::verifier_passphrase(mdp).map_err(|e| e.to_string())?;
    }
    secret::ecrire(mdp)?;
    let _ = p.commandes.send(Commande::Reconfigurer);
    Ok(())
}

#[tauri::command]
fn derniers_evenements(
    p: Etat,
    n: usize,
    genre: Option<String>,
) -> Result<Vec<journal::Evenement>, String> {
    let j = p.journal.lock().unwrap();
    let j = j.as_ref().ok_or("journal indisponible")?;
    j.derniers(n.min(2000), genre.as_deref())
        .map_err(|e| e.to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct StatsJournal {
    total: i64,
    par_genre: Vec<(String, i64)>,
    fichier: PathBuf,
}

#[tauri::command]
fn stats_journal(p: Etat) -> Result<StatsJournal, String> {
    let fichier = p.dossier_donnees().join("journal.sqlite");
    let j = p.journal.lock().unwrap();
    let j = j.as_ref().ok_or("journal indisponible")?;
    Ok(StatsJournal {
        total: j.total().map_err(|e| e.to_string())?,
        par_genre: j.compter_par_genre().map_err(|e| e.to_string())?,
        fichier,
    })
}

#[derive(Serialize)]
struct BilanImport {
    fichiers: usize,
    evenements: usize,
}

/// Importe les anciens journaux (`logbackups`) pas encore lus. Sans doublon : relancer ne fait rien.
#[tauri::command]
async fn importer_historique(p: Etat<'_>) -> Result<BilanImport, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || {
        let dossier = p
            .config
            .lock()
            .unwrap()
            .dossier_jeu
            .clone()
            .ok_or("dossier du jeu non réglé")?;
        let mut fichiers: Vec<_> = std::fs::read_dir(dossier.join("logbackups"))
            .map_err(|e| e.to_string())?
            .flatten()
            .map(|e| e.path())
            .filter(|f| f.extension().is_some_and(|x| x == "log"))
            .collect();
        fichiers.sort();
        let mut bilan = BilanImport {
            fichiers: 0,
            evenements: 0,
        };
        for f in fichiers {
            let cle = format!(
                "import:{}",
                f.file_name().unwrap_or_default().to_string_lossy()
            );
            let deja = p
                .journal
                .lock()
                .unwrap()
                .as_ref()
                .and_then(|j| j.meta(&cle).ok().flatten())
                .is_some();
            if deja {
                continue;
            }
            let lignes = gamelog::lire_fichier_entier(&f).map_err(|e| e.to_string())?;
            let mut fusion = Fusion::default();
            let lot: Vec<_> = lignes
                .iter()
                .map(|l| {
                    fusion.appliquer_log(&l.evenement);
                    moteur::evenement_journal(l, fusion.version())
                })
                .collect();
            let mut j = p.journal.lock().unwrap();
            let j = j.as_mut().ok_or("journal indisponible")?;
            bilan.evenements += j.ajouter(&lot).map_err(|e| e.to_string())?;
            j.ecrire_meta(&cle, &chrono::Utc::now().to_rfc3339())
                .map_err(|e| e.to_string())?;
            bilan.fichiers += 1;
        }
        Ok(bilan)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Ouvre (ou ramène devant) la fenêtre de tableau de bord pour le second écran.
#[tauri::command]
fn ouvrir_tableau(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(f) = app.get_webview_window("tableau") {
        return f.set_focus().map_err(|e| e.to_string());
    }
    WebviewWindowBuilder::new(
        &app,
        "tableau",
        WebviewUrl::App("index.html#/tableau".into()),
    )
    .title("Copilote SC · tableau de bord")
    .inner_size(1280.0, 720.0)
    .build()
    .map(|_| ())
    .map_err(|e| e.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(f) = app.get_webview_window("principale") {
                let _ = f.unminimize();
                let _ = f.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let dossier_conf = app.path().app_config_dir()?;
            let dossier_app = app.path().app_data_dir()?;
            let fichier_config = dossier_conf.join("config.json");
            let config = Config::lire(&fichier_config);
            let (tx, rx) = mpsc::unbounded_channel();
            let partage = Arc::new(Partage {
                config: Mutex::new(config),
                fichier_config,
                dossier_app,
                journal: Mutex::new(None),
                etat: Mutex::new(Fusion::default().etat()),
                commandes: tx,
            });
            app.manage(Arc::clone(&partage));
            tauri::async_runtime::spawn(moteur::boucle(app.handle().clone(), partage, rx));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            etat_courant,
            lire_config,
            enregistrer_config,
            detecter_jeu,
            inspecter_dossier_jeu,
            activer_telemetrie_user_cfg,
            enregistrer_mot_de_passe,
            derniers_evenements,
            stats_journal,
            importer_historique,
            ouvrir_tableau,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au démarrage de Copilote SC");
}
