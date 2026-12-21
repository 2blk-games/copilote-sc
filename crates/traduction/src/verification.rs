//! Contrôle d'un `global.ini` téléchargé, avant toute écriture dans le dossier du jeu.

use sha2::{Digest, Sha256};

use crate::Erreur;

pub const TAILLE_MAX: u64 = 40 * 1024 * 1024;
/// Le texte anglais 5.0 compte 94 907 lignes ; en dessous de ce seuil le fichier est tronqué ou partiel.
const CLES_MIN: usize = 60_000;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Fichier {
    pub empreinte: String,
    /// Ce que le jeu affiche au menu principal (`Frontend_PU_Version`), par exemple « Alpha 5.0 ».
    pub version: Option<String>,
    pub cles: usize,
}

pub fn empreinte(octets: &[u8]) -> String {
    Sha256::digest(octets)
        .iter()
        .map(|o| format!("{o:02x}"))
        .collect()
}

pub fn verifier(octets: &[u8]) -> Result<Fichier, Erreur> {
    let refus = |m: &str| Err(Erreur::FichierRefuse(m.to_owned()));
    if octets.len() as u64 > TAILLE_MAX {
        return refus("trop gros");
    }
    let Ok(texte) = std::str::from_utf8(octets) else {
        return refus("pas en UTF-8");
    };
    let texte = texte.trim_start_matches('\u{feff}');
    if texte.trim_start().starts_with('<') {
        return refus("c'est une page web, pas une traduction");
    }
    let mut cles = 0;
    let mut version = None;
    for (cle, valeur) in texte.lines().filter_map(|l| l.split_once('=')) {
        cles += 1;
        if version.is_none() && cle.split(',').next() == Some("Frontend_PU_Version") {
            version = Some(valeur.trim().to_owned());
        }
    }
    if cles < CLES_MIN {
        return refus(&format!("seulement {cles} textes, fichier incomplet"));
    }
    Ok(Fichier {
        empreinte: empreinte(octets),
        version,
        cles,
    })
}
