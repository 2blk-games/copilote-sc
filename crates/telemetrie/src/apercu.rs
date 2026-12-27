//! Réduction d'une trame de télémétrie (20 par seconde) à ce que l'app affiche.
//!
//! Les valeurs sont arrondies (pourcentages au centième, vitesses au m/s, distances au km…)
//! pour que deux trames presque identiques donnent le même aperçu : l'app ne redessine rien
//! tant que l'aperçu ne change pas. Champs vérifiés dans `types.proto` du SDK `sc-5.0.4`.

use sc_telemetry_client::ContractLatch;
use sc_telemetry_proto::v1::{
    countermeasures::CountermeasureType,
    vehicle_annunciator::AnnunciatorState,
    vehicle_door_state::{DoorLockState, DoorOpenState},
    ActorCrewRole, ActorLocomotionState, ActorOperatorMode, GameState, Gauge, QuantumTravelState,
    TelemetryStreamResponse, VehicleComponentDeploymentState, VehicleFlightInstruments,
    VehicleMasterMode, VehicleState,
};
use serde::Serialize;

use crate::vehicules_sol::{self, VehiculeSol};

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Lieu {
    /// Du plus large au plus précis : système, planète, lune, lieu.
    pub chemin: Vec<String>,
    pub juridiction: Option<String>,
    pub armistice: bool,
    pub crime_stat: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Quantum {
    /// `off`, `pret`, `alignement`, `voyage`, `refroidissement`.
    pub etat: &'static str,
    pub destination: Option<String>,
    pub eta_s: Option<u32>,
    pub distance_km: Option<u64>,
    /// Lancement du moteur quantique, de 0 à 1.
    pub armement: f32,
    /// Calibrage vers la cible, de 0 à 1.
    pub calibrage: f32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Mission {
    pub titre: String,
    pub donneur: String,
    pub objectif: Option<String>,
    pub faits: u32,
    pub total: u32,
    pub fin_le_ms: Option<i64>,
}

/// Vitaux et environnement du joueur. Les ratios vont de 0 à 1.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pied {
    pub sante: Option<f32>,
    pub oxygene: Option<f32>,
    pub faim: Option<f32>,
    pub soif: Option<f32>,
    pub temperature_c: Option<i32>,
    pub pouls_bpm: u32,
    /// 0 sobre, 1 léger, 2 ivre, 3 overdose.
    pub intoxication: i32,
    pub gravite_g: f32,
    pub exterieur_c: i32,
    pub radiation: f32,
    pub respirable: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Vol {
    pub vitesse_ms: u32,
    pub altitude_m: Option<i64>,
    /// Hauteur au-dessus du sol ; absente quand il n'y a pas de sol dessous.
    pub altitude_radar_m: Option<i64>,
    pub vitesse_verticale_ms: i32,
    pub cap: u32,
    pub g: Option<f32>,
    pub g_max: Option<f32>,
    /// Absent quand le jeu ne le donne pas : moteurs coupés, il envoie 0 même réservoir plein.
    pub hydrogene: Option<f32>,
    pub quantum_carburant: Option<f32>,
    pub boost_reserves: f32,
    pub boost_engage: bool,
    pub boost_critique: bool,
    pub atterri: bool,
    /// `rentre`, `sortie`, `sorti`, `rentree` (train d'atterrissage), absent si le véhicule n'en a pas.
    pub train: Option<&'static str>,
    pub decouple: bool,
    pub croisiere: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Boucliers {
    pub niveau: f32,
    /// Avant, arrière, gauche, droite (1, 2 ou 4 faces selon le vaisseau).
    pub faces: Vec<f32>,
}

/// Systèmes allumés ou éteints (la télémétrie ne donne pas la répartition d'énergie, seulement on/off).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Energie {
    pub centrales: bool,
    pub moteurs: bool,
    pub armes: bool,
    pub refroidissement: bool,
    pub support_vie: bool,
    pub gravite: bool,
    pub capteurs: bool,
    pub generateurs_boucliers: bool,
    pub emetteurs_boucliers: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Vaisseau {
    pub nom: String,
    /// Classe interne du jeu (ex. `RSI_Aurora_MR`) : sert à trouver le modèle 3D.
    pub classe: String,
    pub constructeur: String,
    /// Santé globale de 0 à 1, si le jeu la donne.
    pub coque: Option<f32>,
    pub boucliers: Option<Boucliers>,
    pub energie: Option<Energie>,
    /// `nav`, `scm`, `furtif`.
    pub mode_maitre: Option<&'static str>,
    pub lumieres: bool,
    pub portes: Option<Portes>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Portes {
    pub ouvertes: bool,
    pub verrouillees: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Arme {
    pub nom: String,
    pub alimentee: bool,
    pub prete: bool,
    /// Dans le groupe d'armes actif.
    pub dans_groupe: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Leurres {
    /// `leurre` (fusées contre l'infrarouge) ou `brouillage` (contre le radar).
    pub genre: &'static str,
    pub quantite: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Armes {
    pub groupe: String,
    pub liste: Vec<Arme>,
    pub leurres: Vec<Leurres>,
}

/// Voyants du panneau d'alarmes : `normal`, `off`, `mineur`, `majeur` (clignotant ou fixe confondus,
/// pour ne pas redessiner à chaque clignotement).
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Alarmes {
    pub pwr: &'static str,
    pub wpn: &'static str,
    pub thr: &'static str,
    pub shld: &'static str,
    pub cool: &'static str,
    pub qdrv: &'static str,
    pub radr: &'static str,
    pub prox: &'static str,
    pub hit: &'static str,
    pub misl: &'static str,
}

/// Ce que l'app garde d'une trame. Égal d'une trame à l'autre tant que rien de visible ne change.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Apercu {
    pub en_jeu: bool,
    pub menu_ouvert: bool,
    /// `pied`, `eva`, `pilote`, `tourelle`, `equipage`, `assis`.
    pub contexte: Option<&'static str>,
    /// Mode opérateur du siège : `vol`, `combat`, `tourelle`, `missiles`, `scan`, `minage`, `quantum`, `ravitaillement`, `recuperation`.
    pub operateur: Option<&'static str>,
    pub solde: Option<i64>,
    pub lieu: Option<Lieu>,
    pub quantum: Option<Quantum>,
    pub vaisseau: Option<Vaisseau>,
    /// Véhicule au sol reconnu à son siège ; le jeu n'envoie souvent rien d'autre à son sujet.
    pub vehicule_sol: Option<VehiculeSol>,
    pub mission: Option<Mission>,
    pub pied: Option<Pied>,
    pub vol: Option<Vol>,
    pub alarmes: Option<Alarmes>,
    pub armes: Option<Armes>,
}

fn centieme(x: f32) -> f32 {
    (x.clamp(0.0, 1.0) * 100.0).round() / 100.0
}

fn ratio(g: Option<&Gauge>) -> Option<f32> {
    g.filter(|g| g.max > 0.0)
        .map(|g| centieme(g.current / g.max))
}

fn dixieme(x: f32) -> f32 {
    (x * 10.0).round() / 10.0
}

fn voyant(v: i32) -> &'static str {
    match AnnunciatorState::try_from(v) {
        Ok(AnnunciatorState::Off) => "off",
        Ok(AnnunciatorState::MinorFlashing | AnnunciatorState::MinorOn) => "mineur",
        Ok(AnnunciatorState::MajorFlashing | AnnunciatorState::MajorOn) => "majeur",
        _ => "normal",
    }
}

/// Au-delà, ce n'est plus une hauteur : dans le vide, le jeu envoie le plus grand `f32` (3,4e38).
const HAUTEUR_MAX_M: f32 = 1e9;

/// Hauteur du radar, ou rien quand le jeu dit à sa façon qu'il n'y a pas de sol dessous : un nombre
/// démesuré, ou 0 sans altitude alors que le vaisseau n'est pas posé.
fn hauteur_sol(i: &VehicleFlightInstruments, atterri: bool) -> Option<i64> {
    let h = i.radar_altitude;
    let vide = h == 0.0 && i.altitude.is_none() && !atterri;
    (h.abs() < HAUTEUR_MAX_M && !vide).then(|| h.round() as i64)
}

/// Niveau d'hydrogène, ou rien quand les moteurs sont coupés et que le jeu envoie 0. Le voyant `thr`
/// passe à `off` tout de suite, `power.engines` environ 2 s après : l'un des deux suffit.
fn hydrogene(v: &VehicleState, i: &VehicleFlightInstruments) -> Option<f32> {
    let coupes = v.power.as_ref().is_some_and(|p| !p.engines)
        || v.annunciators
            .as_ref()
            .is_some_and(|a| a.thr == AnnunciatorState::Off as i32);
    (i.hydrogen_fuel > 0.0 || !coupes).then(|| centieme(i.hydrogen_fuel))
}

fn deploiement(v: i32) -> Option<&'static str> {
    match VehicleComponentDeploymentState::try_from(v).ok()? {
        VehicleComponentDeploymentState::Retracted => Some("rentre"),
        VehicleComponentDeploymentState::Deploying => Some("sortie"),
        VehicleComponentDeploymentState::Deployed => Some("sorti"),
        VehicleComponentDeploymentState::Retracting => Some("rentree"),
        VehicleComponentDeploymentState::Unspecified => None,
    }
}

impl Apercu {
    pub fn depuis_trame(trame: &TelemetryStreamResponse, contrat: &ContractLatch) -> Self {
        let jeu = trame.game.as_ref();
        let acteur = trame.actor.as_ref();
        let etat = acteur.and_then(|a| a.state.as_ref());

        let contexte =
            etat.and_then(
                |s| match ActorLocomotionState::try_from(s.locomotion).ok()? {
                    ActorLocomotionState::OnFoot => Some("pied"),
                    ActorLocomotionState::Eva => Some("eva"),
                    ActorLocomotionState::Seated => {
                        Some(match ActorCrewRole::try_from(s.crew_role) {
                            Ok(ActorCrewRole::Pilot) => "pilote",
                            Ok(ActorCrewRole::Gunner) => "tourelle",
                            Ok(ActorCrewRole::Crew) => "equipage",
                            _ => "assis",
                        })
                    }
                    ActorLocomotionState::Unspecified => None,
                },
            );
        let operateur = etat.and_then(|s| s.operator_mode).and_then(|m| {
            Some(match ActorOperatorMode::try_from(m).ok()? {
                ActorOperatorMode::Flight => "vol",
                ActorOperatorMode::Combat => "combat",
                ActorOperatorMode::Turret => "tourelle",
                ActorOperatorMode::Missile => "missiles",
                ActorOperatorMode::Scanning => "scan",
                ActorOperatorMode::Mining => "minage",
                ActorOperatorMode::QuantumNavigation => "quantum",
                ActorOperatorMode::Refuel => "ravitaillement",
                ActorOperatorMode::Salvage => "recuperation",
                _ => return None,
            })
        });

        let lieu = etat.and_then(|s| {
            let l = s.location.as_ref()?;
            Some(Lieu {
                chemin: l.hierarchy.iter().map(|n| n.display_name.clone()).collect(),
                juridiction: l.jurisdiction.as_ref().map(|j| j.display_name.clone()),
                armistice: l.armistice_zone,
                crime_stat: s.crime_stat,
            })
        });

        let pied = acteur.map(|a| {
            let v = a.vitals.as_ref();
            let e = a.environment.as_ref();
            Pied {
                sante: ratio(v.and_then(|v| v.health.as_ref())),
                oxygene: ratio(v.and_then(|v| v.oxygen.as_ref())),
                faim: ratio(v.and_then(|v| v.hunger.as_ref())),
                soif: ratio(v.and_then(|v| v.thirst.as_ref())),
                temperature_c: v
                    .and_then(|v| v.body_temperature.as_ref())
                    .map(|g| g.current.round() as i32),
                pouls_bpm: v.map_or(0, |v| v.heart_rate.max(0.0).round() as u32),
                intoxication: v.map_or(0, |v| v.intoxication_level),
                gravite_g: v.map_or(0.0, |v| dixieme(v.gravity)),
                exterieur_c: e.map_or(0, |e| e.external_temperature.round() as i32),
                radiation: e.map_or(0.0, |e| dixieme(e.ambient_radiation_rate)),
                respirable: e.is_some_and(|e| e.breathable_atmosphere),
            }
        });

        let vehicule = trame.vehicle.as_ref().and_then(|v| v.state.as_ref());
        let quantum = vehicule
            .and_then(|v| v.quantum_travel.as_ref())
            .map(|q| Quantum {
                etat: match QuantumTravelState::try_from(q.state) {
                    Ok(QuantumTravelState::Idle) => "pret",
                    Ok(QuantumTravelState::Aligning) => "alignement",
                    Ok(QuantumTravelState::Traveling) => "voyage",
                    Ok(QuantumTravelState::Cooldown) => "refroidissement",
                    _ => "off",
                },
                destination: q.destination.as_ref().map(|d| d.display_name.clone()),
                eta_s: q.eta_seconds.map(|s| s.max(0.0).round() as u32),
                distance_km: q
                    .remaining_distance_m
                    .map(|m| (m.max(0.0) / 1000.0).round() as u64),
                armement: centieme(q.spool_ratio),
                calibrage: centieme(q.calibration_ratio),
            });

        let vol = vehicule
            .and_then(|v| Some((v, v.flight.as_ref()?)))
            .map(|(v, f)| {
                let i = f.instruments.as_ref();
                let r = f.settings.as_ref();
                let boost = i.and_then(|i| i.boost.as_ref());
                let atterri = f.state.as_ref().is_some_and(|s| s.is_landed);
                Vol {
                    vitesse_ms: i.map_or(0, |i| i.speed.max(0.0).round() as u32),
                    altitude_m: i
                        .and_then(|i| i.altitude)
                        .map(|a| (a / 10.0).round() as i64 * 10),
                    altitude_radar_m: i.and_then(|i| hauteur_sol(i, atterri)),
                    vitesse_verticale_ms: i
                        .map_or(0, |i| i.vertical_speed_indicator.round() as i32),
                    cap: i.map_or(0, |i| (i.heading.round() as u32) % 360),
                    g: i.and_then(|i| i.g_meter.as_ref())
                        .map(|g| dixieme(g.current)),
                    g_max: i.and_then(|i| i.g_meter.as_ref()).map(|g| dixieme(g.max)),
                    hydrogene: i.and_then(|i| hydrogene(v, i)),
                    quantum_carburant: i.and_then(|i| i.quantum_fuel).map(centieme),
                    boost_reserves: boost.map_or(0.0, |b| centieme(b.reserves)),
                    boost_engage: boost.is_some_and(|b| b.engaged),
                    boost_critique: boost.is_some_and(|b| b.critical),
                    atterri,
                    train: f.state.as_ref().and_then(|s| s.gear).and_then(deploiement),
                    decouple: r
                        .and_then(|r| r.ifcs_coupled.as_ref())
                        .is_some_and(|a| a.enabled && !a.active),
                    croisiere: r
                        .and_then(|r| r.ifcs_cruise_mode.as_ref())
                        .is_some_and(|a| a.active),
                }
            });

        let vaisseau = vehicule.filter(|v| !v.name.is_empty()).map(|v| Vaisseau {
            nom: v.name.clone(),
            classe: v.class_name.clone(),
            constructeur: v.manufacturer.clone(),
            coque: v.health.map(centieme),
            boucliers: v.shields.as_ref().map(|b| Boucliers {
                niveau: centieme(b.level),
                faces: b.faces.iter().copied().map(centieme).collect(),
            }),
            energie: v.power.as_ref().map(|p| Energie {
                centrales: p.powerplants,
                moteurs: p.engines,
                armes: p.weapons,
                refroidissement: p.coolers,
                support_vie: p.life_support,
                gravite: p.gravity_generators,
                capteurs: p.sensors,
                generateurs_boucliers: p.shield_generators,
                emetteurs_boucliers: p.shield_emitters,
            }),
            mode_maitre: v.master_mode.as_ref().and_then(|m| {
                match VehicleMasterMode::try_from(m.mode).ok()? {
                    VehicleMasterMode::Navigation => Some("nav"),
                    VehicleMasterMode::Scm => Some("scm"),
                    VehicleMasterMode::Stealth => Some("furtif"),
                    VehicleMasterMode::Unspecified => None,
                }
            }),
            lumieres: v.lights_enabled,
            portes: v.doors.as_ref().map(|d| Portes {
                ouvertes: DoorOpenState::try_from(d.open_state) == Ok(DoorOpenState::Opened),
                verrouillees: DoorLockState::try_from(d.lock_state) == Ok(DoorLockState::Locked),
            }),
        });

        let siege = etat.map_or("", |s| s.seat_name.trim());
        let vehicule_sol = vehicules_sol::reconnaitre(siege)
            .filter(|_| !matches!(contexte, None | Some("pied" | "eva")))
            .map(|v| VehiculeSol {
                conduite: v.conduite || contexte == Some("pilote"),
                ..v
            })
            .or_else(|| {
                // Aux commandes de quelque chose que le jeu ne transmet pas.
                (contexte == Some("pilote") && trame.vehicle.is_none() && !siege.is_empty())
                    .then(|| vehicules_sol::inconnu(siege))
            });

        let armes = trame.weapons.as_ref().map(|w| Armes {
            groupe: w.preset_name.clone(),
            liste: w
                .weapons
                .iter()
                .map(|a| Arme {
                    nom: a.name.clone(),
                    alimentee: a.is_powered,
                    prete: a.ready_to_fire,
                    dans_groupe: a.contained_in_preset,
                })
                .collect(),
            leurres: w
                .countermeasures
                .iter()
                .map(|c| Leurres {
                    genre: match CountermeasureType::try_from(c.r#type) {
                        Ok(CountermeasureType::Noise) => "brouillage",
                        _ => "leurre",
                    },
                    quantite: c.amount,
                })
                .collect(),
        });

        // En saut, le moteur quantique pousse le vaisseau et le jeu met le voyant des propulseurs en
        // alerte. Une vraie panne se verra à l'arrivée ; les autres voyants gardent leur sens.
        let en_saut = quantum.as_ref().is_some_and(|q| q.etat == "voyage");
        let alarmes = vehicule
            .and_then(|v| v.annunciators.as_ref())
            .map(|a| Alarmes {
                pwr: voyant(a.pwr),
                wpn: voyant(a.wpn),
                thr: match voyant(a.thr) {
                    "mineur" | "majeur" if en_saut => "normal",
                    v => v,
                },
                shld: voyant(a.shld),
                cool: voyant(a.cool),
                qdrv: voyant(a.qdrv),
                radr: voyant(a.radr),
                prox: voyant(a.prox),
                hit: voyant(a.hit),
                misl: voyant(a.misl),
            });

        let mission = contrat
            .current()
            .and_then(|c| c.details.as_ref())
            .map(|d| Mission {
                titre: d.title.clone(),
                donneur: d.giver_name.clone(),
                objectif: d.current_objective.as_ref().map(|o| o.text.clone()),
                faits: d.objectives_completed,
                total: d.objectives_total,
                fin_le_ms: d.ends_at_unix_ms,
            });

        Self {
            en_jeu: jeu.is_some_and(|g| g.state == GameState::InGame as i32),
            menu_ouvert: jeu.is_some_and(|g| g.menu_open),
            contexte,
            operateur,
            solde: etat.map(|s| s.uec_balance),
            lieu,
            quantum,
            vaisseau,
            vehicule_sol,
            mission,
            pied,
            vol,
            alarmes,
            armes,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sc_telemetry_proto::v1::{
        VehicleAnnunciator, VehicleFlight, VehicleFlightState, VehicleFrame, VehiclePowerState,
        VehicleQuantumTravel,
    };

    /// Un vaisseau en vol, moteurs allumés, sans rien à signaler.
    fn etat() -> VehicleState {
        VehicleState {
            name: "Cutlass Black".into(),
            flight: Some(VehicleFlight {
                state: Some(VehicleFlightState::default()),
                instruments: Some(VehicleFlightInstruments {
                    hydrogen_fuel: 0.8,
                    altitude: Some(1_200.0),
                    radar_altitude: 900.0,
                    ..Default::default()
                }),
                ..Default::default()
            }),
            power: Some(VehiclePowerState {
                engines: true,
                ..Default::default()
            }),
            annunciators: Some(VehicleAnnunciator {
                thr: AnnunciatorState::Nominal as i32,
                ..Default::default()
            }),
            ..Default::default()
        }
    }

    fn apercu(regler: impl FnOnce(&mut VehicleState)) -> Apercu {
        let mut v = etat();
        regler(&mut v);
        let trame = TelemetryStreamResponse {
            vehicle: Some(VehicleFrame { state: Some(v) }),
            ..Default::default()
        };
        Apercu::depuis_trame(&trame, &ContractLatch::default())
    }

    fn instruments(v: &mut VehicleState) -> &mut VehicleFlightInstruments {
        v.flight.as_mut().unwrap().instruments.as_mut().unwrap()
    }

    #[test]
    fn moteurs_coupes_un_hydrogene_a_zero_est_inconnu() {
        let hydrogene = |moteurs: bool, thr: AnnunciatorState, niveau: f32| {
            apercu(|v| {
                v.power.as_mut().unwrap().engines = moteurs;
                v.annunciators.as_mut().unwrap().thr = thr as i32;
                instruments(v).hydrogen_fuel = niveau;
            })
            .vol
            .unwrap()
            .hydrogene
        };
        assert_eq!(hydrogene(false, AnnunciatorState::Off, 0.0), None);
        // `engines` suit le voyant avec environ 2 s de retard : l'un des deux suffit.
        assert_eq!(hydrogene(true, AnnunciatorState::Off, 0.0), None);
        assert_eq!(hydrogene(false, AnnunciatorState::Nominal, 0.0), None);
        // Un vrai réservoir vide, moteurs allumés, reste une alerte.
        assert_eq!(hydrogene(true, AnnunciatorState::Nominal, 0.0), Some(0.0));
        assert_eq!(hydrogene(true, AnnunciatorState::Nominal, 0.12), Some(0.12));
        assert_eq!(hydrogene(false, AnnunciatorState::Off, 0.12), Some(0.12));
    }

    #[test]
    fn en_saut_le_voyant_des_propulseurs_ne_compte_pas() {
        let alarmes = |etat: QuantumTravelState, thr: AnnunciatorState| {
            apercu(|v| {
                v.quantum_travel = Some(VehicleQuantumTravel {
                    state: etat as i32,
                    ..Default::default()
                });
                let a = v.annunciators.as_mut().unwrap();
                a.thr = thr as i32;
                a.cool = AnnunciatorState::MajorOn as i32;
            })
            .alarmes
            .unwrap()
        };
        let en_saut = alarmes(QuantumTravelState::Traveling, AnnunciatorState::MajorOn);
        assert_eq!(en_saut.thr, "normal");
        assert_eq!(en_saut.cool, "majeur", "les autres alertes restent");
        assert_eq!(
            alarmes(
                QuantumTravelState::Traveling,
                AnnunciatorState::MinorFlashing
            )
            .thr,
            "normal"
        );
        assert_eq!(
            alarmes(QuantumTravelState::Traveling, AnnunciatorState::Off).thr,
            "off"
        );
        for etat in [
            QuantumTravelState::Idle,
            QuantumTravelState::Aligning,
            QuantumTravelState::Cooldown,
        ] {
            assert_eq!(alarmes(etat, AnnunciatorState::MajorOn).thr, "majeur");
        }
    }

    #[test]
    fn sans_sol_dessous_la_hauteur_est_inconnue() {
        let hauteur = |radar: f32, altitude: Option<f32>, pose: bool| {
            apercu(|v| {
                let i = instruments(v);
                i.radar_altitude = radar;
                i.altitude = altitude;
                let vol = v.flight.as_mut().unwrap();
                vol.state.as_mut().unwrap().is_landed = pose;
            })
            .vol
            .unwrap()
            .altitude_radar_m
        };
        assert_eq!(hauteur(f32::MAX, None, false), None);
        assert_eq!(hauteur(f32::MAX, Some(60_000.0), false), None);
        assert_eq!(hauteur(f32::INFINITY, None, false), None);
        assert_eq!(hauteur(f32::NAN, None, false), None);
        assert_eq!(hauteur(0.0, None, false), None);
        assert_eq!(hauteur(0.0, None, true), Some(0));
        assert_eq!(hauteur(0.0, Some(10.0), false), Some(0));
        assert_eq!(hauteur(17_500.0, Some(18_000.0), false), Some(17_500));
    }
}
