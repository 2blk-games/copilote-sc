//! Le moteur tourne en fond tant que l'app est ouverte : il lit le Game.log, reçoit la
//! télémétrie, écrit le journal et pousse `etat-direct` à l'interface.
//!
//! Budget : un réveil toutes les 250 ms (4 par seconde au plus), le Game.log lu une fois sur
//! deux, et l'interface n'est prévenue que si l'état a changé. La télémétrie arrive à 20 Hz
//! mais on ne regarde que la dernière trame à chaque réveil ; seul [`SuiviSol`] les lit toutes, dans
//! sa propre tâche, parce qu'un posé se joue en moins de 250 ms.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use gamelog::{LigneLue, Suiveur};
use journal::{Journal, NouvelEvenement};
use serde_json::json;
use tauri::{AppHandle, Emitter};
use telemetrie::{Apercu, EtatConnexion, Mesure, Pose, SuiviAutonomie, SuiviSol};
use tokio::sync::mpsc;

use crate::boite_noire::{self, BoiteNoire, Perte};
use crate::config::{dossier_donnees_defaut, Config};
use crate::controle::{self, Preuves};
use crate::etat::{EtatDirect, Fusion};
use crate::graphismes::{self, Releveur};
use crate::secret;

pub const EVENEMENT_ETAT: &str = "etat-direct";
/// Un film de la dernière minute vient d'être gardé.
const EVENEMENT_PERTE: &str = "perte-gardee";
const REVEIL: Duration = Duration::from_millis(250);

/// Tours sans changement avant de générer le modèle d'une tenue : 3 s.
const TOURS_TENUE_STABLE: u32 = 12;
/// Puis on regarde toutes les 30 s si le joueur a réenregistré son personnage dans l'éditeur du jeu.
const TOURS_PERSONNAGE: u32 = 120;

/// La tenue de la partie simulée : une armure moyenne avec un casque léger.
fn tenue_demo(fusion: &mut Fusion) {
    for (emplacement, classe) in [
        ("combinaison", "rsi_odyssey_undersuit_01_01_01"),
        ("casque", "outlaw_legacy_armor_light_helmet_01_04_04"),
        ("torse", "cds_combat_medium_core_04_01_01"),
        ("bras", "cds_combat_medium_arms_04_01_01"),
        ("jambes", "cds_combat_medium_legs_04_01_01"),
        ("sac", "cds_combat_medium_backpack_02_01_01"),
    ] {
        fusion.appliquer_log(&gamelog::Evenement::ArmurePortee {
            emplacement,
            classe: classe.into(),
            objet: classe.into(),
        });
    }
}

pub enum Commande {
    /// La config a changé : on relance les connecteurs.
    Reconfigurer,
    /// Le joueur dit que cette partie du corps est soignée.
    Soignee(String),
}

pub struct Partage {
    pub config: Mutex<Config>,
    pub fichier_config: PathBuf,
    pub dossier_app: PathBuf,
    pub journal: Mutex<Option<Journal>>,
    pub etat: Mutex<EtatDirect>,
    /// Canaux de la télémétrie en cours (pour envoyer une action), `None` sans connexion ou en démo.
    pub tele: Mutex<Option<telemetrie::Receivers>>,
    /// Mode démo actif (les actions sont simulées).
    pub demo: std::sync::atomic::AtomicBool,
    /// Performances du jeu, seconde par seconde, sur les dernières minutes.
    pub mesures: Mutex<Releveur>,
    /// Les deux dernières minutes de la partie, pour revoir une perte.
    pub boite_noire: Mutex<BoiteNoire>,
    /// Heure du dernier envoi de chaque action (limite de 200 ms).
    pub derniere_action: Mutex<std::collections::HashMap<String, std::time::Instant>>,
    pub commandes: mpsc::UnboundedSender<Commande>,
}

impl Partage {
    pub fn dossier_donnees(&self) -> PathBuf {
        let c = self.config.lock().unwrap();
        c.dossier_donnees
            .clone()
            .unwrap_or_else(|| dossier_donnees_defaut(&self.dossier_app))
    }
}

pub fn evenement_journal(l: &LigneLue, version: Option<&str>) -> NouvelEvenement {
    let mut donnees = serde_json::to_value(&l.evenement).unwrap_or_default();
    if let Some(o) = donnees.as_object_mut() {
        o.remove("type");
    }
    NouvelEvenement {
        ts_ms: l.ts_ms,
        source: "gamelog".into(),
        genre: l.regle.into(),
        version_jeu: version.map(str::to_owned),
        donnees,
    }
}

fn ouvrir_journal(p: &Partage) {
    let dossier = p.dossier_donnees();
    let journal = std::fs::create_dir_all(&dossier)
        .map_err(|e| e.to_string())
        .and_then(|_| Journal::ouvrir(&dossier.join("journal.sqlite")).map_err(|e| e.to_string()));
    match journal {
        Ok(j) => *p.journal.lock().unwrap() = Some(j),
        Err(e) => crate::signaler!("journal indisponible dans {} : {e}", dossier.display()),
    }
}

fn ecrire(p: &Partage, lot: &[NouvelEvenement]) {
    if let Some(j) = p.journal.lock().unwrap().as_mut() {
        if let Err(e) = j.ajouter(lot) {
            crate::signaler!("écriture du journal : {e}");
        }
    }
}

/// Complète les preuves de la version en cours ; n'écrit que si l'une d'elles est nouvelle.
fn noter_preuves(
    p: &Partage,
    preuves: &mut Option<(String, Preuves)>,
    build: Option<&str>,
    apercu: Option<&Apercu>,
    actions: Option<Vec<telemetrie::ActionJeu>>,
) {
    let Some(build) = build else { return };
    let j = p.journal.lock().unwrap();
    let Some(j) = j.as_ref() else { return };
    if preuves.as_ref().is_none_or(|(v, _)| v != build) {
        *preuves = Some((build.to_owned(), controle::lire_preuves(j, build)));
    }
    let Some((_, connues)) = preuves.as_mut() else {
        return;
    };
    let mut neuves = connues.clone();
    neuves.connectee = true;
    if let Some(a) = apercu {
        neuves.noter(a, maintenant_ms());
    }
    if let Some(liste) = actions.filter(|l| !l.is_empty()) {
        neuves.actions = Some(liste.into_iter().map(|a| a.nom).collect());
    }
    if neuves != *connues {
        controle::garder_preuves(j, build, &neuves);
        *connues = neuves;
    }
}

/// Durées, en secondes, des dernières sorties allées au bout de la réserve d'air.
const META_SORTIES: &str = "autonomie:sorties";

fn lire_sorties(p: &Partage) -> Vec<u32> {
    p.journal
        .lock()
        .unwrap()
        .as_ref()
        .and_then(|j| j.meta(META_SORTIES).ok().flatten())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

fn garder_sorties(p: &Partage, sorties: &[u32]) {
    if let Some(j) = p.journal.lock().unwrap().as_ref() {
        if let Err(e) = j.ecrire_meta(META_SORTIES, &json!(sorties).to_string()) {
            crate::signaler!("durée de la réserve d'air : {e}");
        }
    }
}

fn maintenant_ms() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

/// Événements tirés de la télémétrie, peu nombreux : changement de solde, de lieu, de mission suivie.
fn evenements_tele(
    avant: Option<&Apercu>,
    apres: &Apercu,
    version: Option<&str>,
) -> Vec<NouvelEvenement> {
    let ev = |genre: &str, donnees| NouvelEvenement {
        ts_ms: maintenant_ms(),
        source: "telemetrie".into(),
        genre: genre.into(),
        version_jeu: version.map(str::to_owned),
        donnees,
    };
    let mut v = Vec::new();
    if !apres.en_jeu {
        return v;
    }
    // Pendant le chargement, la trame porte déjà le solde et le lieu sans être « en jeu » : comparer
    // avec elle ferait passer la première trame jouée pour du déjà-vu, et rien ne serait noté.
    let avant = avant.filter(|a| a.en_jeu);
    let avant_solde = avant.and_then(|a| a.solde);
    if let (Some(s), true) = (apres.solde, apres.solde != avant_solde) {
        v.push(ev(
            "solde",
            json!({ "aUEC": s, "ecart": avant_solde.map(|a| s - a) }),
        ));
    }
    let chemin = |a: Option<&Apercu>| a.and_then(|a| a.lieu.as_ref()).map(|l| l.chemin.clone());
    if let Some(c) =
        chemin(Some(apres)).filter(|c| Some(c) != chemin(avant).as_ref() && !c.is_empty())
    {
        v.push(ev("lieu", json!({ "chemin": c })));
    }
    let titre = |a: Option<&Apercu>| a.and_then(|a| a.mission.as_ref()).map(|m| m.titre.clone());
    if titre(Some(apres)) != titre(avant) {
        v.push(ev("mission_suivie", json!({ "titre": titre(Some(apres)) })));
    }
    // Le siège tel que le jeu l'envoie : la preuve qu'un véhicule au sol est bien reconnu, ou ce qui manque.
    let sol = |a: Option<&Apercu>| a.and_then(|a| a.vehicule_sol.clone());
    if let Some(s) = sol(Some(apres)).filter(|s| Some(s) != sol(avant).as_ref()) {
        v.push(ev(
            "vehicule_sol",
            json!({ "nom": s.nom, "siege": s.siege, "transmis": apres.vaisseau.is_some() }),
        ));
    }
    v
}

/// Un saut quantique vu par la télémétrie. Le Game.log n'écrit pas toujours l'arrivée.
struct Saut {
    debut_ms: i64,
    depart: Option<String>,
    destination: Option<String>,
    carburant: Option<f32>,
    vaisseau: Option<String>,
}

/// Suit le saut en cours ; rend l'événement `saut_quantique` quand le vaisseau sort du voyage.
/// Une trame sans vaisseau (chargement, mort, jeu quitté) annule le saut : on ne sait pas s'il a abouti.
fn suivre_saut(
    saut: &mut Option<Saut>,
    avant: Option<&Apercu>,
    a: &Apercu,
    ts_ms: i64,
    version: Option<&str>,
) -> Option<NouvelEvenement> {
    let Some(q) = a.quantum.as_ref().filter(|_| a.en_jeu) else {
        *saut = None;
        return None;
    };
    let carburant = a.vol.as_ref().and_then(|v| v.quantum_carburant);
    if q.etat == "voyage" {
        let s = saut.get_or_insert_with(|| Saut {
            debut_ms: ts_ms,
            depart: avant
                .and_then(|a| a.lieu.as_ref())
                .and_then(|l| l.chemin.last().cloned()),
            destination: None,
            carburant,
            vaisseau: a.vaisseau.as_ref().map(|v| v.classe.clone()),
        });
        if q.destination.is_some() {
            s.destination = q.destination.clone();
        }
        return None;
    }
    let s = saut.take()?;
    let centiemes = |x: f32| (f64::from(x) * 100.0).round() / 100.0;
    Some(NouvelEvenement {
        ts_ms,
        source: "telemetrie".into(),
        genre: "saut_quantique".into(),
        version_jeu: version.map(str::to_owned),
        donnees: json!({
            "vaisseau": s.vaisseau,
            "depart": s.depart,
            "destination": s.destination,
            "duree_s": (ts_ms - s.debut_ms) / 1000,
            "part_du_plein": s.carburant.zip(carburant).map(|(d, f)| centiemes((d - f).max(0.0))),
        }),
    })
}

/// Un tronçon passé aux commandes d'un vaisseau, pour l'historique du joueur.
struct Pilotage {
    debut_ms: i64,
    vu_ms: i64,
    classe: String,
    nom: String,
}

/// Un long vol se note par tronçons : si l'app se ferme en plein vol, on n'en perd qu'un.
const TRONCON_MS: i64 = 10 * 60_000;
/// Plus court, ce n'est pas du vol : le joueur traverse le siège.
const PILOTAGE_MIN_MS: i64 = 5_000;

/// Suit le temps passé aux commandes ; rend l'événement `pilotage` à la fin de chaque tronçon.
fn suivre_pilotage(
    en_cours: &mut Option<Pilotage>,
    a: Option<&Apercu>,
    ts_ms: i64,
    version: Option<&str>,
) -> Option<NouvelEvenement> {
    let vaisseau = a
        .filter(|a| a.en_jeu && a.contexte == Some("pilote"))
        .and_then(|a| a.vaisseau.as_ref());
    let fini = match (en_cours.as_mut(), vaisseau) {
        // Un trou dans les réveils (PC en veille) n'est pas du temps de vol.
        (Some(p), Some(v)) if p.classe == v.classe && ts_ms - p.vu_ms < 10_000 => {
            p.vu_ms = ts_ms;
            ts_ms - p.debut_ms >= TRONCON_MS
        }
        (Some(_), _) => true,
        (None, _) => false,
    };
    let clos = if fini { en_cours.take() } else { None };
    if en_cours.is_none() {
        *en_cours = vaisseau.map(|v| Pilotage {
            debut_ms: ts_ms,
            vu_ms: ts_ms,
            classe: v.classe.clone(),
            nom: v.nom.clone(),
        });
    }
    let p = clos.filter(|p| p.vu_ms - p.debut_ms >= PILOTAGE_MIN_MS)?;
    Some(NouvelEvenement {
        ts_ms: p.vu_ms,
        source: "telemetrie".into(),
        genre: "pilotage".into(),
        version_jeu: version.map(str::to_owned),
        donnees: json!({
            "vaisseau": p.classe,
            "nom": p.nom,
            "duree_s": (p.vu_ms - p.debut_ms) / 1000,
        }),
    })
}

/// Une perte pour le journal : l'historique la compte, qu'il y ait un film ou non.
fn evenement_perte(p: &Perte, version: Option<&str>) -> NouvelEvenement {
    NouvelEvenement {
        ts_ms: p.ts_ms,
        source: "telemetrie".into(),
        genre: "perte".into(),
        version_jeu: version.map(str::to_owned),
        donnees: json!({
            "quoi": p.marque,
            "vaisseau": p.vaisseau.as_ref().map(|v| &v.0),
            "nom": p.vaisseau.as_ref().map(|v| &v.1),
            "lieu": p.lieu.last(),
        }),
    }
}

/// Lit les anciennes parties (`logbackups`) que cette version ne connaît pas encore, en remontant
/// jusqu'au premier événement du journal. Une partie jouée app fermée, ou lue avec d'anciennes
/// règles, se complète ainsi toute seule. Plus loin dans le passé, c'est le bouton « importer ».
fn rattraper(p: &Partage) {
    let Some(debut) = p
        .journal
        .lock()
        .unwrap()
        .as_ref()
        .and_then(|j| j.premier_ts().ok().flatten())
    else {
        return;
    };
    if let Err(e) = importer(p, Some(debut)) {
        crate::signaler!("anciens journaux : {e}");
    }
}

#[derive(serde::Serialize)]
pub struct BilanImport {
    pub fichiers: usize,
    pub evenements: usize,
}

/// Importe les anciens journaux du jeu pas encore lus avec les règles actuelles, sans doublon.
/// `depuis` : seulement les fichiers écrits après cet instant.
pub fn importer(p: &Partage, depuis: Option<i64>) -> Result<BilanImport, String> {
    let dossier = p
        .config
        .lock()
        .unwrap()
        .dossier_jeu
        .clone()
        .ok_or("dossier du jeu non réglé")?;
    let mut fichiers: Vec<_> = std::fs::read_dir(dossier.join("logbackups"))
        .map_err(|e| e.to_string())?
        .flatten()
        .map(|e| e.path())
        .filter(|f| f.extension().is_some_and(|x| x == "log"))
        .filter(|f| depuis.is_none_or(|d| ecrit_apres(f, d)))
        .collect();
    fichiers.sort();
    let mut bilan = BilanImport {
        fichiers: 0,
        evenements: 0,
    };
    for f in fichiers {
        let cle = format!(
            "import:{}:{}",
            gamelog::VERSION_REGLES,
            f.file_name().unwrap_or_default().to_string_lossy()
        );
        let deja = p
            .journal
            .lock()
            .unwrap()
            .as_ref()
            .and_then(|j| j.meta(&cle).ok().flatten())
            .is_some();
        if deja {
            continue;
        }
        let lignes = gamelog::lire_fichier_entier(&f).map_err(|e| e.to_string())?;
        let mut fusion = Fusion::default();
        let lot: Vec<_> = lignes
            .iter()
            .filter_map(|l| {
                let garder = fusion.a_journaliser(l);
                fusion.appliquer_ligne(l);
                garder.then(|| evenement_journal(l, fusion.version()))
            })
            .collect();
        let mut j = p.journal.lock().unwrap();
        let j = j.as_mut().ok_or("journal indisponible")?;
        bilan.evenements += j.ajouter(&lot).map_err(|e| e.to_string())?;
        j.ecrire_meta(&cle, &chrono::Utc::now().to_rfc3339())
            .map_err(|e| e.to_string())?;
        bilan.fichiers += 1;
    }
    Ok(bilan)
}

/// Les hauteurs posées mesurées pendant les parties passées, par classe de vaisseau.
fn suivi_sol(p: &Partage) -> SuiviSol {
    let mut passes = p
        .journal
        .lock()
        .unwrap()
        .as_ref()
        .and_then(|j| j.derniers(300, Some("pose")).ok())
        .unwrap_or_default();
    // Le plus récent parle en dernier.
    passes.sort_by_key(|e| e.ts_ms);
    SuiviSol::avec_repos(passes.iter().filter_map(|e| {
        let d = &e.donnees;
        Some((
            d["classe"].as_str()?.to_owned(),
            d["repos_m"].as_f64()? as f32,
        ))
    }))
}

/// Un posé, pour le journal, avec le lieu où il a eu lieu.
fn evenement_pose(p: &Pose, lieu: Option<&str>, version: Option<&str>) -> NouvelEvenement {
    NouvelEvenement {
        ts_ms: p.le,
        source: "telemetrie".into(),
        genre: "pose".into(),
        version_jeu: version.map(str::to_owned),
        // Au dixième : un f32 passé tel quel s'écrirait 1.2000000476837158.
        donnees: json!({
            "vaisseau": p.nom, "classe": p.classe, "lieu": lieu, "rebonds": p.rebonds,
            "descente_ms": net(p.descente_ms), "derive_ms": net(p.derive_ms),
            "coque_perdue": net(p.coque_perdue), "repos_m": p.repos_m.map(net),
        }),
    }
}

fn net(x: f32) -> f64 {
    (f64::from(x) * 100.0).round() / 100.0
}

fn ecrit_apres(fichier: &std::path::Path, ts_ms: i64) -> bool {
    std::fs::metadata(fichier)
        .and_then(|m| m.modified())
        .is_ok_and(|t| chrono::DateTime::<chrono::Utc>::from(t).timestamp_millis() >= ts_ms)
}

pub async fn boucle(app: AppHandle, p: Arc<Partage>, mut rx: mpsc::UnboundedReceiver<Commande>) {
    loop {
        let config = p.config.lock().unwrap().clone();
        ouvrir_journal(&p);
        if !config.demo {
            let p = Arc::clone(&p);
            tauri::async_runtime::spawn_blocking(move || rattraper(&p));
        }
        let mut fusion = Fusion::default();
        let mut suiveur = config.game_log().map(|f| Suiveur::nouveau(f, true));

        // Télémétrie : mot de passe du profil du jeu, sinon celui saisi à la main.
        let mut tele = None;
        fusion.demo = config.demo;
        p.demo
            .store(config.demo, std::sync::atomic::Ordering::Relaxed);
        let debut_demo = std::time::Instant::now();
        let mut t_demo = 0.0_f64;
        let mut contrat_demo = sc_telemetry_client::ContractLatch::default();
        if config.demo {
            fusion.statut_tele = EtatConnexion::Connectee;
            fusion.actions_disponibles = true;
            tenue_demo(&mut fusion);
        } else if config.telemetrie {
            let mdp = config
                .dossier_jeu
                .as_deref()
                .and_then(telemetrie::passphrase_du_profil)
                .or_else(secret::lire);
            let mdp = mdp.and_then(|m| telemetrie::verifier_passphrase(&m).ok().flatten());
            tele = Some(telemetrie::demarrer(telemetrie::ADRESSE, mdp));
            fusion.statut_tele = EtatConnexion::Connexion;
        }
        *p.tele.lock().unwrap() = tele.as_ref().map(|(_, r)| r.clone());
        // En démo, rien ne vient des parties passées et rien n'est gardé.
        let sol = Arc::new(Mutex::new(if config.demo {
            SuiviSol::default()
        } else {
            suivi_sol(&p)
        }));
        let ecoute_sol = tele.as_ref().map(|(_, r)| {
            let (sol, mut trames) = (Arc::clone(&sol), r.frames.clone());
            tauri::async_runtime::spawn(async move {
                while trames.changed().await.is_ok() {
                    if let Some(t) = trames.borrow_and_update().as_ref() {
                        sol.lock().unwrap().absorber(t, maintenant_ms());
                    }
                }
            })
        });

        let mut dernier_apercu: Option<Apercu> = None;
        let mut saut: Option<Saut> = None;
        // La partie simulée ne mélange pas ses sorties à celles du joueur.
        let mut autonomie = (!config.sans_autonomie).then(|| {
            SuiviAutonomie::nouveau(if config.demo {
                vec![telemetrie::demo::RESERVE_S]
            } else {
                lire_sorties(&p)
            })
        });
        let mut pilotage: Option<Pilotage> = None;
        *p.boite_noire.lock().unwrap() = BoiteNoire::default();
        // Ce que la télémétrie a déjà prouvé, et pour quelle version du jeu.
        let mut preuves: Option<(String, Preuves)> = None;
        let mut dernier_emis: Option<EtatDirect> = None;
        let mut derniere_classe = String::new();
        // La tenue vue au dernier tour, depuis combien de tours, et si son modèle a été demandé.
        let mut tenue_vue: (Vec<String>, Option<String>, u32) = Default::default();
        let mut tour: u64 = 0;
        let mut minuterie = tokio::time::interval(REVEIL);
        minuterie.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

        loop {
            tokio::select! {
                Some(c) = rx.recv() => match c {
                    Commande::Reconfigurer => break,
                    Commande::Soignee(partie) => fusion.soigner(&partie),
                },
                _ = minuterie.tick() => {}
            }
            tour += 1;

            // Game.log : deux fois par seconde (ou à chaque tour tant qu'on rattrape un gros fichier).
            if let Some(s) = suiveur.as_mut() {
                if tour.is_multiple_of(2) || s.en_retard() {
                    match s.lire_nouveau() {
                        Ok(lignes) => {
                            fusion.gamelog_lu = true;
                            let mut lot = Vec::with_capacity(lignes.len());
                            for l in &lignes {
                                let garder = fusion.a_journaliser(l);
                                fusion.appliquer_ligne(l);
                                if tele.is_some() && matches!(l.evenement, gamelog::Evenement::Mort)
                                {
                                    let mut b = p.boite_noire.lock().unwrap();
                                    let perte = b.mort_du_journal(l.ts_ms, maintenant_ms());
                                    lot.extend(
                                        perte.map(|p| evenement_perte(&p, fusion.version())),
                                    );
                                }
                                if garder {
                                    lot.push(evenement_journal(l, fusion.version()));
                                }
                            }
                            ecrire(&p, &lot);
                        }
                        Err(_) => fusion.gamelog_lu = false,
                    }
                }
            }

            // Démo : une trame simulée par réveil, rien dans le journal.
            if config.demo {
                let t = debut_demo.elapsed().as_secs_f64();
                if let Some((achat, scu)) = telemetrie::demo::commerce(t_demo, t) {
                    let evenement = if achat {
                        gamelog::Evenement::AchatMarchandise {
                            boutique: "Lorville".into(),
                            total: 96.0 * 1850.0,
                            guid: String::new(),
                            quantite_scu: scu,
                            caisses: Vec::new(),
                        }
                    } else {
                        gamelog::Evenement::VenteMarchandise {
                            boutique: "Area18".into(),
                            montant: 96.0 * 2210.0,
                            guid: String::new(),
                            quantite_scu: scu,
                        }
                    };
                    fusion.appliquer_ligne(&gamelog::LigneLue {
                        ts_ms: maintenant_ms(),
                        regle: "demo",
                        evenement,
                    });
                }
                // Une blessure pendant le combat, soignée au tour suivant de la démo.
                let passe = |s: f64| {
                    let tour = |x: f64| ((x - s) / telemetrie::demo::DUREE_S).floor();
                    tour(t) > tour(t_demo)
                };
                let blessures = [
                    (82.0, "bras_gauche", 1),
                    (83.0, "torse", 2),
                    (25.0, "bras_gauche", 0),
                    (28.0, "torse", 0),
                ];
                for (s, partie, gravite) in blessures {
                    if t > s && passe(s) {
                        fusion.appliquer_ligne(&gamelog::LigneLue {
                            ts_ms: maintenant_ms(),
                            regle: "demo",
                            evenement: gamelog::Evenement::Blessure { partie, gravite },
                        });
                    }
                }
                // Toutes les trames d'un vrai jeu entre deux réveils, pour que le posé se mesure pareil.
                for k in 1..=5 {
                    let x = t_demo + (t - t_demo) * f64::from(k) / 5.0;
                    let ts = maintenant_ms() - ((t - x) * 1000.0) as i64;
                    let trame = telemetrie::demo::trame(x, tour);
                    sol.lock().unwrap().absorber(&trame, ts);
                }
                t_demo = t;
                let trame = telemetrie::demo::trame(t, tour);
                contrat_demo.absorb(&trame);
                if let Some(a) = autonomie.as_mut() {
                    a.suivre(&trame, maintenant_ms(), true);
                    fusion.autonomie = Some(a.resultat().clone());
                }
                // De quoi essayer l'écran Graphismes ; rien n'est gardé en démo.
                if tour.is_multiple_of(4) {
                    if let Some(m) = Mesure::depuis_trame(&trame) {
                        let mut r = p.mesures.lock().unwrap();
                        r.noter(maintenant_ms(), m, None);
                    }
                }
                let apercu = Some(Apercu::depuis_trame(&trame, &contrat_demo));
                if apercu != dernier_apercu {
                    fusion.appliquer_tele(apercu.clone());
                    dernier_apercu = apercu;
                }
            }

            // Télémétrie : la dernière trame seulement.
            if let Some((_, r)) = tele.as_ref() {
                fusion.statut_tele = EtatConnexion::from(&*r.status.borrow());
                fusion.actions_disponibles =
                    r.actions.borrow().as_ref().is_some_and(|a| !a.is_empty());
                let apercu = r
                    .frames
                    .borrow()
                    .as_ref()
                    .map(|t| Apercu::depuis_trame(t, &r.contract.borrow()));
                if let Some(a) = autonomie.as_mut() {
                    let trame = r.frames.borrow();
                    let trame = trame.as_ref().filter(|_| {
                        fusion.statut_tele == EtatConnexion::Connectee
                            && apercu.as_ref().is_some_and(|a| a.en_jeu)
                    });
                    if let Some(t) = trame {
                        if let Some(s) = a.suivre(t, maintenant_ms(), fusion.casque_possible()) {
                            garder_sorties(&p, s);
                        }
                        fusion.autonomie = Some(a.resultat().clone());
                    }
                }
                if apercu != dernier_apercu {
                    if let Some(a) = apercu.as_ref() {
                        let mut lot = evenements_tele(dernier_apercu.as_ref(), a, fusion.version());
                        lot.extend(suivre_saut(
                            &mut saut,
                            dernier_apercu.as_ref(),
                            a,
                            maintenant_ms(),
                            fusion.version(),
                        ));
                        ecrire(&p, &lot);
                    }
                    fusion.appliquer_tele(apercu.clone());
                    dernier_apercu = apercu;
                }
                // Boîte noire : un relevé à chaque réveil, même quand rien ne change.
                let maintenant = maintenant_ms();
                let vie = *r.life.borrow();
                let (mut lot, film) = {
                    let mut b = p.boite_noire.lock().unwrap();
                    let morte = b.mort_annoncee(
                        vie.seq,
                        vie.last == Some(sc_telemetry_client::LifeEvent::Died),
                    );
                    let pertes = b.noter(maintenant, dernier_apercu.as_ref(), morte);
                    let lot: Vec<_> = pertes
                        .iter()
                        .map(|p| evenement_perte(p, fusion.version()))
                        .collect();
                    (lot, b.film_pret(maintenant))
                };
                lot.extend(suivre_pilotage(
                    &mut pilotage,
                    dernier_apercu.as_ref(),
                    maintenant,
                    fusion.version(),
                ));
                ecrire(&p, &lot);
                if let Some(film) = film.filter(|_| !config.sans_boite_noire) {
                    let annonce = json!({ "tsMs": film.ts_ms, "genre": film.genre });
                    let ecrit = p
                        .journal
                        .lock()
                        .unwrap()
                        .as_ref()
                        .map(|j| boite_noire::ecrire_film(j, film, fusion.version()));
                    match ecrit {
                        Some(Ok(())) => drop(app.emit(EVENEMENT_PERTE, annonce)),
                        Some(Err(e)) => crate::signaler!("film de la perte : {e}"),
                        None => {}
                    }
                }
                // Le jeu envoie ses performances une fois par seconde.
                if tour.is_multiple_of(4) {
                    let mesure = r.frames.borrow().as_ref().and_then(Mesure::depuis_trame);
                    if let Some(m) = mesure {
                        graphismes::relever(
                            &p,
                            maintenant_ms(),
                            m,
                            dernier_apercu.as_ref(),
                            fusion.build(),
                        );
                    }
                }
                // Chaque seconde suffit pour le contrôle après une mise à jour du jeu.
                if tour.is_multiple_of(4) && fusion.statut_tele == EtatConnexion::Connectee {
                    let actions = telemetrie::actions_disponibles(r);
                    noter_preuves(
                        &p,
                        &mut preuves,
                        fusion.build(),
                        dernier_apercu.as_ref(),
                        actions,
                    );
                }
            }

            {
                let mut s = sol.lock().unwrap();
                fusion.approche = s.approche();
                if let Some(pose) = s.prendre_pose() {
                    if !config.demo {
                        let lieu = dernier_apercu
                            .as_ref()
                            .and_then(|a| a.lieu.as_ref()?.chemin.last());
                        let e = evenement_pose(&pose, lieu.map(String::as_str), fusion.version());
                        ecrire(&p, &[e]);
                    }
                    fusion.dernier_pose = Some(pose);
                }
            }
            let etat = fusion.etat();
            // Hologramme : à la montée dans un vaisseau sans modèle, on le génère en fond.
            let classe = etat
                .vaisseau
                .as_ref()
                .map(|v| v.classe.clone())
                .unwrap_or_default();
            if etat.mode == "live"
                && !config.modeles_sur_demande
                && !classe.is_empty()
                && classe != derniere_classe
            {
                if let Some(outils) =
                    crate::hologrammes::Outils::depuis(&config, &p.dossier_donnees())
                {
                    crate::hologrammes::assurer(
                        outils,
                        classe.clone(),
                        etat.vaisseau
                            .as_ref()
                            .map(|v| v.nom.clone())
                            .unwrap_or_default(),
                    );
                }
            }
            derniere_classe = classe;
            // Tenue : le jeu annonce les pièces une par une, on attend qu'elle ne bouge plus.
            let (pieces, choix) = {
                let c = p.config.lock().unwrap();
                (
                    crate::hologrammes::pieces_montrees(etat.tenue.as_deref(), c.visage_decouvert),
                    c.personnage.clone(),
                )
            };
            if tenue_vue.0 == pieces && tenue_vue.1 == choix {
                tenue_vue.2 = tenue_vue.2.saturating_add(1);
            } else {
                tenue_vue = (pieces, choix, 0);
            }
            // Tant que le jeu n'a rien dit de la tenue, on attend plus longtemps : elle arrive souvent juste après.
            let stable = tenue_vue.2 == TOURS_TENUE_STABLE && etat.tenue.is_some()
                || tenue_vue.2 > 0 && tenue_vue.2.is_multiple_of(TOURS_PERSONNAGE);
            if etat.mode == "live" && !config.modeles_sur_demande && stable {
                // Relue ici : le personnage se choisit sans relancer le moteur.
                let config = p.config.lock().unwrap().clone();
                if let Some(outils) =
                    crate::hologrammes::Outils::depuis(&config, &p.dossier_donnees())
                {
                    crate::hologrammes::assurer_tenue(outils, tenue_vue.0.clone());
                }
            }
            if dernier_emis.as_ref() != Some(&etat) {
                let _ = app.emit(EVENEMENT_ETAT, &etat);
                *p.etat.lock().unwrap() = etat.clone();
                dernier_emis = Some(etat);
            }
        }

        *p.tele.lock().unwrap() = None;
        if let Some((tache, _)) = tele.take() {
            tache.abort();
        }
        if let Some(tache) = ecoute_sol {
            tache.abort();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use telemetrie::{Lieu, Quantum};

    #[test]
    fn un_pose_s_ecrit_au_journal_avec_des_nombres_nets() {
        let p = Pose {
            le: 5,
            nom: "RSI Hermes".into(),
            classe: "RSI_Hermes".into(),
            descente_ms: 1.2,
            derive_ms: 0.4,
            rebonds: 1,
            coque_perdue: 0.07,
            repos_m: Some(4.5),
        };
        let e = evenement_pose(&p, Some("Lorville"), Some("5.0.0"));
        assert_eq!((e.genre.as_str(), e.ts_ms), ("pose", 5));
        assert_eq!(
            e.donnees,
            json!({"vaisseau": "RSI Hermes", "classe": "RSI_Hermes", "lieu": "Lorville", "rebonds": 1,
                "descente_ms": 1.2, "derive_ms": 0.4, "coque_perdue": 0.07, "repos_m": 4.5})
        );
    }

    fn apercu(en_jeu: bool, solde: i64, quantum: &'static str) -> Apercu {
        Apercu {
            en_jeu,
            solde: Some(solde),
            lieu: Some(Lieu {
                chemin: vec!["Stanton".into(), "New Babbage".into()],
                ..Default::default()
            }),
            quantum: Some(Quantum {
                etat: quantum,
                destination: (quantum == "voyage").then(|| "MIC-L1".into()),
                eta_s: None,
                distance_km: None,
                armement: 0.0,
                calibrage: 0.0,
            }),
            ..Default::default()
        }
    }

    #[test]
    fn la_premiere_trame_jouee_note_le_solde_et_le_lieu() {
        // Le 23 décembre, app ouverte avant le jeu : 21 minutes de partie sans solde ni lieu.
        let chargement = apercu(false, 1000, "pret");
        let genres = |v: Vec<NouvelEvenement>| v.into_iter().map(|e| e.genre).collect::<Vec<_>>();
        assert!(evenements_tele(None, &chargement, None).is_empty());
        let jeu = apercu(true, 1000, "pret");
        assert_eq!(
            genres(evenements_tele(Some(&chargement), &jeu, None)),
            ["solde", "lieu"]
        );
        assert!(evenements_tele(Some(&jeu), &jeu, None).is_empty());
        let v = evenements_tele(Some(&jeu), &apercu(true, 993, "pret"), None);
        assert_eq!(v[0].donnees, json!({ "aUEC": 993, "ecart": -7 }));
    }

    #[test]
    fn le_temps_aux_commandes_se_note_par_troncons() {
        let a = |classe: &str, contexte| Apercu {
            contexte: Some(contexte),
            vaisseau: Some(telemetrie::Vaisseau {
                nom: classe.into(),
                classe: classe.into(),
                constructeur: String::new(),
                coque: None,
                boucliers: None,
                energie: None,
                mode_maitre: None,
                lumieres: false,
                portes: None,
            }),
            ..apercu(true, 1, "pret")
        };
        let (hermes, clipper) = (a("RSI_Hermes", "pilote"), a("DRAK_Clipper", "pilote"));
        let mut p = None;
        let mut jouer = |de: i64, a: i64, x: Option<&Apercu>| {
            (de..a)
                .filter_map(|s| suivre_pilotage(&mut p, x, s * 1000, None))
                .map(|e| {
                    let d = |c: &str| e.donnees[c].clone();
                    (d("vaisseau"), d("duree_s"))
                })
                .collect::<Vec<_>>()
        };
        assert_eq!(
            jouer(0, 700, Some(&hermes)),
            [(json!("RSI_Hermes"), json!(600))]
        );
        // Changer de vaisseau ferme le tronçon ; passer trois secondes dans un siège ne compte pas.
        assert_eq!(
            jouer(700, 703, Some(&clipper)),
            [(json!("RSI_Hermes"), json!(99))]
        );
        assert!(jouer(703, 710, Some(&a("DRAK_Clipper", "tourelle"))).is_empty());
        jouer(800, 900, Some(&clipper));
        // PC en veille une heure, puis jeu fermé.
        assert_eq!(
            jouer(4500, 4520, Some(&clipper)),
            [(json!("DRAK_Clipper"), json!(99))]
        );
        assert_eq!(
            jouer(4520, 4530, None),
            [(json!("DRAK_Clipper"), json!(19))]
        );
    }

    #[test]
    fn un_saut_se_compte_sans_la_ligne_d_arrivee_du_jeu() {
        let mut saut = None;
        let (avant, voyage) = (apercu(true, 1, "alignement"), apercu(true, 1, "voyage"));
        assert!(suivre_saut(&mut saut, None, &avant, 0, None).is_none());
        assert!(suivre_saut(&mut saut, Some(&avant), &voyage, 1_000, None).is_none());
        assert!(suivre_saut(&mut saut, Some(&voyage), &voyage, 20_000, None).is_none());
        let fin = apercu(true, 1, "refroidissement");
        let e = suivre_saut(&mut saut, Some(&voyage), &fin, 30_500, None).unwrap();
        assert_eq!(e.genre, "saut_quantique");
        assert_eq!(e.donnees["duree_s"], 29);
        assert_eq!(e.donnees["depart"], "New Babbage");
        assert_eq!(e.donnees["destination"], "MIC-L1");
        assert!(suivre_saut(&mut saut, Some(&fin), &fin, 31_000, None).is_none());
        // Jeu quitté en plein saut : rien n'est compté.
        suivre_saut(&mut saut, Some(&avant), &voyage, 40_000, None);
        assert!(suivre_saut(
            &mut saut,
            Some(&voyage),
            &apercu(false, 1, "pret"),
            41_000,
            None
        )
        .is_none());
        assert!(suivre_saut(&mut saut, None, &avant, 42_000, None).is_none());
    }
}
