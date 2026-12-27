//! Commandes de l'écran Traduction. Toute écriture dans le dossier du jeu part d'un clic du joueur,
//! jeu fermé, et ne dépend jamais de la télémétrie (ADR 0007).

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

use ::traduction::{Erreur, Etat, Gestionnaire, Traduction};
use serde::Serialize;
use tauri::State;

use crate::config;
use crate::moteur::Partage;

type Appli<'a> = State<'a, Arc<Partage>>;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VueTraduction {
    catalogue: &'static [Traduction],
    etat: Etat,
    dossier_jeu: PathBuf,
    version_jeu: Option<String>,
    jeu_ouvert: bool,
}

struct Contexte {
    jeu: PathBuf,
    version: Option<String>,
    gestionnaire: Gestionnaire,
}

fn contexte(p: &Partage) -> Result<Contexte, String> {
    // Verrou relâché à la fin de cette ligne : `dossier_donnees()` le reprend ailleurs.
    let jeu = p.config.lock().unwrap().dossier_jeu.clone();
    let jeu = jeu.ok_or("Choisis d'abord le dossier du jeu dans les Paramètres.")?;
    Ok(Contexte {
        version: config::inspecter(&jeu).version,
        gestionnaire: Gestionnaire::new(&jeu, &p.dossier_app).map_err(|e| e.to_string())?,
        jeu,
    })
}

fn vue(c: &Contexte) -> Result<VueTraduction, String> {
    Ok(VueTraduction {
        catalogue: ::traduction::catalogue(),
        etat: c
            .gestionnaire
            .etat(c.version.as_deref())
            .map_err(|e| e.to_string())?,
        dossier_jeu: c.jeu.clone(),
        version_jeu: c.version.clone(),
        jeu_ouvert: jeu_ouvert()?,
    })
}

/// Fait `action` hors du fil de l'interface, seulement si le jeu est fermé, puis renvoie l'état.
async fn modifier(
    p: Appli<'_>,
    action: impl FnOnce(&Contexte) -> Result<(), Erreur> + Send + 'static,
) -> Result<VueTraduction, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || {
        if jeu_ouvert()? {
            return Err("Ferme d'abord Star Citizen : il lit ces fichiers au démarrage.".into());
        }
        let c = contexte(&p)?;
        action(&c).map_err(|e| e.to_string())?;
        vue(&c)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn lire_traductions(p: Appli<'_>) -> Result<VueTraduction, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || vue(&contexte(&p)?))
        .await
        .map_err(|e| e.to_string())?
}

/// Télécharge puis installe ; sert aussi à changer de traduction et à la mettre à jour.
#[tauri::command]
pub async fn installer_traduction(p: Appli<'_>, id: String) -> Result<VueTraduction, String> {
    modifier(p, move |c| {
        let t = ::traduction::catalogue()
            .iter()
            .find(|t| t.id == id)
            .ok_or(Erreur::Inconnue(id))?;
        let octets = ::traduction::telecharger(t)?;
        c.gestionnaire
            .installer(&t.id, &octets, c.version.as_deref(), &maintenant())
            .map(|_| ())
    })
    .await
}

#[tauri::command]
pub async fn activer_traduction(p: Appli<'_>, actif: bool) -> Result<VueTraduction, String> {
    modifier(p, move |c| c.gestionnaire.activer(actif)).await
}

#[tauri::command]
pub async fn desinstaller_traduction(p: Appli<'_>) -> Result<VueTraduction, String> {
    modifier(p, |c| c.gestionnaire.desinstaller(&maintenant())).await
}

fn maintenant() -> String {
    chrono::Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false)
}

/// Le client du jeu tourne-t-il ? Simple liste des processus, sans toucher à celui du jeu.
#[cfg(windows)]
pub(crate) fn jeu_ouvert() -> Result<bool, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let sortie = std::process::Command::new("tasklist")
        .args(["/FI", "IMAGENAME eq StarCitizen.exe", "/FO", "CSV", "/NH"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("impossible de savoir si le jeu est ouvert : {e}"))?;
    Ok(String::from_utf8_lossy(&sortie.stdout).contains("StarCitizen.exe"))
}

#[cfg(not(windows))]
pub(crate) fn jeu_ouvert() -> Result<bool, String> {
    Ok(false)
}

/// Les noms que la traduction installée donne à ces textes du jeu. Lecture seule ; vide sans dossier
/// du jeu ou sans traduction.
#[tauri::command]
pub async fn noms_du_jeu(
    p: Appli<'_>,
    cles: Vec<String>,
) -> Result<HashMap<String, String>, String> {
    let Some(jeu) = p.config.lock().unwrap().dossier_jeu.clone() else {
        return Ok(HashMap::new());
    };
    tauri::async_runtime::spawn_blocking(move || ::traduction::textes_installes(&jeu, &cles))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}
