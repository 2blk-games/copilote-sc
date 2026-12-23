//! Le panneau du Copilote sur un téléphone posé à côté du clavier (ADR 0020).
//!
//! Le PC sert lui-même une page web au téléphone, par le réseau de la maison : rien ne passe par
//! Internet. Règles tenues ici, d'après la licence du SDK de CIG (sections 4 et 5) :
//! - éteint par défaut, seul un appareil appairé par QR code lit l'état du jeu ;
//! - tout est chiffré (TLS), et seules les adresses du réseau local sont servies ;
//! - une action du jeu ne part que sur une demande du téléphone, donc un appui du joueur.
//!
//! Cette crate ne connaît ni Tauri ni le jeu : l'app lui donne un `Moteur`.

pub mod certificat;
pub mod direct;
pub mod pare_feu;
pub mod registre;
pub mod reseau;
pub mod serveur;

use std::future::Future;
use std::pin::Pin;

use serde_json::Value;

pub use pare_feu::PareFeu;
pub use registre::{AppareilVu, Registre};
pub use reseau::{adresses, Adresse};
pub use serveur::{demarrer, Diffusion, Serveur};

/// Port d'écoute préféré ; les suivants sont essayés s'il est pris.
pub const PORT: u16 = 29420;

/// La page publique du projet, au certificat ordinaire : elle ouvre la liaison directe sans
/// avertissement. Statique (dossier `site/telephone`), elle ne reçoit rien du PC.
pub const PAGE: &str = "https://2blk-games.github.io/copilote-sc/telephone/";

/// Un fichier de l'interface.
pub struct Fichier {
    pub octets: Vec<u8>,
    pub type_mime: String,
}

pub type Reponse = Pin<Box<dyn Future<Output = Result<Value, String>> + Send>>;

/// Ce que l'app fournit au serveur.
pub trait Moteur: Send + Sync + 'static {
    /// Un fichier de l'interface construite (`telephone.html`, `assets/…`).
    fn fichier(&self, chemin: &str) -> Option<Fichier>;
    /// Exécute une commande demandée par un téléphone appairé. À l'app de refuser ce qu'un
    /// téléphone n'a pas à faire.
    fn appeler(&self, commande: String, arguments: Value) -> Reponse;
}

/// SHA-256 en hexadécimal.
pub(crate) fn empreinte(texte: &str) -> String {
    use sha2::{Digest, Sha256};
    hexa(&Sha256::digest(texte.as_bytes()))
}

pub(crate) fn hexa(octets: &[u8]) -> String {
    octets.iter().map(|b| format!("{b:02x}")).collect()
}

/// `n` octets de hasard du système, en hexadécimal.
pub(crate) fn hasard(n: usize) -> String {
    let mut o = vec![0u8; n];
    getrandom::fill(&mut o).expect("générateur de hasard du système");
    hexa(&o)
}
