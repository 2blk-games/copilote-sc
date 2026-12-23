//! L'assistant IA vu de l'app : clé dans le coffre de Windows, réglages et dépense du mois dans
//! le dossier de données, outils exécutés par l'interface (qui possède l'index des données du jeu).
//!
//! La clé ne quitte jamais ce module : l'interface sait seulement si une clé est enregistrée.
//! Rien de la télémétrie n'est joint aux demandes (licence du SDK CIG, section 5).

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{Emitter, State};
use tokio::sync::{oneshot, Notify};

use crate::moteur::Partage;
use crate::secret;

const COMPTE_CLE: &str = "cle-api-claude";
const DELAI_OUTIL: Duration = Duration::from_secs(20);

type Attentes = Mutex<HashMap<u64, oneshot::Sender<Result<String, String>>>>;

#[derive(Default)]
pub struct EtatIa {
    attentes: Attentes,
    suivant: AtomicU64,
    annulation: Notify,
    /// Une seule question à la fois, et un seul écrivain du fichier de dépense.
    verrou: tokio::sync::Mutex<()>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Reglages {
    pub modele: ia::Modele,
    pub plafond_usd: f64,
    /// La recherche web est proposée (elle reste limitée aux sites vérifiés).
    pub web: bool,
}

impl Default for Reglages {
    fn default() -> Self {
        Self {
            modele: ia::Modele::Econome,
            plafond_usd: 5.0,
            web: true,
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Fichier {
    reglages: Reglages,
    registre: ia::Registre,
}

fn fichier(p: &Partage) -> PathBuf {
    p.dossier_donnees().join("assistant-ia.json")
}

fn lire(p: &Partage) -> Fichier {
    let mut f: Fichier = std::fs::read_to_string(fichier(p))
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default();
    f.registre = f.registre.pour_le_mois(&ia::mois_courant());
    f.reglages.plafond_usd = f.reglages.plafond_usd.clamp(0.0, 500.0);
    f
}

fn ecrire(p: &Partage, f: &Fichier) -> Result<(), String> {
    let chemin = fichier(p);
    if let Some(d) = chemin.parent() {
        std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
    }
    let tmp = chemin.with_extension("json.tmp");
    std::fs::write(
        &tmp,
        serde_json::to_vec_pretty(f).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    std::fs::rename(tmp, chemin).map_err(|e| e.to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VueIa {
    /// Une clé est enregistrée (jamais la clé elle-même).
    cle: bool,
    reglages: Reglages,
    mois: String,
    depense_usd: f64,
    questions: u32,
    reste_usd: f64,
    sites: Vec<ia::Site>,
}

fn vue(p: &Partage) -> VueIa {
    let f = lire(p);
    VueIa {
        cle: secret::lire_compte(COMPTE_CLE).is_some_and(|c| !c.trim().is_empty()),
        reste_usd: f.registre.reste(f.reglages.plafond_usd),
        mois: f.registre.mois.clone(),
        depense_usd: f.registre.depense_usd,
        questions: f.registre.questions,
        reglages: f.reglages,
        sites: ia::sites_verifies(),
    }
}

#[tauri::command]
pub fn ia_etat(p: State<'_, Arc<Partage>>) -> VueIa {
    vue(&p)
}

/// Chaîne vide : la clé est effacée du coffre.
#[tauri::command]
pub fn ia_enregistrer_cle(p: State<'_, Arc<Partage>>, cle: String) -> Result<VueIa, String> {
    let cle = cle.trim();
    if !cle.is_empty() && !cle.starts_with("sk-ant-") {
        return Err(
            "Ce texte ne ressemble pas à une clé API Claude (elle commence par « sk-ant- »)."
                .into(),
        );
    }
    secret::ecrire_compte(COMPTE_CLE, cle)?;
    Ok(vue(&p))
}

#[tauri::command]
pub async fn ia_enregistrer_reglages(
    p: State<'_, Arc<Partage>>,
    etat: State<'_, Arc<EtatIa>>,
    reglages: Reglages,
) -> Result<VueIa, String> {
    let _garde = etat.verrou.lock().await;
    let mut f = lire(&p);
    f.reglages = reglages;
    f.reglages.plafond_usd = f.reglages.plafond_usd.clamp(0.0, 500.0);
    ecrire(&p, &f)?;
    Ok(vue(&p))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Question {
    question: String,
    #[serde(default)]
    precedents: Vec<ia::Echange>,
    consignes: String,
    #[serde(default)]
    outils: Vec<ia::DefOutil>,
    #[serde(default)]
    web: bool,
    #[serde(default)]
    web_ouvert: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReponseVue {
    #[serde(flatten)]
    reponse: ia::Reponse,
    etat: VueIa,
}

#[derive(Clone, Serialize)]
struct AppelOutil {
    id: u64,
    nom: String,
    entree: serde_json::Value,
}

struct HoteApp<'a> {
    app: &'a tauri::AppHandle,
    etat: &'a EtatIa,
}

impl ia::Hote for HoteApp<'_> {
    async fn outil(&self, nom: &str, entree: serde_json::Value) -> Result<String, String> {
        let id = self.etat.suivant.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        self.etat.attentes.lock().unwrap().insert(id, tx);
        let appel = AppelOutil {
            id,
            nom: nom.to_string(),
            entree,
        };
        if self.app.emit("ia-outil", &appel).is_err() {
            self.etat.attentes.lock().unwrap().remove(&id);
            return Err("l'interface ne répond pas".into());
        }
        match tokio::time::timeout(DELAI_OUTIL, rx).await {
            Ok(Ok(resultat)) => resultat,
            _ => {
                self.etat.attentes.lock().unwrap().remove(&id);
                Err("l'outil n'a pas répondu à temps".into())
            }
        }
    }

    fn etape(&self, etape: ia::Etape) {
        let _ = self.app.emit("ia-etape", &etape);
    }
}

/// Pose une question à Claude. Appelée seulement sur un geste du joueur (bouton « Demander à l'IA »).
#[tauri::command]
pub async fn ia_demander(
    app: tauri::AppHandle,
    p: State<'_, Arc<Partage>>,
    etat: State<'_, Arc<EtatIa>>,
    question: Question,
) -> Result<ReponseVue, String> {
    let _garde = etat
        .verrou
        .try_lock()
        .map_err(|_| "Une question est déjà en cours.".to_string())?;
    let cle = secret::lire_compte(COMPTE_CLE).ok_or_else(|| ia::Erreur::SansCle.to_string())?;
    let client = ia::client(&cle).map_err(|e| e.to_string())?;
    let f = lire(&p);
    let demande = ia::Demande {
        question: question.question,
        precedents: question.precedents,
        modele: f.reglages.modele,
        web: question.web && f.reglages.web,
        web_ouvert: question.web_ouvert,
        consignes: question.consignes,
        outils: question.outils,
        reste_mois_usd: f.registre.reste(f.reglages.plafond_usd),
    };
    let hote = HoteApp {
        app: &app,
        etat: &etat,
    };
    let reponse = tokio::select! {
        r = ia::demander(&client, &demande, &hote) => r.map_err(|e| e.to_string())?,
        _ = etat.annulation.notified() => return Err("Question annulée.".into()),
    };
    // Relu juste avant d'écrire : les réglages ont pu changer pendant la question.
    let mut f = lire(&p);
    f.registre.ajouter(reponse.cout_usd);
    ecrire(&p, &f)?;
    Ok(ReponseVue {
        reponse,
        etat: vue(&p),
    })
}

/// Le résultat d'un outil exécuté par l'interface.
#[tauri::command]
pub fn ia_resultat_outil(
    etat: State<'_, Arc<EtatIa>>,
    id: u64,
    resultat: Option<String>,
    erreur: Option<String>,
) {
    if let Some(tx) = etat.attentes.lock().unwrap().remove(&id) {
        let _ = tx.send(match (resultat, erreur) {
            (Some(r), None) => Ok(r),
            (_, e) => Err(e.unwrap_or_else(|| "outil sans résultat".into())),
        });
    }
}

#[tauri::command]
pub fn ia_annuler(etat: State<'_, Arc<EtatIa>>) {
    etat.annulation.notify_waiters();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reglages_par_defaut_economes() {
        let r = Reglages::default();
        assert_eq!(r.modele, ia::Modele::Econome);
        assert_eq!(r.plafond_usd, 5.0);
        let lu: Fichier = serde_json::from_str("{}").unwrap();
        assert_eq!(lu.reglages, r);
    }
}
