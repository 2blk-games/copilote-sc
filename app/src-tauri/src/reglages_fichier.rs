//! Le fichier de réglages du Copilote (ADR 0043) : l'enregistrer et l'ouvrir, là où le joueur le dit.
//! Ce qu'il contient, et ce qui en est repris, se décide dans `app/src/lib/partage-reglages.ts`.

use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

use crate::souci::enregistrer_sous;

/// Un fichier de réglages pèse quelques kilo-octets ; au-delà, ce n'en est pas un.
const OCTETS_MAX: u64 = 1024 * 1024;

#[tauri::command]
pub async fn reglages_enregistrer(app: AppHandle, contenu: String) -> Result<bool, String> {
    if contenu.len() as u64 > OCTETS_MAX {
        return Err("réglages trop volumineux".into());
    }
    let nom = format!(
        "copilote-reglages-{}.json",
        chrono::Local::now().format("%Y-%m-%d")
    );
    let fichier = enregistrer_sous(app, nom, ("Réglages du Copilote", "json"), contenu).await?;
    Ok(fichier.is_some())
}

/// Le texte du fichier choisi par le joueur. `None` : il a annulé.
#[tauri::command]
pub async fn reglages_ouvrir(app: AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut d = app
            .dialog()
            .file()
            .add_filter("Réglages du Copilote", &["json"]);
        if let Some(f) = app.get_webview_window(crate::raccourcis::PRINCIPALE) {
            d = d.set_parent(&f);
        }
        let Some(fichier) = d.blocking_pick_file() else {
            return Ok(None);
        };
        let fichier = fichier.into_path().map_err(|e| e.to_string())?;
        let taille = std::fs::metadata(&fichier)
            .map_err(|e| format!("Lecture impossible : {e}"))?
            .len();
        if taille > OCTETS_MAX {
            return Err("Ce fichier est trop gros pour être des réglages du Copilote.".into());
        }
        std::fs::read(&fichier)
            .map(|o| Some(String::from_utf8_lossy(&o).into_owned()))
            .map_err(|e| format!("Lecture impossible : {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}
