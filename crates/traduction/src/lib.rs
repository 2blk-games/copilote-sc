//! Traductions communautaires du jeu.
//!
//! Le jeu lit `data/Localization/<langue>/global.ini` à côté de ses archives quand `user.cfg` contient
//! `g_language = <langue>` : c'est le mécanisme ouvert par CIG aux traducteurs. On n'ajoute donc que
//! ce fichier et ces lignes ; aucun fichier livré par le jeu n'est modifié (ADR 0007).
//!
//! Cette crate ne connaît ni la télémétrie, ni Tauri. Règles tenues ici :
//! - tout ce qui existait avant (fichier, réglages) est gardé puis remis en place à la désinstallation ;
//! - le fichier téléchargé est vérifié avant de toucher au dossier du jeu, et installé tel quel.

mod catalogue;
mod installation;
mod noms;
mod user_cfg;
mod verification;

pub use catalogue::{catalogue, Qualite, Traduction};
pub use installation::{Etat, Gestionnaire, Installee};
pub use noms::textes_installes;
pub use verification::{verifier, Fichier};

use std::io;

#[derive(Debug, thiserror::Error)]
pub enum Erreur {
    #[error("traduction inconnue : {0}")]
    Inconnue(String),
    #[error("ce dossier n'est pas un canal du jeu (ni Bin64, ni Game.log)")]
    DossierInvalide,
    #[error("aucune traduction installée par le Copilote")]
    RienInstalle,
    #[error("fichier reçu refusé : {0}")]
    FichierRefuse(String),
    #[error("téléchargement impossible : {0}")]
    Telechargement(String),
    #[error("user.cfg n'est pas en UTF-8 : je préfère ne pas y toucher")]
    UserCfgIllisible,
    #[error("suivi de l'installation illisible ({0}) : je préfère ne toucher à rien")]
    SuiviIllisible(String),
    #[error(transparent)]
    Io(#[from] io::Error),
}

/// Télécharge une traduction du catalogue. Taille plafonnée : un global.ini fait 12 à 14 Mo.
pub fn telecharger(t: &Traduction) -> Result<Vec<u8>, Erreur> {
    let echec = |e: ureq::Error| Erreur::Telechargement(e.to_string());
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .https_only(true)
        .timeout_global(Some(std::time::Duration::from_secs(120)))
        .user_agent("copilote-sc")
        .build()
        .into();
    agent
        .get(&t.telechargement)
        .call()
        .map_err(echec)?
        .body_mut()
        .with_config()
        .limit(verification::TAILLE_MAX)
        .read_to_vec()
        .map_err(echec)
}
