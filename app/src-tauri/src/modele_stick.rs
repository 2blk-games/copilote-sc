//! Le modèle 3D du SOL-R montré par l'écran Commandes (ADR 0015).
//!
//! Il vient de l'app gratuite HOTAS Uplink, de DeltaWerks. Sa licence (PolyForm Strict 1.0.0) permet
//! l'usage personnel mais interdit de le redistribuer ou de le modifier : l'app ne le contient donc
//! pas. Sur un clic du joueur, elle le télécharge tel quel depuis le dépôt public de son auteur et le
//! range dans le dossier des données de ce PC. L'adresse vise une révision précise et le fichier
//! n'est gardé que si son empreinte est celle attendue.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use sha2::{Digest, Sha256};
use tauri::State;

use crate::moteur::Partage;

type Appli<'a> = State<'a, Arc<Partage>>;

/// Révision du dépôt Deltawerks/HOTASUplink lue le 23/12/2026.
const SOURCE: &str = "https://raw.githubusercontent.com/Deltawerks/HOTASUplink/a7a5c9b25b0c8f4e6473717918192ea5d7c843fd/assets/rig/sol-r.glb";
const EMPREINTE: &str = "d82c567203ba5d7db6969fb07d953d0fed5b14ea6b3ceb3516299c5d32ec36e8";
const TAILLE: u64 = 20_637_020;

fn chemin(dossier_donnees: &Path) -> PathBuf {
    dossier_donnees.join("modeles").join("sol-r.glb")
}

/// Présent = un fichier de la bonne taille. L'empreinte a été vérifiée avant de l'écrire.
fn present(dossier_donnees: &Path) -> bool {
    fs::metadata(chemin(dossier_donnees)).is_ok_and(|m| m.is_file() && m.len() == TAILLE)
}

fn empreinte(octets: &[u8]) -> String {
    Sha256::digest(octets)
        .iter()
        .map(|o| format!("{o:02x}"))
        .collect()
}

/// Refuse tout fichier qui n'est pas exactement celui qu'on attend.
fn verifier(octets: &[u8]) -> Result<(), String> {
    if octets.len() as u64 != TAILLE || empreinte(octets) != EMPREINTE {
        return Err(
            "Le fichier reçu n'est pas le modèle attendu : il n'a pas été gardé. \
             Son auteur l'a peut-être changé ; une prochaine version du Copilote suivra."
                .into(),
        );
    }
    Ok(())
}

fn recevoir() -> Result<Vec<u8>, String> {
    let echec = |e: ureq::Error| format!("Téléchargement impossible : {e}");
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .https_only(true)
        .timeout_global(Some(Duration::from_secs(300)))
        .user_agent("copilote-sc")
        .build()
        .into();
    agent
        .get(SOURCE)
        .call()
        .map_err(echec)?
        .body_mut()
        .with_config()
        .limit(TAILLE + 1)
        .read_to_vec()
        .map_err(echec)
}

/// Écrit à côté puis renomme : jamais de fichier à moitié écrit sous le vrai nom.
fn ranger(dossier_donnees: &Path, octets: &[u8]) -> io::Result<()> {
    let cible = chemin(dossier_donnees);
    let dossier = cible.parent().expect("le chemin a un dossier");
    fs::create_dir_all(dossier)?;
    let provisoire = dossier.join("sol-r.glb.partiel");
    fs::write(&provisoire, octets)?;
    fs::rename(provisoire, cible)
}

#[tauri::command]
pub fn modele_stick_present(p: Appli) -> bool {
    present(&p.dossier_donnees())
}

/// Télécharge le modèle. Appelée seulement par le bouton « Télécharger le modèle » de l'écran Commandes.
#[tauri::command]
pub async fn telecharger_modele_stick(p: Appli<'_>) -> Result<(), String> {
    let dossier = p.dossier_donnees();
    tauri::async_runtime::spawn_blocking(move || {
        if present(&dossier) {
            return Ok(());
        }
        let octets = recevoir()?;
        verifier(&octets)?;
        ranger(&dossier, &octets).map_err(|e| format!("Écriture du modèle impossible : {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Le modèle en binaire, pour le rendu.
#[tauri::command]
pub async fn modele_stick(p: Appli<'_>) -> Result<tauri::ipc::Response, String> {
    let fichier = chemin(&p.dossier_donnees());
    tauri::async_runtime::spawn_blocking(move || fs::read(fichier))
        .await
        .map_err(|e| e.to_string())?
        .map(tauri::ipc::Response::new)
        .map_err(|e| format!("Modèle illisible : {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn un_fichier_inattendu_est_refuse() {
        assert!(verifier(b"pas un modele").is_err());
        assert!(verifier(&vec![0u8; TAILLE as usize]).is_err());
    }

    #[test]
    fn absent_tant_que_rien_n_est_range_puis_present() {
        let dossier = std::env::temp_dir().join(format!("copilote-modele-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dossier);
        assert!(!present(&dossier));
        // Un fichier tronqué ne compte pas comme présent.
        ranger(&dossier, b"trop court").unwrap();
        assert!(!present(&dossier));
        ranger(&dossier, &vec![0u8; TAILLE as usize]).unwrap();
        assert!(present(&dossier));
        assert!(!dossier.join("modeles").join("sol-r.glb.partiel").exists());
        fs::remove_dir_all(&dossier).unwrap();
    }

    #[test]
    fn l_adresse_vise_une_revision_fixe_chez_l_auteur() {
        assert!(SOURCE.starts_with("https://raw.githubusercontent.com/Deltawerks/HOTASUplink/"));
        let revision = SOURCE.split('/').nth(5).unwrap();
        assert_eq!(revision.len(), 40);
        assert!(revision.chars().all(|c| c.is_ascii_hexdigit()));
    }
}
