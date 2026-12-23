//! Sites vérifiés pour la recherche web : la liste vit dans `donnees/sources-web.yaml`.

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Site {
    pub domaine: String,
    pub fiable_pour: String,
    #[serde(default)]
    pub limite: Option<String>,
}

#[derive(Deserialize)]
struct Fichier {
    sites: Vec<Site>,
}

const YAML: &str = include_str!("../../../donnees/sources-web.yaml");

pub fn sites_verifies() -> Vec<Site> {
    serde_yaml::from_str::<Fichier>(YAML)
        .expect("donnees/sources-web.yaml lisible")
        .sites
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn domaines_nus_sans_schema() {
        let sites = sites_verifies();
        assert!(!sites.is_empty());
        for s in sites {
            assert!(
                !s.domaine.contains("://") && !s.domaine.contains(' '),
                "{}",
                s.domaine
            );
            assert!(s.domaine.contains('.'));
            assert!(!s.fiable_pour.is_empty());
        }
    }
}
