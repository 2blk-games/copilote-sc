//! Le moteur tourne en fond tant que l'app est ouverte : il lit le Game.log, reçoit la
//! télémétrie, écrit le journal et pousse `etat-direct` à l'interface.
//!
//! Budget : un réveil toutes les 250 ms (4 par seconde au plus), le Game.log lu une fois sur
//! deux, et l'interface n'est prévenue que si l'état a changé. La télémétrie arrive à 20 Hz
//! mais on ne regarde que la dernière trame à chaque réveil.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use gamelog::{LigneLue, Suiveur};
use journal::{Journal, NouvelEvenement};
use serde_json::json;
use tauri::{AppHandle, Emitter};
use telemetrie::{Apercu, EtatConnexion};
use tokio::sync::mpsc;

use crate::config::{dossier_donnees_defaut, Config};
use crate::etat::{EtatDirect, Fusion, PiecePortee};
use crate::secret;

pub const EVENEMENT_ETAT: &str = "etat-direct";
const REVEIL: Duration = Duration::from_millis(250);

/// Tours sans changement avant de générer le modèle d'une tenue : 3 s.
const TOURS_TENUE_STABLE: u32 = 12;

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
        Err(e) => eprintln!("journal indisponible dans {} : {e}", dossier.display()),
    }
}

fn ecrire(p: &Partage, lot: &[NouvelEvenement]) {
    if let Some(j) = p.journal.lock().unwrap().as_mut() {
        if let Err(e) = j.ajouter(lot) {
            eprintln!("écriture du journal : {e}");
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
    v
}

pub async fn boucle(app: AppHandle, p: Arc<Partage>, mut rx: mpsc::UnboundedReceiver<Commande>) {
    loop {
        let config = p.config.lock().unwrap().clone();
        ouvrir_journal(&p);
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

        let mut dernier_apercu: Option<Apercu> = None;
        let mut dernier_emis: Option<EtatDirect> = None;
        let mut derniere_classe = String::new();
        // La tenue vue au dernier tour, depuis combien de tours, et si son modèle a été demandé.
        let mut tenue_vue: (Option<Vec<PiecePortee>>, u32) = (None, 0);
        let mut tour: u64 = 0;
        let mut minuterie = tokio::time::interval(REVEIL);
        minuterie.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

        loop {
            tokio::select! {
                Some(Commande::Reconfigurer) = rx.recv() => break,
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
                                if fusion.deja_connu(l) {
                                    continue;
                                }
                                fusion.appliquer_ligne(l);
                                lot.push(evenement_journal(l, fusion.version()));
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
                t_demo = t;
                let trame = telemetrie::demo::trame(t, tour);
                contrat_demo.absorb(&trame);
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
                if apercu != dernier_apercu {
                    if let Some(a) = apercu.as_ref() {
                        ecrire(
                            &p,
                            &evenements_tele(dernier_apercu.as_ref(), a, fusion.version()),
                        );
                    }
                    fusion.appliquer_tele(apercu.clone());
                    dernier_apercu = apercu;
                }
            }

            let etat = fusion.etat();
            // Hologramme : à la montée dans un vaisseau sans modèle, on le génère en fond.
            let classe = etat
                .vaisseau
                .as_ref()
                .map(|v| v.classe.clone())
                .unwrap_or_default();
            if etat.mode == "live" && !classe.is_empty() && classe != derniere_classe {
                let config = p.config.lock().unwrap().clone();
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
            if tenue_vue.0 == etat.tenue {
                tenue_vue.1 = tenue_vue.1.saturating_add(1);
            } else {
                tenue_vue = (etat.tenue.clone(), 0);
            }
            if etat.mode == "live" && tenue_vue.1 == TOURS_TENUE_STABLE {
                let config = p.config.lock().unwrap().clone();
                let outils = crate::hologrammes::Outils::depuis(&config, &p.dossier_donnees());
                if let (Some(outils), Some(t)) = (outils, etat.tenue.as_ref()) {
                    crate::hologrammes::assurer_tenue(
                        outils,
                        t.iter().map(|p| p.classe.clone()).collect(),
                    );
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
    }
}
