//! L'assistant IA vu de l'app : clé dans le coffre de Windows, réglages et dépense du mois dans
//! le dossier de données, outils exécutés par l'interface (qui possède l'index des données du jeu).
//!
//! La clé ne quitte jamais ce module : l'interface sait seulement si une clé est enregistrée.
//! Rien de la télémétrie n'est joint aux demandes (licence du SDK CIG, section 5).

use std::collections::HashMap;
use std::io::Write;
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
/// La seule fenêtre qui parle à l'IA (voir `commande_permise` dans `lib.rs`).
const FENETRE: &str = "principale";
const DELAI_OUTIL: Duration = Duration::from_secs(20);

type Attentes = Mutex<HashMap<u64, oneshot::Sender<Result<String, String>>>>;

#[derive(Default)]
pub struct EtatIa {
    attentes: Attentes,
    suivant: AtomicU64,
    annulation: Notify,
    /// Une seule question à la fois : deux clics rapides ne partent pas tous les deux.
    question: tokio::sync::Mutex<()>,
    /// Pris le temps de lire et réécrire le fichier, jamais à travers un `.await`.
    fichier: Mutex<()>,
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

impl Reglages {
    fn bornes(mut self) -> Self {
        self.plafond_usd = if self.plafond_usd.is_finite() {
            self.plafond_usd.clamp(0.0, 500.0)
        } else {
            0.0
        };
        self
    }
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct Fichier {
    reglages: Reglages,
    registre: ia::Registre,
}

impl Fichier {
    /// Chaque champ est lu à part : un modèle inconnu (fichier d'une autre version de l'app) ne
    /// doit remettre à zéro ni le plafond ni la dépense. Dépense illisible : le plafond est tenu
    /// pour atteint. Le joueur peut le relever dans Paramètres, ou attendre le mois suivant.
    fn depuis(texte: &str) -> Self {
        let v: serde_json::Value = serde_json::from_str(texte).unwrap_or_default();
        let r = &v["reglages"];
        let defaut = Reglages::default();
        let reglages = Reglages {
            modele: serde_json::from_value(r["modele"].clone()).unwrap_or(defaut.modele),
            plafond_usd: r["plafondUsd"].as_f64().unwrap_or(defaut.plafond_usd),
            web: r["web"].as_bool().unwrap_or(defaut.web),
        }
        .bornes();
        let registre = match (
            v["registre"]["mois"].as_str(),
            v["registre"]["depenseUsd"].as_f64(),
        ) {
            (Some(mois), Some(depense)) if depense >= 0.0 => ia::Registre {
                mois: mois.into(),
                depense_usd: depense,
                questions: v["registre"]["questions"].as_u64().unwrap_or(0) as u32,
            },
            _ => ia::Registre {
                mois: ia::mois_courant(),
                depense_usd: reglages.plafond_usd,
                questions: 0,
            },
        };
        Self { reglages, registre }
    }
}

fn fichier(p: &Partage) -> PathBuf {
    p.dossier_donnees().join("assistant-ia.json")
}

fn lire(p: &Partage) -> Fichier {
    let mut f = match std::fs::read(fichier(p)) {
        Ok(octets) => Fichier::depuis(&String::from_utf8_lossy(&octets)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Fichier::default(),
        Err(_) => Fichier::depuis(""),
    };
    f.registre = f.registre.pour_le_mois(&ia::mois_courant());
    f
}

fn ecrire(p: &Partage, f: &Fichier) -> Result<(), String> {
    let chemin = fichier(p);
    if let Some(d) = chemin.parent() {
        std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
    }
    let tmp = chemin.with_extension("json.tmp");
    let octets = serde_json::to_vec_pretty(f).map_err(|e| e.to_string())?;
    // `sync_all` : après une coupure de courant, le fichier renommé ne doit pas être vide.
    std::fs::File::create(&tmp)
        .and_then(|mut t| {
            t.write_all(&octets)?;
            t.sync_all()
        })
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

fn vue(p: &Partage, etat: &EtatIa) -> VueIa {
    let f = {
        let _fichier = etat.fichier.lock().unwrap();
        lire(p)
    };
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
pub fn ia_etat(p: State<'_, Arc<Partage>>, etat: State<'_, Arc<EtatIa>>) -> VueIa {
    vue(&p, &etat)
}

/// Chaîne vide : la clé est effacée du coffre.
#[tauri::command]
pub fn ia_enregistrer_cle(
    p: State<'_, Arc<Partage>>,
    etat: State<'_, Arc<EtatIa>>,
    cle: String,
) -> Result<VueIa, String> {
    let cle = cle.trim();
    if !cle.is_empty() && !cle.starts_with("sk-ant-") {
        return Err(
            "Ce texte ne ressemble pas à une clé API Claude (elle commence par « sk-ant- »)."
                .into(),
        );
    }
    secret::ecrire_compte(COMPTE_CLE, cle)?;
    Ok(vue(&p, &etat))
}

#[tauri::command]
pub async fn ia_enregistrer_reglages(
    p: State<'_, Arc<Partage>>,
    etat: State<'_, Arc<EtatIa>>,
    reglages: Reglages,
) -> Result<VueIa, String> {
    {
        let _fichier = etat.fichier.lock().unwrap();
        let mut f = lire(&p);
        f.reglages = reglages.bornes();
        ecrire(&p, &f)?;
    }
    Ok(vue(&p, &etat))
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
    p: &'a Partage,
    /// Ce que la question a déjà ajouté au registre ; rien avant le premier envoi.
    compte: Mutex<Option<f64>>,
}

/// Remplace, dans la dépense du mois, ce que la question y avait déjà inscrit.
fn inscrire(f: &mut Fichier, deja: Option<f64>, usd: f64) {
    match deja {
        None => f.registre.ajouter(usd),
        Some(d) => f.registre.corriger(usd - d),
    }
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
        if self.app.emit_to(FENETRE, "ia-outil", &appel).is_err() {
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
        let _ = self.app.emit_to(FENETRE, "ia-etape", &etape);
    }

    fn depense(&self, usd: f64) -> Result<(), String> {
        let mut compte = self.compte.lock().unwrap();
        let _fichier = self.etat.fichier.lock().unwrap();
        let mut f = lire(self.p);
        inscrire(&mut f, *compte, usd);
        ecrire(self.p, &f)?;
        *compte = Some(usd);
        Ok(())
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
        .question
        .try_lock()
        .map_err(|_| "Une question est déjà en cours.".to_string())?;
    let cle = secret::lire_compte(COMPTE_CLE).ok_or_else(|| ia::Erreur::SansCle.to_string())?;
    let client = ia::client(&cle).map_err(|e| e.to_string())?;
    let f = {
        let _fichier = etat.fichier.lock().unwrap();
        lire(&p)
    };
    let demande = ia::Demande {
        question: question.question,
        precedents: question.precedents,
        modele: f.reglages.modele,
        web: question.web && f.reglages.web,
        consignes: question.consignes,
        outils: question.outils,
        reste_mois_usd: f.registre.reste(f.reglages.plafond_usd),
    };
    let hote = HoteApp {
        app: &app,
        etat: &etat,
        p: &p,
        compte: Mutex::new(None),
    };
    // Arrêtée en plein appel : la réservation de cet appel reste comptée, il a pu être facturé.
    let reponse = tokio::select! {
        r = ia::demander(&client, &demande, &hote) => r.map_err(|e| e.to_string()),
        _ = etat.annulation.notified() => Err("Question annulée.".into()),
    };
    etat.attentes.lock().unwrap().clear();
    let reponse = reponse?;
    Ok(ReponseVue {
        reponse,
        etat: vue(&p, &etat),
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
        assert_eq!(Fichier::default().reglages, r);
    }

    #[test]
    fn la_depense_survit_a_un_reglage_inconnu() {
        let f = Fichier::depuis(
            r#"{"reglages":{"modele":"modele_futur","plafondUsd":1.0,"web":false},
                "registre":{"mois":"2026-12","depenseUsd":0.75,"questions":4}}"#,
        );
        assert_eq!(f.reglages.modele, ia::Modele::Econome);
        assert_eq!((f.reglages.plafond_usd, f.reglages.web), (1.0, false));
        assert_eq!((f.registre.depense_usd, f.registre.questions), (0.75, 4));
    }

    #[test]
    fn un_fichier_abime_ne_remet_pas_la_depense_a_zero() {
        for t in [
            "",
            "{",
            "\0\0\0",
            "{}",
            r#"{"registre":{"mois":"2026-12","depenseUsd":-3}}"#,
        ] {
            let f = Fichier::depuis(t);
            assert_eq!(f.registre.reste(f.reglages.plafond_usd), 0.0, "{t:?}");
        }
    }

    #[test]
    fn aller_retour_et_reservation() {
        let mut f = Fichier::default();
        f.registre = f.registre.pour_le_mois("2026-12");
        inscrire(&mut f, None, 0.10); // réservé avant l'envoi
        inscrire(&mut f, Some(0.10), 0.02); // coût réel
        inscrire(&mut f, Some(0.02), 0.12); // deuxième tour, arrêté par le joueur
        let lu = Fichier::depuis(&serde_json::to_string(&f).unwrap());
        assert!((lu.registre.depense_usd - 0.12).abs() < 1e-9);
        assert_eq!(lu.registre.questions, 1);
        assert_eq!(lu.reglages, f.reglages);
    }
}
