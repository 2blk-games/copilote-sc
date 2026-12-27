//! Mode démo : une partie simulée qui tourne en boucle (3 min 20), pour essayer l'app sans le jeu.
//! Les trames ont exactement la forme de la vraie télémétrie, donc tout le reste de l'app
//! (aperçu, journal, écrans) fonctionne comme en direct.
//!
//! Déroulé : 0-30 s à pied à Lorville ; 30-125 s aux commandes d'un Hermes (préparation, décollage à 37 s,
//! saut quantum vers ArcCorp, combat avec missile à 75 s, minage de 86 à 94 s, descente dès 96 s, posé à
//! 120 s) ; 125-150 s à pied à Area18, mission rendue ;
//! 150-180 s au volant d'un ROC sur Daymar, sans bloc véhicule, comme le vrai jeu ; 180-200 s à pied sur Daymar, oxygène en baisse.

use sc_telemetry_proto::v1::{
    vehicle_annunciator::AnnunciatorState as V, ActorContract, ActorCrewRole, ActorEnvironment,
    ActorFrame, ActorLocation, ActorLocomotionState, ActorOperatorMode, ActorState, ActorVitals,
    Availability, ContractDetails, ContractObjective, Countermeasures, FrameHeader, GameDebugInfo,
    GameFrame, GameState, Gauge, LocationName, QuantumTravelState, TelemetryStreamResponse,
    VehicleAnnunciator, VehicleComponentDeploymentState, VehicleDoorState, VehicleFlight,
    VehicleFlightInstruments, VehicleFlightSettings, VehicleFlightState, VehicleFrame,
    VehicleMasterMode, VehicleMasterModeState, VehiclePowerState, VehicleQuantumTravel,
    VehicleShields, VehicleState, VehicleThrusterBoost, VideoMemory, WeaponState, WeaponsFrame,
};

use crate::ActionJeu;

pub const DUREE_S: f64 = 200.0;
/// Durée inventée de la réserve d'air de la partie simulée, en secondes.
pub const RESERVE_S: u32 = 740;
/// Le vaisseau est posé, le joueur en descend.
const ARRIVEE: f64 = 125.0;
/// Hauteur que le vaisseau simulé lit une fois posé, comme en jeu : elle n'est pas prise sous le train.
const REPOS_M: f32 = 4.5;

/// La descente simulée : hauteur sous le train et vitesse vers le bas.
fn descente(t: f64) -> (f32, f32) {
    let vers = |de: f32, a: f32, debut: f64, fin: f64| {
        (
            de + (a - de) * lisse(t, debut, fin),
            (de - a) / (fin - debut) as f32,
        )
    };
    match t {
        t if t < 107.0 => vers(96.0, 30.0, 96.0, 107.0),
        t if t < 115.0 => vers(30.0, 6.0, 107.0, 115.0),
        t if t < 120.0 => vers(6.0, 0.0, 115.0, 120.0),
        _ => (0.0, 0.0),
    }
}

fn nom(n: &str) -> LocationName {
    LocationName {
        id: n.to_lowercase().replace(' ', "_"),
        display_name: n.to_owned(),
    }
}

fn jauge(courant: f32, max: f32) -> Option<Gauge> {
    Some(Gauge {
        current: courant,
        max,
    })
}

fn lisse(t: f64, debut: f64, fin: f64) -> f32 {
    ((t - debut) / (fin - debut)).clamp(0.0, 1.0) as f32
}

/// La trame simulée à l'instant `t` (secondes depuis le début de la démo).
pub fn trame(t: f64, sequence: u64) -> TelemetryStreamResponse {
    let t = t.rem_euclid(DUREE_S);
    let aux_commandes = (30.0..ARRIVEE).contains(&t);
    let arrive = t >= ARRIVEE;
    let combat = (70.0..85.0).contains(&t);
    let missile = (74.0..78.0).contains(&t);
    let minage = (86.0..94.0).contains(&t);
    let daymar = t >= 150.0;
    let roc = (150.0..180.0).contains(&t);
    let assis = aux_commandes || roc;

    let mut lieu = if daymar {
        vec!["Stanton", "Crusader", "Daymar"]
    } else if arrive {
        vec!["Stanton", "ArcCorp", "Area18"]
    } else if t < 45.0 {
        vec!["Stanton", "Hurston", "Lorville"]
    } else if t < 60.0 {
        vec!["Stanton", "Hurston"]
    } else {
        vec!["Stanton", "ArcCorp"]
    };
    if aux_commandes && (45.0..60.0).contains(&t) {
        lieu.truncate(2);
    }
    let juridiction = if daymar {
        "Crusader Industries"
    } else if arrive || t >= 60.0 {
        "ArcCorp"
    } else {
        "Hurston Dynamics"
    };
    let armistice = !(38.0..115.0).contains(&t) && !daymar;
    let solde = if t >= 130.0 { 1_284_500 } else { 1_250_000 } - if t >= 20.0 { 2_400 } else { 0 };

    let suivi = t < 130.0;
    let contrat = suivi.then(|| ActorContract {
        revision: if t < 60.0 { 1 } else { 2 },
        details: Some(ContractDetails {
            contract_id: "demo_livraison".into(),
            title: "Livraison : composants médicaux".into(),
            giver_name: "Covalex Shipping".into(),
            current_objective: Some(ContractObjective {
                text: if t < 60.0 {
                    "Récupérer 4 caisses à Lorville".into()
                } else {
                    "Livrer 4 caisses à Area18".into()
                },
            }),
            objectives_completed: if t < 60.0 { 0 } else { 1 },
            objectives_total: 2,
            ends_at_unix_ms: None,
        }),
    });

    let acteur = ActorFrame {
        vitals: Some(ActorVitals {
            health: jauge(if combat { 82.0 } else { 100.0 }, 100.0),
            oxygen: jauge(
                if t >= 180.0 {
                    100.0 - (t as f32 - 180.0) * 2.0
                } else if assis {
                    100.0
                } else {
                    96.0
                },
                100.0,
            ),
            hunger: jauge(78.0 - (t as f32) * 0.05, 100.0),
            thirst: jauge(64.0 - (t as f32) * 0.08, 100.0),
            body_temperature: jauge(37.0, 42.0),
            heart_rate: if combat { 128.0 } else { 74.0 },
            gravity: if aux_commandes && (45.0..60.0).contains(&t) {
                0.0
            } else {
                1.0
            },
            pressure: 1.0,
            intoxication_level: 0,
        }),
        state: Some(ActorState {
            locomotion: if assis {
                ActorLocomotionState::Seated
            } else {
                ActorLocomotionState::OnFoot
            } as i32,
            crew_role: if assis {
                ActorCrewRole::Pilot as i32
            } else {
                0
            },
            seat_name: if roc {
                "GRIN_ROC_Seat_Driver_200000000001".into()
            } else if aux_commandes {
                "Pilote".into()
            } else {
                String::new()
            },
            uec_balance: solde,
            operator_mode: assis.then_some(if combat {
                ActorOperatorMode::Combat as i32
            } else if minage || (roc && t >= 158.0) {
                ActorOperatorMode::Mining as i32
            } else {
                ActorOperatorMode::Flight as i32
            }),
            location: Some(ActorLocation {
                hierarchy: lieu.into_iter().map(nom).collect(),
                jurisdiction: Some(nom(juridiction)),
                armistice_zone: armistice,
            }),
            tracked_contract: contrat,
            crime_stat: 0,
            player_name: "Pilote démo".into(),
        }),
        environment: Some(ActorEnvironment {
            external_temperature: if daymar {
                -12.0
            } else if arrive {
                12.0
            } else {
                31.0
            },
            ambient_radiation_rate: 0.1,
            breathable_atmosphere: !aux_commandes && !daymar,
        }),
    };

    let vehicule = aux_commandes.then(|| {
        let qt = (45.0..60.0).contains(&t);
        let alignement = (40.0..45.0).contains(&t);
        let descend = t >= 96.0;
        let (sous_train, chute) = descente(t);
        let vitesse = if qt {
            0.0
        } else if descend {
            chute
        } else if t < 40.0 {
            lisse(t, 37.0, 40.0) * 120.0
        } else {
            220.0 + 30.0 * ((t * 0.7).sin() as f32)
        };
        let faces = if combat {
            vec![0.4 + 0.3 * lisse(t, 80.0, 85.0), 0.85, 0.55, 0.9]
        } else {
            vec![1.0, 1.0, 1.0, 1.0]
        };
        let ann = |majeur: bool| if majeur { V::MajorFlashing } else { V::Nominal } as i32;
        VehicleFrame {
            state: Some(VehicleState {
                name: "RSI Hermes".into(),
                class_name: "RSI_Hermes".into(),
                manufacturer: "Roberts Space Industries".into(),
                r#type: 1,
                lights_enabled: true,
                doors: Some(VehicleDoorState {
                    open_state: if t < 34.0 { 1 } else { 2 },
                    lock_state: if t < 34.0 { 1 } else { 2 },
                }),
                annunciators: Some(VehicleAnnunciator {
                    pwr: ann(false),
                    wpn: ann(false),
                    // Touché au moteur en fin de combat, réparé avant l'arrivée.
                    thr: if (79.0..90.0).contains(&t) {
                        V::MinorOn as i32
                    } else {
                        ann(false)
                    },
                    shld: if combat {
                        V::MinorOn as i32
                    } else {
                        ann(false)
                    },
                    cool: ann((80.0..88.0).contains(&t)),
                    qdrv: ann(false),
                    radr: ann(false),
                    prox: ann(false),
                    hit: ann((76.0..80.0).contains(&t)),
                    misl: ann(missile),
                }),
                flight: Some(VehicleFlight {
                    state: Some(VehicleFlightState {
                        is_landed: !(37.0..120.0).contains(&t),
                        gear: Some(if !(40.0..105.0).contains(&t) {
                            VehicleComponentDeploymentState::Deployed
                        } else if t >= 103.0 {
                            VehicleComponentDeploymentState::Deploying
                        } else {
                            VehicleComponentDeploymentState::Retracted
                        } as i32),
                        vtol: None,
                        transformation: None,
                    }),
                    settings: Some(VehicleFlightSettings {
                        ifcs_coupled: Some(Availability {
                            enabled: true,
                            active: true,
                        }),
                        ifcs_cruise_mode: Some(Availability {
                            enabled: true,
                            active: false,
                        }),
                        ..Default::default()
                    }),
                    instruments: Some(VehicleFlightInstruments {
                        speed: vitesse,
                        hydrogen_fuel: if t < 32.0 {
                            // Moteurs coupés, le jeu ne donne pas le réservoir.
                            0.0
                        } else {
                            0.92 - lisse(t, 37.0, 95.0) * 0.2
                        },
                        quantum_fuel: Some(if t < 60.0 {
                            0.98 - lisse(t, 45.0, 60.0) * 0.3
                        } else {
                            0.68
                        }),
                        g_meter: Some(Gauge {
                            current: if combat { 3.4 } else { 1.0 },
                            max: if t > 70.0 { 5.1 } else { 1.8 },
                        }),
                        boost: Some(VehicleThrusterBoost {
                            engaged: missile,
                            output: 0.0,
                            reserves: if missile { 0.4 } else { 1.0 },
                            critical: false,
                        }),
                        altitude: if descend {
                            Some(sous_train + 120.0)
                        } else {
                            (t < 45.0).then(|| lisse(t, 37.0, 44.0) * 18_000.0)
                        },
                        radar_altitude: if descend {
                            REPOS_M + sous_train
                        } else if t < 45.0 {
                            REPOS_M + lisse(t, 37.0, 44.0) * 17_500.0
                        } else {
                            0.0
                        },
                        vertical_speed_indicator: if descend {
                            -chute
                        } else if (37.0..44.0).contains(&t) {
                            85.0
                        } else {
                            0.0
                        },
                        atmospheric_density: 0.0,
                        heading: ((t * 6.0) % 360.0) as f32,
                    }),
                }),
                power: Some(VehiclePowerState {
                    powerplants: true,
                    engines: t >= 32.0,
                    weapons: t >= 65.0,
                    coolers: true,
                    life_support: true,
                    gravity_generators: true,
                    sensors: true,
                    shield_generators: t >= 35.0,
                    shield_emitters: t >= 35.0,
                }),
                shields: Some(VehicleShields {
                    level: faces.iter().sum::<f32>() / 4.0,
                    faces,
                }),
                health: Some(if t >= 77.0 { 0.86 } else { 1.0 }),
                master_mode: Some(VehicleMasterModeState {
                    mode: if t >= 65.0 {
                        VehicleMasterMode::Scm
                    } else {
                        VehicleMasterMode::Navigation
                    } as i32,
                    spooled: true,
                }),
                quantum_travel: Some(VehicleQuantumTravel {
                    state: if qt {
                        QuantumTravelState::Traveling
                    } else if alignement {
                        QuantumTravelState::Aligning
                    } else if (60.0..70.0).contains(&t) {
                        QuantumTravelState::Cooldown
                    } else {
                        QuantumTravelState::Idle
                    } as i32,
                    spool_ratio: if alignement {
                        lisse(t, 40.0, 45.0)
                    } else {
                        0.0
                    },
                    calibration_ratio: if alignement {
                        lisse(t, 40.0, 45.0)
                    } else {
                        0.0
                    },
                    destination: (alignement || qt).then(|| nom("ArcCorp")),
                    eta_seconds: qt.then_some((60.0 - t) as f32),
                    remaining_distance_m: qt.then_some((60.0 - t) * 2_600_000.0),
                }),
            }),
        }
    });

    TelemetryStreamResponse {
        header: Some(FrameHeader {
            sequence,
            ..Default::default()
        }),
        vehicle: vehicule,
        weapons: (65.0..86.0).contains(&t).then(|| WeaponsFrame {
            preset_index: 0,
            preset_name: "Toutes les armes".into(),
            weapons: [
                "CF-337 Panther",
                "CF-337 Panther",
                "M6A Cannon",
                "M6A Cannon",
            ]
            .iter()
            .enumerate()
            .map(|(i, n)| WeaponState {
                name: (*n).into(),
                is_powered: true,
                ready_to_fire: !(i == 3 && (78.0..82.0).contains(&t)),
                contained_in_preset: true,
            })
            .collect(),
            countermeasures: vec![
                Countermeasures {
                    r#type: 1,
                    amount: if t > 80.0 { 14 } else { 16 },
                },
                Countermeasures {
                    r#type: 2,
                    amount: 8,
                },
            ],
            ..Default::default()
        }),
        events: None,
        actor: Some(acteur),
        force_feedback: None,
        turret: None,
        game: Some(GameFrame {
            state: GameState::InGame as i32,
            menu_open: false,
            debug: Some(performances(t)),
            ..Default::default()
        }),
    }
}

/// Un PC simulé, tenu par son processeur : les mesures ondulent autour de 70 images par seconde.
fn performances(t: f64) -> GameDebugInfo {
    let image_ms = 14.2 + 1.6 * (t / 9.0).sin() as f32;
    GameDebugInfo {
        fps: 1000.0 / image_ms,
        frame_time_ms: image_ms,
        main_thread_ms: image_ms - 0.6,
        render_thread_ms: 8.1,
        gpu_ms: Some(9.3),
        vram: Some(VideoMemory {
            used_mb: 7600,
            budget_mb: 11_100,
        }),
        ..Default::default()
    }
}

/// Quelques actions, comme le jeu en propose, pour essayer les boutons en démo : celles des
/// commandes rapides de l'écran Vol en font partie. Seulement des actions que le jeu accepte
/// vraiment (donnees/patchs/5.0.0/actions-telemetrie.json, vérifié par app/tests/raccourcis.test.ts).
pub fn actions() -> Vec<ActionJeu> {
    [
        ("v_lights", "Vaisseau"),
        ("v_toggle_landing_system", "Vaisseau"),
        ("v_set_quantum_mode", "Vaisseau"),
        ("v_master_mode_cycle", "Vaisseau"),
        ("v_ifcs_speed_limiter_toggle", "Vol"),
        ("v_ifcs_vector_decoupling_toggle", "Vol"),
        ("v_vtol_toggle", "Vol"),
        ("v_flightready", "Vaisseau"),
        ("v_toggle_all_doors", "Portes"),
        ("v_toggle_all_doorlocks", "Portes"),
        ("v_lock_all_doors", "Portes"),
        ("v_unlock_all_doors", "Portes"),
        ("v_power_toggle", "Énergie"),
        ("v_power_toggle_thrusters", "Énergie"),
        ("v_power_toggle_shields", "Énergie"),
        ("v_power_toggle_weapons", "Énergie"),
        ("v_set_mining_mode", "Vaisseau"),
        ("v_open_all_doors", "Portes"),
        ("v_close_all_doors", "Portes"),
        ("v_invoke_ping", "Scan"),
        ("v_starmap", "Vaisseau"),
        ("mobiglas", "Personnage"),
        ("toggleEquipHelmet", "Personnage"),
    ]
    .into_iter()
    .map(|(n, c)| ActionJeu {
        nom: n.into(),
        categorie: c.into(),
        maintien: n == "v_invoke_ping",
    })
    .collect()
}

/// Transactions simulées du Game.log : achat de cargaison à 35 s, vente à 130 s.
/// Rend la ligne quand `t` vient de passer l'instant (entre deux réveils du moteur).
pub fn commerce(avant: f64, maintenant: f64) -> Option<(bool, f64)> {
    let (a, m) = (avant.rem_euclid(DUREE_S), maintenant.rem_euclid(DUREE_S));
    let passe = |x: f64| {
        if a <= m {
            a < x && x <= m
        } else {
            a < x || x <= m
        }
    };
    if passe(35.0) {
        Some((true, 96.0))
    } else if passe(130.0) {
        Some((false, 96.0))
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Apercu;
    use sc_telemetry_client::ContractLatch;

    fn apercu(t: f64) -> Apercu {
        let f = trame(t, 1);
        let mut c = ContractLatch::default();
        c.absorb(&f);
        Apercu::depuis_trame(&f, &c)
    }

    #[test]
    fn le_scenario_passe_par_toutes_les_situations() {
        let a = apercu(10.0);
        assert_eq!(a.contexte, Some("pied"));
        assert!(a.pied.as_ref().unwrap().sante == Some(1.0));
        assert!(a.vaisseau.is_none());
        assert_eq!(a.mission.as_ref().unwrap().total, 2);

        let a = apercu(50.0);
        assert_eq!(a.contexte, Some("pilote"));
        assert_eq!(a.quantum.as_ref().unwrap().etat, "voyage");
        assert_eq!(a.quantum.as_ref().unwrap().eta_s, Some(10));
        assert_eq!(a.vaisseau.as_ref().unwrap().nom, "RSI Hermes");

        let a = apercu(75.0);
        assert_eq!(a.alarmes.as_ref().unwrap().misl, "majeur");
        assert_eq!(
            a.vaisseau
                .as_ref()
                .unwrap()
                .boucliers
                .as_ref()
                .unwrap()
                .faces
                .len(),
            4
        );
        assert_eq!(a.vaisseau.as_ref().unwrap().mode_maitre, Some("scm"));

        let a = apercu(165.0);
        assert_eq!(a.contexte, Some("pilote"));
        assert_eq!(a.operateur, Some("minage"));
        assert!(a.vaisseau.is_none(), "le jeu n'envoie pas le ROC");
        let roc = a.vehicule_sol.unwrap();
        assert_eq!(roc.nom.as_deref(), Some("Greycat ROC"));
        assert!(roc.minage && roc.conduite);
        assert!(
            apercu(50.0).vehicule_sol.is_none(),
            "un vaisseau n'est pas au sol"
        );
        assert!(apercu(190.0).vehicule_sol.is_none());

        let a = apercu(140.0);
        assert_eq!(a.contexte, Some("pied"));
        assert!(a.mission.is_none());
        assert_eq!(
            a.lieu.unwrap().chemin.last().map(String::as_str),
            Some("Area18")
        );
        assert!(apercu(140.0).solde > apercu(10.0).solde);
    }

    #[test]
    fn la_demo_se_pose_en_douceur() {
        let mut s = crate::SuiviSol::default();
        let poses: Vec<_> = (0..(DUREE_S * 20.0) as i64)
            .filter_map(|k| {
                s.absorber(&trame(k as f64 / 20.0, 1), k * 50);
                s.prendre_pose()
            })
            .collect();
        assert_eq!(poses.len(), 1);
        assert_eq!((poses[0].descente_ms, poses[0].rebonds), (1.2, 0));
        assert_eq!(poses[0].repos_m, Some(REPOS_M));
    }

    #[test]
    fn deux_trames_proches_donnent_le_meme_apercu_a_pied() {
        // Pas de redessin inutile tant que rien de visible ne change.
        assert_eq!(apercu(12.0).pied, apercu(12.05).pied);
    }
}
