//! Les traductions proposées : `catalogue.yaml`, relu et remesuré à chaque patch.

use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all(serialize = "camelCase"), deny_unknown_fields)]
pub struct Traduction {
    pub id: String,
    pub nom: String,
    pub auteurs: String,
    pub page: String,
    pub telechargement: String,
    /// Conditions de l'auteur. Le fichier n'est jamais redistribué ni modifié par l'app.
    pub licence: String,
    /// Dossier de langue du jeu, aussi la valeur de `g_language`.
    pub langue: String,
    pub resume: String,
    #[serde(default)]
    pub points_faibles: Vec<String>,
    #[serde(default)]
    pub recommandee: bool,
    pub qualite: Qualite,
}

/// Mesures de `outils/traductions/mesurer.py`, avec leur provenance.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all(serialize = "camelCase"), deny_unknown_fields)]
pub struct Qualite {
    pub version_jeu: String,
    pub lu_le: String,
    pub source: String,
    pub confiance: String,
    pub phrases_fr_pct: f32,
    pub textes_variable_perdue: u32,
    pub accents: bool,
}

pub fn catalogue() -> &'static [Traduction] {
    static CATALOGUE: OnceLock<Vec<Traduction>> = OnceLock::new();
    CATALOGUE.get_or_init(|| {
        serde_yaml::from_str(include_str!("../catalogue.yaml")).expect("catalogue.yaml valide")
    })
}
