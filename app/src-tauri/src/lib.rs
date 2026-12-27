//! Copilote SC : démarrage de l'app, fenêtres et commandes appelées par l'interface.

/// Garde un ennui du moteur pour le rapport de souci, et l'écrit sur la console (voir `souci::noter`).
#[macro_export]
macro_rules! signaler {
    ($($x:tt)*) => { $crate::souci::noter(format!($($x)*)) };
}

mod attributs;
mod boite_noire;
mod boutons;
mod commandes;
mod config;
mod controle;
mod etat;
mod graphismes;
mod hidhide;
mod hologrammes;
mod hud;
mod ia_app;
mod lancement;
mod memoire;
mod modele_stick;
mod moteur;
mod position;
mod raccourcis;
mod reglages_fichier;
mod secret;
mod souci;
mod telephone_app;
mod traduction;
mod versions;
mod versions_outils;
mod visage;
mod voix_app;

use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tokio::sync::mpsc;

use config::{Config, InfoDossierJeu};
use etat::{EtatDirect, Fusion};
use moteur::{Commande, Partage};

type Etat<'a> = State<'a, Arc<Partage>>;

#[tauri::command]
fn etat_courant(p: Etat) -> EtatDirect {
    p.etat.lock().unwrap().clone()
}

#[tauri::command]
fn blessure_soignee(p: Etat, partie: String) {
    let _ = p.commandes.send(Commande::Soignee(partie));
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct VueConfig {
    config: Config,
    dossier_donnees: PathBuf,
    fichier_config: PathBuf,
}

#[tauri::command]
fn lire_config(p: Etat) -> VueConfig {
    vue_config(&p)
}

/// Attention : le verrou de `config` doit être relâché avant `dossier_donnees()`, qui le reprend.
/// L'écrire dans une seule expression gardait le verrou et bloquait la fenêtre (v0.1 et v0.2).
fn vue_config(p: &Partage) -> VueConfig {
    let config = p.config.lock().unwrap().clone();
    VueConfig {
        config,
        dossier_donnees: p.dossier_donnees(),
        fichier_config: p.fichier_config.clone(),
    }
}

#[tauri::command]
fn enregistrer_config(app: tauri::AppHandle, p: Etat, mut config: Config) -> Result<(), String> {
    let masquer_captures = config.masquer_captures;
    {
        // Le personnage se règle tout de suite, par `regler_personnage` : l'écran Paramètres, ouvert depuis
        // un moment, n'y remet pas l'ancien choix.
        let c = p.config.lock().unwrap();
        config.personnage.clone_from(&c.personnage);
        config.visage_decouvert = c.visage_decouvert;
    }
    config
        .ecrire(&p.fichier_config)
        .map_err(|e| e.to_string())?;
    *p.config.lock().unwrap() = config;
    let _ = p.commandes.send(Commande::Reconfigurer);
    // Le HUD reste ouvert toute la partie : il suit le réglage sans attendre d'être rouvert.
    if let Some(hud) = app.get_webview_window(hud::ETIQUETTE) {
        let _ = hud.set_content_protected(masquer_captures);
    }
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EtatCommandes {
    fichier: Option<PathBuf>,
    erreur: Option<String>,
    profil: commandes::Profil,
    materiel: commandes::Materiel,
    /// actionmaps.xml tel quel, pour l'interface.
    actuel: Option<commandes::FichierTexte>,
    /// Profils exportés du dossier controls/mappings, du plus récent au plus ancien.
    profils: Vec<commandes::FichierTexte>,
    /// Profil Joystick Gremlin (réglages, sinon le dernier ouvert dans Joystick Gremlin).
    gremlin: Option<commandes::FichierTexte>,
}

/// Commandes du joueur et matériel branché. Asynchrone : la question à Windows prend ~1 s.
#[tauri::command]
async fn etat_commandes(p: Etat<'_>) -> Result<EtatCommandes, String> {
    let (dossier, profil_gremlin) = {
        let c = p.config.lock().unwrap();
        (c.dossier_jeu.clone(), c.profil_gremlin.clone())
    };
    let fichier = dossier.as_deref().map(commandes::chemin_actionmaps);
    tauri::async_runtime::spawn_blocking(move || {
        let actuel = fichier.as_deref().and_then(commandes::lire_texte);
        let profils = dossier
            .as_deref()
            .map(commandes::lire_profils)
            .unwrap_or_default();
        let gremlin = commandes::trouver_gremlin(profil_gremlin.as_deref())
            .as_deref()
            .and_then(commandes::lire_texte);
        let (profil, erreur) = match &fichier {
            None => (
                Default::default(),
                Some("Dossier du jeu non choisi".to_string()),
            ),
            Some(f) => match std::fs::read_to_string(f) {
                Err(e) => (
                    Default::default(),
                    Some(format!("actionmaps.xml illisible : {e}")),
                ),
                Ok(xml) => match commandes::lire_profil(&xml) {
                    Ok(pr) => (pr, None),
                    Err(e) => (
                        Default::default(),
                        Some(format!("actionmaps.xml mal formé : {e}")),
                    ),
                },
            },
        };
        EtatCommandes {
            fichier,
            erreur,
            profil,
            materiel: commandes::materiel(),
            actuel,
            profils,
            gremlin,
        }
    })
    .await
    .map_err(|e| e.to_string())
}

/// Écrit un nouveau profil de commandes à charger en jeu. Ne touche ni à actionmaps.xml ni aux
/// profils existants ; rend le chemin du fichier créé.
#[tauri::command]
fn ecrire_profil_commandes(p: Etat, nom: String, contenu: String) -> Result<PathBuf, String> {
    let dossier = p
        .config
        .lock()
        .unwrap()
        .dossier_jeu
        .clone()
        .ok_or("Dossier du jeu non choisi")?;
    commandes::ecrire_profil(&dossier, &nom, &contenu)
}

/// Lit le panneau de scan de minage sur l'écran (OCR de Windows, sur le PC). Appelée par
/// l'écran Minage seulement quand le joueur a activé la lecture auto.
#[tauri::command]
async fn lire_scan() -> Result<Option<scanner::Scan>, String> {
    tauri::async_runtime::spawn_blocking(|| scanner::lire_ecran().map(|l| scanner::analyser(&l)))
        .await
        .map_err(|e| e.to_string())?
}

/// Index des hologrammes générés sur le PC (atelier/hologrammes, hors de l'app). None s'il n'y en a pas.
#[tauri::command]
fn hologrammes_index(p: Etat) -> Option<serde_json::Value> {
    let f = p.dossier_donnees().join("hologrammes").join("index.json");
    serde_json::from_str(&std::fs::read_to_string(f).ok()?).ok()
}

/// Les personnages enregistrés dans l'éditeur du jeu, et celui que l'hologramme montre.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct VuePersonnages {
    liste: Vec<hologrammes::Personnage>,
    /// Un fichier de la liste, `jeu`, ou null : le dernier enregistré.
    choix: Option<String>,
    visage_decouvert: bool,
    /// Comparée à celle d'une tenue de l'index : différente, son modèle est à refaire.
    empreinte: String,
}

#[tauri::command]
fn personnages(p: Etat) -> VuePersonnages {
    let c = p.config.lock().unwrap().clone();
    let jeu = c.dossier_jeu.unwrap_or_default();
    VuePersonnages {
        empreinte: hologrammes::empreinte(&jeu, c.personnage.as_deref()),
        liste: hologrammes::personnages(&jeu),
        choix: c.personnage,
        visage_decouvert: c.visage_decouvert,
    }
}

/// Retient le personnage de l'hologramme. Le moteur refait le modèle en fond.
#[tauri::command]
fn regler_personnage(p: Etat, choix: Option<String>, visage_decouvert: bool) -> Result<(), String> {
    let mut c = p.config.lock().unwrap();
    let neuf = Config {
        personnage: choix,
        visage_decouvert,
        ..c.clone()
    };
    neuf.ecrire(&p.fichier_config).map_err(|e| e.to_string())?;
    *c = neuf;
    Ok(())
}

/// Génère l'hologramme d'un objet du jeu (arme, armure, composant) à la demande du joueur, comme pour
/// un vaisseau (ADR 0009) : lecture seule du Data.p4k, modèle gardé sur le PC. Rend tout de suite ;
/// l'avancement se lit dans l'index (`en_cours`, `echec`, `fichier`).
#[tauri::command]
fn generer_hologramme(p: Etat, classe: String, nom: String) -> Result<(), String> {
    if !hologrammes::classe_valide(&classe) {
        return Err("nom d'objet refusé".into());
    }
    let config = p.config.lock().unwrap().clone();
    let outils = hologrammes::Outils::depuis(&config, &p.dossier_donnees())
        .ok_or("Le dossier du jeu n'est pas réglé dans Paramètres.")?;
    if let Some(manque) = outils.manque() {
        return Err(manque.into());
    }
    hologrammes::assurer(outils, classe, nom);
    Ok(())
}

/// Un modèle .glb du dossier des hologrammes, en binaire. Nom de fichier simple seulement.
#[tauri::command]
async fn hologramme(p: Etat<'_>, fichier: String) -> Result<tauri::ipc::Response, String> {
    let sur = fichier.ends_with(".glb")
        && fichier
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
        && !fichier.contains("..");
    if !sur {
        return Err("nom de fichier refusé".into());
    }
    let chemin = p.dossier_donnees().join("hologrammes").join(fichier);
    tauri::async_runtime::spawn_blocking(move || std::fs::read(chemin))
        .await
        .map_err(|e| e.to_string())?
        .map(tauri::ipc::Response::new)
        .map_err(|e| e.to_string())
}

/// Asynchrone : un lecteur en veille ou absent peut faire attendre Windows plusieurs secondes.
#[tauri::command]
async fn detecter_jeu() -> Result<Vec<PathBuf>, String> {
    tauri::async_runtime::spawn_blocking(config::detecter_dossiers_jeu)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn inspecter_dossier_jeu(chemin: PathBuf) -> Result<InfoDossierJeu, String> {
    tauri::async_runtime::spawn_blocking(move || config::inspecter(&chemin))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn activer_telemetrie_user_cfg(chemin: PathBuf) -> Result<(), String> {
    config::activer_telemetrie_user_cfg(&chemin).map_err(|e| e.to_string())
}

#[tauri::command]
fn enregistrer_mot_de_passe(p: Etat, mot_de_passe: String) -> Result<(), String> {
    let mdp = mot_de_passe.trim();
    if !mdp.is_empty() {
        telemetrie::verifier_passphrase(mdp).map_err(|e| e.to_string())?;
    }
    secret::ecrire(mdp)?;
    let _ = p.commandes.send(Commande::Reconfigurer);
    Ok(())
}

#[tauri::command]
async fn derniers_evenements(
    p: Etat<'_>,
    n: usize,
    genre: Option<String>,
) -> Result<Vec<journal::Evenement>, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || {
        let j = p.journal.lock().unwrap();
        let j = j.as_ref().ok_or("journal indisponible")?;
        j.derniers(n.min(2000), genre.as_deref())
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// De quoi couvrir des années de jeu sans risquer la mémoire.
const MAX_HISTORIQUE: usize = 200_000;

/// Tous les événements de ces genres depuis un instant, dans l'ordre (écran Historique).
#[tauri::command]
async fn historique_evenements(
    p: Etat<'_>,
    genres: Vec<String>,
    depuis_ms: i64,
) -> Result<Vec<journal::Evenement>, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || {
        let j = p.journal.lock().unwrap();
        let j = j.as_ref().ok_or("journal indisponible")?;
        j.depuis(&genres, depuis_ms, MAX_HISTORIQUE)
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct StatsJournal {
    total: i64,
    par_genre: Vec<(String, i64)>,
    fichier: PathBuf,
}

#[tauri::command]
async fn stats_journal(p: Etat<'_>) -> Result<StatsJournal, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || {
        let fichier = p.dossier_donnees().join("journal.sqlite");
        let j = p.journal.lock().unwrap();
        let j = j.as_ref().ok_or("journal indisponible")?;
        Ok(StatsJournal {
            total: j.total().map_err(|e| e.to_string())?,
            par_genre: j.compter_par_genre().map_err(|e| e.to_string())?,
            fichier,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Importe toutes les anciennes parties (`logbackups`) pas encore lues. Sans doublon.
#[tauri::command]
async fn importer_historique(p: Etat<'_>) -> Result<moteur::BilanImport, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || moteur::importer(&p, None))
        .await
        .map_err(|e| e.to_string())?
}

/// Ouvre (ou ramène devant) une fenêtre détachée : `ecran` (tableau de bord complet du 2e écran)
/// ou `panneau-<id>` (un seul panneau). Ces fenêtres ne prennent pas le focus par défaut :
/// un clic dessus ne fait pas sortir du jeu.
/// Asynchrone : sous Windows, créer une fenêtre dans une commande synchrone bloque l'app.
#[tauri::command]
async fn ouvrir_fenetre(app: tauri::AppHandle, p: Etat<'_>, vue: String) -> Result<(), String> {
    /// Une ouverture à la fois : sur un double clic, le second appel doit retrouver la fenêtre
    /// du premier. Pris seulement ici, jamais par le fil principal.
    static OUVERTURE: Mutex<()> = Mutex::new(());

    if vue.is_empty() || !vue.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("vue inconnue".into());
    }
    // Verrou de `config` relâché avant de construire la fenêtre.
    let masquer_captures = p.config.lock().unwrap().masquer_captures;
    let _ouverture = OUVERTURE.lock().unwrap();
    let label = format!("f-{vue}");
    if let Some(f) = app.get_webview_window(&label) {
        return f.show().map_err(|e| e.to_string());
    }
    let (largeur, hauteur) = if vue == "ecran" {
        (1280.0, 720.0)
    } else {
        (440.0, 340.0)
    };
    let titre = match vue.strip_prefix("panneau-") {
        Some(id) => format!("Copilote SC · {id}"),
        None => "Copilote SC · 2e écran".to_owned(),
    };
    WebviewWindowBuilder::new(
        &app,
        &label,
        WebviewUrl::App(format!("index.html#/{vue}").into()),
    )
    .title(titre)
    .inner_size(largeur, hauteur)
    .focusable(false)
    .focused(false)
    .content_protected(masquer_captures)
    .build()
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// Autorise ou non une fenêtre détachée à prendre le focus (pour taper du texte dedans).
#[tauri::command]
fn fenetre_focusable(fenetre: tauri::WebviewWindow, focusable: bool) -> Result<(), String> {
    fenetre.set_focusable(focusable).map_err(|e| e.to_string())
}

/// Les actions que le jeu accepte (liste blanche du jeu), ou celles de la démo.
#[tauri::command]
fn actions_jeu(p: Etat) -> Vec<telemetrie::ActionJeu> {
    liste_actions(&p)
}

fn liste_actions(p: &Partage) -> Vec<telemetrie::ActionJeu> {
    if p.demo.load(Ordering::Relaxed) {
        return telemetrie::demo::actions();
    }
    p.tele
        .lock()
        .unwrap()
        .as_ref()
        .and_then(telemetrie::actions_disponibles)
        .unwrap_or_default()
}

/// Envoie UNE action au jeu, sur un appui du joueur (bouton). Jamais appelée par un minuteur ni
/// par un changement d'état (licence du SDK). Une même action au plus toutes les 200 ms.
#[tauri::command]
async fn declencher_action(
    p: Etat<'_>,
    nom: String,
    maintien_ms: Option<u32>,
) -> Result<&'static str, String> {
    envoyer_action(&p, nom, maintien_ms, "pc").await
}

/// Temps laissé au vaisseau pour réagir à une action avant de noter ce qui a changé (une porte ou un
/// train mettent quelques secondes).
const DELAI_EFFET: Duration = Duration::from_secs(5);

/// Les états du vaisseau que la télémétrie transmet et qu'une action peut changer.
fn etats_commandes(e: &etat::EtatDirect) -> serde_json::Map<String, serde_json::Value> {
    let v = e.vaisseau.as_ref();
    let portes = v.and_then(|v| v.portes.as_ref());
    let energie = v.and_then(|v| v.energie.as_ref());
    let vol = e.vol.as_ref();
    let serde_json::Value::Object(m) = serde_json::json!({
        "feux": v.map(|v| v.lumieres),
        "portes_ouvertes": portes.map(|p| p.ouvertes),
        "portes_verrouillees": portes.map(|p| p.verrouillees),
        "mode": v.and_then(|v| v.mode_maitre),
        "centrales": energie.map(|e| e.centrales),
        "moteurs": energie.map(|e| e.moteurs),
        "armes": energie.map(|e| e.armes),
        "boucliers": energie.map(|e| e.generateurs_boucliers),
        "train": vol.and_then(|v| v.train),
        "decouple": vol.map(|v| v.decouple),
    }) else {
        unreachable!("objet JSON")
    };
    m
}

/// Ce qui a changé entre deux relevés : `{"decouple": true}` donne la nouvelle valeur.
fn effets(
    avant: &serde_json::Map<String, serde_json::Value>,
    apres: serde_json::Map<String, serde_json::Value>,
) -> serde_json::Map<String, serde_json::Value> {
    apres
        .into_iter()
        .filter(|(cle, v)| avant.get(cle) != Some(v))
        .collect()
}

/// Le seul chemin vers `TriggerGameAction`, pour le PC comme pour le téléphone (`depuis`).
async fn envoyer_action(
    p: &Arc<Partage>,
    nom: String,
    maintien_ms: Option<u32>,
    depuis: &str,
) -> Result<&'static str, String> {
    {
        let mut dernieres = p.derniere_action.lock().unwrap();
        let maintenant = Instant::now();
        if dernieres
            .get(&nom)
            .is_some_and(|t| maintenant.duration_since(*t) < Duration::from_millis(200))
        {
            return Ok("trop_rapide");
        }
        dernieres.insert(nom.clone(), maintenant);
    }
    if p.demo.load(Ordering::Relaxed) {
        return Ok("ok");
    }
    let rx = p
        .tele
        .lock()
        .unwrap()
        .clone()
        .ok_or("télémétrie non connectée")?;
    let avant = etats_commandes(&p.etat.lock().unwrap());
    let statut = telemetrie::declencher_action(&rx, &nom, maintien_ms).await?;
    noter_action(p, avant, nom, statut, depuis.to_owned());
    Ok(statut)
}

/// Note l'action au journal, avec ce qui a changé dans le vaisseau peu après. « ok » veut seulement dire
/// que le jeu a reçu l'action : c'est `change` qui dit si elle a eu un effet visible.
fn noter_action(
    p: &Arc<Partage>,
    avant: serde_json::Map<String, serde_json::Value>,
    nom: String,
    statut: &'static str,
    depuis: String,
) {
    let ts_ms = chrono::Utc::now().timestamp_millis();
    let p = Arc::clone(p);
    tauri::async_runtime::spawn(async move {
        let mut donnees = serde_json::json!({ "action": nom, "statut": statut, "depuis": depuis });
        if statut == "ok" {
            tokio::time::sleep(DELAI_EFFET).await;
            let apres = etats_commandes(&p.etat.lock().unwrap());
            donnees["change"] = effets(&avant, apres).into();
        }
        if let Some(j) = p.journal.lock().unwrap().as_mut() {
            let _ = j.ajouter(&[journal::NouvelEvenement {
                ts_ms,
                source: "app".into(),
                genre: "action_envoyee".into(),
                version_jeu: None,
                donnees,
            }]);
        }
    });
}

/// Copie un texte dans le presse-papiers du PC, sur un clic du joueur. Fait par le moteur : les fenêtres
/// de l'app ne prennent pas le focus, et la vue web refuse de copier sans lui.
#[tauri::command]
async fn copier_texte(texte: String) -> Result<(), String> {
    copier(texte).await
}

async fn copier(texte: String) -> Result<(), String> {
    let texte: String = texte
        .chars()
        .filter(|c| !c.is_control())
        .take(200)
        .collect();
    tauri::async_runtime::spawn_blocking(move || {
        arboard::Clipboard::new().and_then(|mut c| c.set_text(texte))
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| format!("copie impossible : {e}"))
}

/// Quelle fenêtre peut appeler quelle commande de l'app. Les `capabilities` ne couvrent que les
/// greffons : sans cette règle, toutes les fenêtres auraient toutes les commandes.
/// Le HUD ne fait que lire l'état ; l'IA (payante), le réglage du HUD, ceux du jeu et le lancement
/// (programmes ouverts, sticks cachés) sont à la principale, comme l'appairage d'un téléphone et la voix.
fn commande_permise(fenetre: &str, commande: &str) -> bool {
    match fenetre {
        "principale" => true,
        hud::ETIQUETTE => commande == "etat_courant",
        _ => {
            !commande.starts_with("ia_")
                && !commande.starts_with("lancement_")
                && !commande.starts_with("telephone_")
                && !commande.starts_with("voix_")
                && !commande.starts_with("version_")
                && !commande.starts_with("souci_")
                && !commande.starts_with("reglages_")
                && !commande.ends_with("_visage")
                && !commande.ends_with("_graphismes")
                && !matches!(
                    commande,
                    "regler_hud"
                        | "regler_raccourcis"
                        | "revenir_au_jeu"
                        | "regler_boutons"
                        | "poser_sur_le_jeu"
                        | "suivre_position"
                        | "lire_position"
                        | "annoter_perte"
                        | "effacer_perte"
                        | "garder_minute"
                )
        }
    }
}

pub fn run() {
    let commandes: Box<dyn Fn(tauri::ipc::Invoke) -> bool + Send + Sync> =
        Box::new(tauri::generate_handler![
            etat_courant,
            blessure_soignee,
            lire_config,
            enregistrer_config,
            memoire::lire_preferences,
            memoire::garder_preference,
            detecter_jeu,
            inspecter_dossier_jeu,
            activer_telemetrie_user_cfg,
            enregistrer_mot_de_passe,
            derniers_evenements,
            historique_evenements,
            boite_noire::lire_pertes,
            boite_noire::lire_perte,
            boite_noire::annoter_perte,
            boite_noire::effacer_perte,
            boite_noire::garder_minute,
            stats_journal,
            importer_historique,
            ouvrir_fenetre,
            fenetre_focusable,
            actions_jeu,
            declencher_action,
            copier_texte,
            position::suivre_position,
            position::lire_position,
            controle::lire_controle,
            controle::comparer_fiches,
            ia_app::ia_etat,
            ia_app::ia_enregistrer_cle,
            ia_app::ia_enregistrer_reglages,
            ia_app::ia_demander,
            ia_app::ia_resultat_outil,
            ia_app::ia_annuler,
            traduction::noms_du_jeu,
            traduction::lire_traductions,
            traduction::installer_traduction,
            traduction::activer_traduction,
            traduction::desinstaller_traduction,
            visage::lire_visage,
            visage::enregistrer_visage,
            visage::revenir_visage,
            graphismes::lire_graphismes,
            graphismes::enregistrer_graphismes,
            graphismes::revenir_graphismes,
            graphismes::mesures_graphismes,
            graphismes::direct_graphismes,
            graphismes::garder_essai_graphismes,
            graphismes::effacer_mesures_graphismes,
            graphismes::preparer_preset_graphismes,
            etat_commandes,
            ecrire_profil_commandes,
            lire_scan,
            hologrammes_index,
            personnages,
            regler_personnage,
            generer_hologramme,
            hologramme,
            modele_stick::modele_stick_present,
            modele_stick::telecharger_modele_stick,
            modele_stick::modele_stick,
            hud::regler_hud,
            raccourcis::regler_raccourcis,
            raccourcis::revenir_au_jeu,
            boutons::regler_boutons,
            boutons::poser_sur_le_jeu,
            lancement::lancement_gremlin,
            lancement::lancement_ouvrir_gremlin,
            lancement::lancement_fermer_gremlin,
            lancement::lancement_copier_profil,
            lancement::lancement_hidhide,
            lancement::lancement_masquer,
            lancement::lancement_manettes,
            lancement::lancement_jeu,
            lancement::lancement_ouvrir_lanceur,
            versions_outils::versions_outils,
            telephone_app::telephone_etat,
            telephone_app::telephone_activer,
            telephone_app::telephone_actions,
            telephone_app::telephone_retirer,
            telephone_app::telephone_inviter,
            telephone_app::telephone_carnet,
            telephone_app::telephone_pare_feu,
            telephone_app::telephone_ouvrir_pare_feu,
            voix_app::voix_etat,
            voix_app::voix_vaisseau,
            voix_app::voix_telecharger,
            voix_app::voix_annuler_telechargement,
            voix_app::voix_supprimer,
            voix_app::voix_arreter,
            voix_app::voix_ordre,
            voix_app::voix_action,
            voix_app::voix_noter,
            voix_app::voix_touche,
            versions::version_chercher,
            versions::version_publique,
            souci::souci_contexte,
            souci::souci_oublier_panne,
            souci::souci_nettoyer,
            souci::souci_copier,
            souci::souci_enregistrer,
            reglages_fichier::reglages_enregistrer,
            reglages_fichier::reglages_ouvrir,
        ]);
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(f) = app.get_webview_window("principale") {
                let _ = f.unminimize();
                let _ = f.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        // Aucun droit donné aux fenêtres : seul `raccourcis.rs` s'en sert.
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        // Fermer la fenêtre principale quitte l'app, même si une fenêtre détachée est ouverte :
        // sinon le processus survit et single_instance empêche de rouvrir l'app.
        .on_window_event(|fenetre, evenement| {
            if fenetre.label() == "principale" && matches!(evenement, WindowEvent::Destroyed) {
                fenetre.app_handle().exit(0);
            }
            if fenetre.label() == "principale" && matches!(evenement, WindowEvent::Focused(true)) {
                raccourcis::clavier_recu(fenetre);
            }
        })
        .setup(|app| {
            let dossier_conf = app.path().app_config_dir()?;
            let dossier_app = app.path().app_data_dir()?;
            let fichier_config = dossier_conf.join("config.json");
            app.manage(memoire::Memoire::ouvrir(&dossier_conf));
            app.manage(souci::surveiller(
                &dossier_app,
                app.package_info().version.to_string(),
            ));
            let config = Config::lire(&fichier_config);
            versions::garder_avant_essai(
                &app.package_info().version.to_string(),
                &fichier_config,
                &config,
                &dossier_app,
                app.path()
                    .app_local_data_dir()
                    .ok()
                    .map(|d| d.join(r"EBWebView\Default\Local Storage\leveldb")),
            );
            let (tx, rx) = mpsc::unbounded_channel();
            let partage = Arc::new(Partage {
                config: Mutex::new(config),
                fichier_config,
                dossier_app,
                journal: Mutex::new(None),
                etat: Mutex::new(Fusion::default().etat()),
                tele: Mutex::new(None),
                demo: Default::default(),
                mesures: Default::default(),
                boite_noire: Default::default(),
                derniere_action: Mutex::new(std::collections::HashMap::new()),
                commandes: tx,
            });
            app.manage(Arc::clone(&partage));
            app.manage(Arc::new(ia_app::EtatIa::default()));
            telephone_app::installer(app)?;
            voix_app::installer(app);
            tauri::async_runtime::spawn(moteur::boucle(app.handle().clone(), partage, rx));
            Ok(())
        })
        .invoke_handler(move |appel| {
            let fenetre = appel.message.webview_ref().label();
            if !commande_permise(fenetre, appel.message.command()) {
                appel
                    .resolver
                    .reject("commande réservée à une autre fenêtre");
                return true;
            }
            commandes(appel)
        })
        .run(tauri::generate_context!())
        .expect("erreur au démarrage de Copilote SC");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn partage() -> Partage {
        let (tx, _rx) = mpsc::unbounded_channel();
        Partage {
            config: Mutex::new(Config::default()),
            fichier_config: PathBuf::from("config.json"),
            dossier_app: PathBuf::from("donnees"),
            journal: Mutex::new(None),
            etat: Mutex::new(Fusion::default().etat()),
            tele: Mutex::new(None),
            demo: Default::default(),
            mesures: Default::default(),
            boite_noire: Default::default(),
            derniere_action: Mutex::new(std::collections::HashMap::new()),
            commandes: tx,
        }
    }

    #[test]
    fn l_effet_d_une_action_est_ce_qui_a_change() {
        let releve = |decouple: bool| {
            serde_json::json!({ "decouple": decouple, "feux": true, "train": null })
                .as_object()
                .unwrap()
                .clone()
        };
        assert!(effets(&releve(false), releve(false)).is_empty());
        let e = effets(&releve(false), releve(true));
        assert_eq!(
            serde_json::Value::from(e),
            serde_json::json!({ "decouple": true })
        );
        // Hors vaisseau, tout est inconnu, rien n'est inventé.
        assert!(etats_commandes(&Fusion::default().etat())
            .values()
            .all(|v| v.is_null()));
    }

    #[test]
    fn le_hud_ne_fait_que_lire_et_l_ia_est_a_la_principale() {
        assert!(commande_permise(hud::ETIQUETTE, "etat_courant"));
        for c in [
            "ia_demander",
            "ia_enregistrer_cle",
            "enregistrer_config",
            "garder_preference",
            "ecrire_profil_commandes",
            "declencher_action",
            "copier_texte",
            "regler_hud",
            "regler_raccourcis",
            "revenir_au_jeu",
            "regler_boutons",
            "poser_sur_le_jeu",
            "lancement_masquer",
            "telephone_inviter",
            "voix_action",
            "voix_ordre",
        ] {
            assert!(!commande_permise(hud::ETIQUETTE, c), "{c}");
            assert!(commande_permise("principale", c), "{c}");
        }
        assert!(!commande_permise("f-ecran", "ia_demander"));
        assert!(!commande_permise("f-ecran", "lancement_ouvrir_gremlin"));
        assert!(!commande_permise("f-ecran", "enregistrer_visage"));
        assert!(!commande_permise("f-ecran", "effacer_perte"));
        assert!(!commande_permise("f-ecran", "enregistrer_graphismes"));
        assert!(!commande_permise("f-ecran", "telephone_inviter"));
        assert!(!commande_permise("f-ecran", "voix_action"));
        assert!(!commande_permise("f-ecran", "version_chercher"));
        assert!(!commande_permise("f-ecran", "souci_enregistrer"));
        assert!(!commande_permise("f-ecran", "reglages_ouvrir"));
        assert!(!commande_permise("f-ecran", "regler_raccourcis"));
        assert!(!commande_permise("f-ecran", "regler_boutons"));
        assert!(commande_permise("f-ecran", "fenetre_focusable"));
        assert!(commande_permise("f-panneau-actions", "declencher_action"));
    }

    /// Régression : lire la config ne doit pas se bloquer sur son propre verrou.
    #[test]
    fn lire_la_config_ne_se_bloque_pas() {
        let p = std::sync::Arc::new(partage());
        let (fin_tx, fin_rx) = std::sync::mpsc::channel();
        let p2 = Arc::clone(&p);
        std::thread::spawn(move || {
            let _ = vue_config(&p2);
            let _ = fin_tx.send(());
        });
        assert!(
            fin_rx.recv_timeout(Duration::from_secs(2)).is_ok(),
            "vue_config s'est bloquée"
        );
    }
}
