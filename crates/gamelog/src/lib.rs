//! Lecture du Game.log de Star Citizen.
//!
//! - [`analyser_ligne`] transforme une ligne en [`LigneLue`] (horodatage, id de règle, événement).
//! - [`Suiveur`] lit le fichier en continu, seulement ce qui a été ajouté depuis la dernière
//!   lecture, et repart du début quand le jeu recrée le fichier.
//!
//! Chaque règle est déclarée dans `regles/<id>.yaml` (exemple de ligne réelle anonymisée,
//! versions où elle a été vue). Le test `regles_declarees` vérifie que chaque exemple est bien
//! reconnu par la règle du même id : une règle sans fiche, ou une fiche sans règle, fait échouer
//! les tests.

pub mod graphismes;
mod regles;
mod suiveur;

pub use regles::{analyser_ligne, ids_regles, VERSION_REGLES};
pub use suiveur::{lire_fichier_entier, Suiveur};

use std::path::{Path, PathBuf};

use serde::Serialize;

/// Le Game.log puis les `n` anciens journaux les plus récents.
pub fn journaux_recents(jeu: &Path, n: usize) -> Vec<PathBuf> {
    let mut anciens: Vec<_> = std::fs::read_dir(jeu.join("logbackups"))
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|f| f.extension().is_some_and(|x| x == "log"))
        .filter_map(|f| Some((std::fs::metadata(&f).ok()?.modified().ok()?, f)))
        .collect();
    anciens.sort_by_key(|(date, _)| std::cmp::Reverse(*date));
    std::iter::once(jeu.join("Game.log"))
        .chain(anciens.into_iter().take(n).map(|(_, f)| f))
        .collect()
}

/// Une ligne du Game.log reconnue par une règle.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct LigneLue {
    /// Horodatage de la ligne, en millisecondes depuis l'époque Unix (UTC). 0 si la ligne n'en a pas.
    pub ts_ms: i64,
    /// Id stable de la règle qui l'a reconnue (nom du fichier `regles/<id>.yaml`).
    pub regle: &'static str,
    pub evenement: Evenement,
}

/// Ce que le Game.log nous apprend. Les montants sont en aUEC, les quantités en SCU.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Evenement {
    /// Version du client (`FileVersion: 5.0.205.33738`).
    VersionJeu {
        version: String,
    },
    /// Branche du client (`Branch: sc-alpha-5.0.0`) : donne la version du patch.
    BrancheJeu {
        branche: String,
        patch: Option<String>,
    },
    /// Arrivée dans l'univers persistant (début d'une session de jeu).
    EntreeUnivers,
    /// Le joueur a ouvert l'inventaire d'un lieu : code interne du lieu (ex. `RR_HUR_LEO`).
    Lieu {
        code: String,
    },
    /// Webcam ouverte par le jeu pour la FOIP (`[FACEWARE] Selected camera`).
    CameraFoip {
        largeur: u32,
        hauteur: u32,
        ips: f64,
        format: String,
        nom: String,
    },
    AchatMarchandise {
        boutique: String,
        total: f64,
        guid: String,
        quantite_scu: f64,
        /// Les caisses demandées au kiosque : (taille en SCU, nombre). Vide si la ligne ne les dit pas.
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        caisses: Vec<(f64, u32)>,
    },
    VenteMarchandise {
        boutique: String,
        montant: f64,
        guid: String,
        quantite_scu: f64,
    },
    /// Le jeu a refusé la dernière transaction de marchandise.
    TransactionRefusee,
    /// `objet` est l'identifiant de l'article dans les fichiers du jeu.
    AchatBoutique {
        boutique: String,
        objet: String,
        article: String,
        prix: f64,
        quantite: u32,
    },
    /// Route quantum calculée : vaisseau, lieu de départ projeté, id de destination.
    QuantumRoute {
        vaisseau: String,
        depart: String,
        destination_id: String,
    },
    QuantumArrivee {
        vaisseau: String,
    },
    ContratAccepte {
        mission_id: String,
        titre: String,
        donneur: Option<String>,
    },
    /// Quel contrat du jeu correspond à une mission : `contrat_id` est l'identifiant du contrat
    /// dans les fichiers du jeu (paquet `missions.json`), donc ses récompenses.
    ContratIdentifie {
        mission_id: String,
        generateur: String,
        contrat: String,
        contrat_id: String,
        /// L'objectif que le repère désigne, et sa position en mètres. Elle est dans le repère du système
        /// pour une station, dans celui de l'astre pour un lieu au sol.
        objectif_id: Option<String>,
        position: Option<[f64; 3]>,
    },
    MissionTerminee {
        mission_id: String,
        issue: String,
        raison: String,
    },
    ObjectifNouveau {
        mission_id: String,
        texte: String,
        objectif_id: Option<String>,
    },
    /// Le serveur donne l'état d'un objectif : `inprogress`, `completed`, `failed`…
    ObjectifEtat {
        mission_id: String,
        objectif_id: String,
        etat: String,
    },
    ObjectifTermine {
        texte: String,
    },
    PlanRecu {
        nom: String,
    },
    Juridiction {
        nom: String,
    },
    Armistice {
        dedans: bool,
    },
    EspaceSurveille {
        dedans: bool,
    },
    /// Le joueur quitte les commandes d'un vaisseau (classe interne, ex. `DRAK_Clipper`).
    VaisseauQuitte {
        vaisseau: String,
    },
    /// Le jeu signale une blessure, ou son absence, sur une partie du corps.
    Blessure {
        /// `tete`, `torse`, `bras_gauche`, `bras_droit`, `jambe_gauche` ou `jambe_droite`.
        partie: &'static str,
        /// 1 légère, 2 modérée, 3 grave ; 0 : plus de blessure ici.
        gravite: u8,
    },
    /// Un lit médical vient de soigner ces parties du corps.
    SoinLit {
        parties: Vec<&'static str>,
    },
    /// Le personnage du joueur est mort.
    Mort,
    /// Le personnage du joueur vient d'être recréé (entrée en jeu, réapparition) : le jeu réannonce
    /// ensuite tout ce qu'il porte.
    CorpsRecree,
    /// Une pièce d'armure est en place sur le joueur.
    ArmurePortee {
        /// `combinaison`, `casque`, `torse`, `bras`, `jambes` ou `sac`.
        emplacement: &'static str,
        /// Classe complète de l'objet, couleur comprise (ex. `cds_combat_medium_core_04_01_01`).
        classe: String,
        objet: String,
    },
    /// Un objet quitte le corps : pris en main, accroché à la ceinture ou rangé. Le jeu l'écrit
    /// aussi pour les armes et les accessoires, à croiser avec ce qui est porté.
    ObjetDetache {
        objet: String,
    },
}
