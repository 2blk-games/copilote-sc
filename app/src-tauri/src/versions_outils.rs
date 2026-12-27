//! Quelle version de Joystick Gremlin et de HidHide est installée, et quelle est la dernière publiée
//! (ADR 0038). L'app donne un avis et un lien ; elle ne télécharge et n'installe rien.
//!
//! La dernière version se lit sur la page « Latest » de GitHub, jamais dans la liste des étiquettes du
//! dépôt : HidHide y pose des numéros (1.6, 1.7) qu'il n'a jamais proposés au téléchargement.

use std::path::Path;
use std::time::Duration;

use serde::{Deserialize, Serialize};

const DEPOTS: [(&str, &str); 2] = [
    ("gremlin", "WhiteMagic/JoystickGremlin"),
    ("hidhide", "nefarius/HidHide"),
];

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Publication {
    pub outil: &'static str,
    /// Étiquette telle quelle : « Release_16.2 », « v1.5.230.0 ».
    pub etiquette: String,
    /// Date de publication, ISO.
    pub publiee_le: String,
}

/// Ce que rend `GET /repos/…/releases/latest`.
#[derive(Deserialize)]
struct Reponse {
    tag_name: String,
    published_at: String,
}

fn lire_publication(outil: &'static str, json: &str) -> Option<Publication> {
    let r: Reponse = serde_json::from_str(json).ok()?;
    Some(Publication {
        outil,
        etiquette: r.tag_name,
        publiee_le: r.published_at,
    })
}

/// Joystick Gremlin n'inscrit pas sa version dans son programme : elle est dans un fichier livré avec lui
/// depuis la 14.3 (`_internal\version.json`). Avant, on ne sait pas.
pub fn version_gremlin(exe: &Path) -> Option<String> {
    #[derive(Deserialize)]
    struct Fichier {
        version: String,
    }
    let dossier = exe.parent()?;
    [dossier.join("_internal"), dossier.to_path_buf()]
        .iter()
        .find_map(|d| std::fs::read_to_string(d.join("version.json")).ok())
        .and_then(|t| serde_json::from_str::<Fichier>(&t).ok())
        .map(|f| f.version)
}

/// Le numéro écrit par `HidHideCLI --version`, seul sur sa ligne.
pub fn lire_numero(sortie: &str) -> Option<String> {
    sortie
        .lines()
        .map(str::trim)
        .find(|l| {
            l.contains('.')
                && l.split('.')
                    .all(|m| !m.is_empty() && m.bytes().all(|b| b.is_ascii_digit()))
        })
        .map(String::from)
}

/// Les dernières versions publiées. Un outil sans réponse manque à la liste ; aucun ne répond : erreur.
#[tauri::command]
pub async fn versions_outils() -> Result<Vec<Publication>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .https_only(true)
            .timeout_global(Some(Duration::from_secs(10)))
            .user_agent("copilote-sc")
            .build()
            .into();
        let trouvees: Vec<Publication> = DEPOTS
            .iter()
            .filter_map(|&(outil, depot)| {
                let texte = agent
                    .get(format!(
                        "https://api.github.com/repos/{depot}/releases/latest"
                    ))
                    .call()
                    .ok()?
                    .body_mut()
                    .read_to_string()
                    .ok()?;
                lire_publication(outil, &texte)
            })
            .collect();
        if trouvees.is_empty() {
            return Err("GitHub ne répond pas".into());
        }
        Ok(trouvees)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lit_la_version_livree_avec_gremlin() {
        let d = std::env::temp_dir().join(format!("copilote-versions-{}", std::process::id()));
        std::fs::create_dir_all(d.join("_internal")).unwrap();
        let exe = d.join("joystick_gremlin.exe");
        assert_eq!(version_gremlin(&exe), None);
        // Contenu exact du fichier de la R15.
        std::fs::write(
            d.join("_internal").join("version.json"),
            "{\n  \"version\": \"15.0.0\"\n}",
        )
        .unwrap();
        assert_eq!(version_gremlin(&exe).as_deref(), Some("15.0.0"));
        std::fs::write(d.join("_internal").join("version.json"), "abîmé").unwrap();
        assert_eq!(version_gremlin(&exe), None);
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn lit_le_numero_de_hidhide() {
        assert_eq!(lire_numero("1.5.230.0\r\n").as_deref(), Some("1.5.230.0"));
        assert_eq!(lire_numero("Commande inconnue : --version."), None);
        assert_eq!(lire_numero(""), None);
    }

    #[test]
    fn lit_une_publication_github() {
        let p = lire_publication(
            "gremlin",
            r#"{"tag_name":"Release_16.2","draft":false,"published_at":"2026-11-16T10:00:00Z","assets":[]}"#,
        );
        assert_eq!(p.unwrap().etiquette, "Release_16.2");
        assert_eq!(
            lire_publication("gremlin", r#"{"message":"Not Found"}"#),
            None
        );
    }
}
