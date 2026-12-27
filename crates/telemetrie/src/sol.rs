//! Près du sol : la hauteur sous le train, la vitesse de descente, et la mesure de chaque posé.
//!
//! Le reste de l'app regarde une trame quatre fois par seconde ; un posé se joue en moins de temps que
//! ça. [`SuiviSol`] reçoit donc toutes les trames (20 par seconde) et ne rend que des mesures : ce qu'on
//! en dit (« en douceur », « trop vite ») se décide dans `packages/domaine/src/approche.ts`.
//!
//! La hauteur du jeu est prise sous un point du vaisseau, pas sous ses pieds : posé, il ne lit pas zéro.
//! On retient ce qu'il lit une fois posé, par modèle de vaisseau, et on le retire ensuite.

use std::collections::{HashMap, VecDeque};

use sc_telemetry_proto::v1::{
    ActorCrewRole, QuantumTravelState, TelemetryStreamResponse, VehicleComponentDeploymentState,
};
use serde::Serialize;

/// Au-dessus, on ne parle plus d'approche. Réglages de l'app, comme tous ceux d'ici.
const PLAFOND_M: f32 = 250.0;
/// Le SDK range tout ce qui dépasse ce seuil dans « pas de sol dessous » (`fields.toml`, `radar_alt`).
const SANS_SOL_M: f32 = 1_000_000.0;
/// Une hauteur posée plus grande n'est pas celle du train : une plateforme au-dessus du vide, par exemple.
const REPOS_MAX_M: f32 = 40.0;
/// Ce qu'il faut avoir volé pour qu'un contact compte comme un posé.
const VOL_MIN_MS: i64 = 3_000;
const VOL_MIN_M: f32 = 3.0;
/// Le vaisseau touchait encore l'air à cette hauteur au-dessus de sa position posée.
const MARGE_CONTACT_M: f32 = 0.3;
/// Le contact est cherché dans les dernières secondes : le jeu met un moment à dire « posé ».
const MEMOIRE_MS: i64 = 6_000;
/// Posé pour de bon ; reparti avant, c'est un rebond.
const STABLE_MS: i64 = 2_000;

/// La descente en cours, absente loin du sol ou posé.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Approche {
    /// Mètres sous le train si `repos_connu`, sinon la hauteur telle que le jeu la donne.
    pub hauteur_m: f32,
    /// Mètres par seconde vers le bas ; négatif en montant.
    pub descente_ms: f32,
    pub repos_connu: bool,
}

/// Un posé, mesuré au moment du contact.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pose {
    /// ms depuis l'époque Unix.
    pub le: i64,
    pub nom: String,
    pub classe: String,
    /// Le contact le plus dur s'il y a eu des rebonds.
    pub descente_ms: f32,
    /// Vitesse sur le côté ou vers l'avant au contact.
    pub derive_ms: f32,
    pub rebonds: u32,
    /// Part de coque perdue pendant le posé, de 0 à 1.
    pub coque_perdue: f32,
    /// Hauteur lue une fois posé, à retirer aux suivantes.
    pub repos_m: Option<f32>,
}

#[derive(Clone, Copy)]
struct Point {
    ts: i64,
    hauteur: Option<f32>,
    descente: f32,
    derive: f32,
    coque: Option<f32>,
}

#[derive(Default)]
pub struct SuiviSol {
    /// Hauteur lue une fois posé, par classe de vaisseau.
    repos: HashMap<String, f32>,
    classe: String,
    /// `None` tant qu'aucune trame n'a dit si le vaisseau est posé.
    pose: Option<bool>,
    /// Depuis quand il est posé, ou en l'air.
    depuis: i64,
    points: VecDeque<Point>,
    plus_haut: f32,
    /// Contact fait, en attente de savoir si le vaisseau reste posé ; avec la coque d'avant le contact.
    contact: Option<(Pose, Option<f32>)>,
    approche: Option<Approche>,
    fini: Option<Pose>,
}

fn dixieme(x: f32) -> f32 {
    (x * 10.0).round() / 10.0
}

impl SuiviSol {
    /// Reprend les hauteurs posées déjà connues (journal des parties passées).
    pub fn avec_repos(repos: impl IntoIterator<Item = (String, f32)>) -> Self {
        Self {
            repos: repos
                .into_iter()
                .filter(|(_, m)| (0.0..=REPOS_MAX_M).contains(m))
                .collect(),
            ..Default::default()
        }
    }

    pub fn approche(&self) -> Option<Approche> {
        self.approche.clone()
    }

    /// Le posé qui vient de se terminer ; rendu une seule fois.
    pub fn prendre_pose(&mut self) -> Option<Pose> {
        self.fini.take()
    }

    fn oublier(&mut self) {
        self.pose = None;
        self.points.clear();
        self.plus_haut = 0.0;
        self.contact = None;
        self.approche = None;
    }

    pub fn absorber(&mut self, trame: &TelemetryStreamResponse, ts: i64) {
        let pilote = trame
            .actor
            .as_ref()
            .and_then(|a| a.state.as_ref())
            .is_some_and(|s| s.crew_role == ActorCrewRole::Pilot as i32);
        let vehicule = trame.vehicle.as_ref().and_then(|v| v.state.as_ref());
        let Some((v, vol, etat)) = vehicule.filter(|_| pilote).and_then(|v| {
            let vol = v.flight.as_ref()?;
            Some((v, vol, vol.state.as_ref()?))
        }) else {
            return self.oublier();
        };
        let saut = v
            .quantum_travel
            .as_ref()
            .is_some_and(|q| q.state == QuantumTravelState::Traveling as i32);
        if saut || v.class_name != self.classe {
            self.oublier();
            self.classe.clone_from(&v.class_name);
            if saut {
                return;
            }
        }

        let i = vol.instruments.as_ref();
        let verticale = i.map_or(0.0, |i| i.vertical_speed_indicator);
        let verticale = if verticale.is_finite() {
            verticale
        } else {
            0.0
        };
        let vitesse = i
            .map_or(0.0, |i| i.speed)
            .clamp(verticale.abs(), SANS_SOL_M);
        // Loin de tout, le jeu envoie un nombre énorme, ou zéro sans altitude.
        let brute = i
            .filter(|i| i.radar_altitude != 0.0 || i.altitude.is_some() || etat.is_landed)
            .map(|i| i.radar_altitude)
            .filter(|h| h.is_finite() && (0.0..SANS_SOL_M).contains(h));
        let repos = self.repos.get(&self.classe).copied();
        let hauteur = brute.map(|h| (h - repos.unwrap_or(0.0)).max(0.0));

        if self.pose != Some(etat.is_landed) {
            if etat.is_landed {
                self.toucher(v.name.clone(), brute, ts);
            } else {
                self.points.clear();
                self.plus_haut = 0.0;
            }
            self.pose = Some(etat.is_landed);
            self.depuis = ts;
        }

        if etat.is_landed {
            self.approche = None;
            if ts - self.depuis >= STABLE_MS {
                let train = etat
                    .gear
                    .is_none_or(|g| g == VehicleComponentDeploymentState::Deployed as i32);
                if let Some(h) = brute.filter(|h| train && *h <= REPOS_MAX_M) {
                    self.repos.insert(self.classe.clone(), h);
                }
                if let Some((mut p, coque)) = self.contact.take() {
                    if let Some((avant, apres)) = coque.zip(v.health) {
                        p.coque_perdue = ((avant - apres).clamp(0.0, 1.0) * 100.0).round() / 100.0;
                    }
                    p.repos_m = self.repos.get(&self.classe).copied().map(dixieme);
                    self.fini = Some(p);
                }
            }
            return;
        }

        // Reparti pour de bon : le contact d'avant n'était qu'un effleurement.
        if ts - self.depuis > VOL_MIN_MS || hauteur.is_some_and(|h| h > VOL_MIN_M * 2.0) {
            self.contact = None;
        }
        self.plus_haut = self.plus_haut.max(hauteur.unwrap_or(f32::INFINITY));
        self.points.push_back(Point {
            ts,
            hauteur: brute,
            descente: -verticale,
            derive: (vitesse * vitesse - verticale * verticale).max(0.0).sqrt(),
            coque: v.health,
        });
        while self.points.front().is_some_and(|p| ts - p.ts > MEMOIRE_MS) {
            self.points.pop_front();
        }
        self.approche = hauteur.filter(|h| *h <= PLAFOND_M).map(|h| Approche {
            // Au mètre près de loin, au dixième près du sol : moins d'états à envoyer pour rien.
            hauteur_m: if h < 20.0 { dixieme(h) } else { h.round() },
            descente_ms: dixieme(-verticale),
            repos_connu: repos.is_some(),
        });
    }

    /// Le jeu vient de dire « posé » : retrouve la vitesse du dernier instant où le vaisseau était encore en l'air.
    fn toucher(&mut self, nom: String, posee: Option<f32>, ts: i64) {
        let rebond = self.contact.is_some();
        let vole = self.pose == Some(false)
            && ts - self.depuis >= VOL_MIN_MS
            && self.plus_haut >= VOL_MIN_M;
        if !vole && !rebond {
            return;
        }
        let en_l_air = |p: &&Point| {
            p.hauteur
                .zip(posee)
                .is_some_and(|(h, sol)| h - sol > MARGE_CONTACT_M)
        };
        let recent = |p: &&Point| ts - p.ts <= 1_000;
        let dernier = self.points.iter().rev().find(en_l_air).or_else(|| {
            // Sans hauteur, la descente la plus forte de la dernière seconde.
            self.points
                .iter()
                .filter(recent)
                .max_by(|a, b| a.descente.total_cmp(&b.descente))
        });
        let Some(p) = dernier.copied() else { return };
        let descente = dixieme(p.descente.max(0.0));
        match self.contact.as_mut() {
            Some((c, _)) => {
                c.rebonds += 1;
                c.descente_ms = c.descente_ms.max(descente);
                c.derive_ms = c.derive_ms.max(dixieme(p.derive));
            }
            None => {
                let pose = Pose {
                    le: ts,
                    nom,
                    classe: self.classe.clone(),
                    descente_ms: descente,
                    derive_ms: dixieme(p.derive),
                    rebonds: 0,
                    coque_perdue: 0.0,
                    repos_m: None,
                };
                self.contact = Some((pose, p.coque));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sc_telemetry_proto::v1::{
        ActorFrame, ActorState, VehicleFlight, VehicleFlightInstruments, VehicleFlightState,
        VehicleFrame, VehicleState,
    };

    /// Hauteur lue posé, dans ces essais.
    const REPOS: f32 = 4.5;

    fn trame(hauteur: f32, descente: f32, pose: bool, coque: f32) -> TelemetryStreamResponse {
        TelemetryStreamResponse {
            actor: Some(ActorFrame {
                state: Some(ActorState {
                    crew_role: ActorCrewRole::Pilot as i32,
                    ..Default::default()
                }),
                ..Default::default()
            }),
            vehicle: Some(VehicleFrame {
                state: Some(VehicleState {
                    name: "RSI Hermes".into(),
                    class_name: "RSI_Hermes".into(),
                    health: Some(coque),
                    flight: Some(VehicleFlight {
                        state: Some(VehicleFlightState {
                            is_landed: pose,
                            gear: Some(VehicleComponentDeploymentState::Deployed as i32),
                            ..Default::default()
                        }),
                        instruments: Some(VehicleFlightInstruments {
                            speed: descente.abs(),
                            radar_altitude: hauteur,
                            altitude: Some(100.0),
                            vertical_speed_indicator: -descente,
                            ..Default::default()
                        }),
                        ..Default::default()
                    }),
                    ..Default::default()
                }),
            }),
            ..Default::default()
        }
    }

    /// Joue des trames toutes les 50 ms.
    struct Partie(SuiviSol, i64);
    impl Partie {
        fn jouer(&mut self, secondes: f32, f: impl Fn(f32) -> TelemetryStreamResponse) {
            for k in 0..(secondes * 20.0) as i32 {
                self.0.absorber(&f(k as f32 / 20.0), self.1);
                self.1 += 50;
            }
        }
        fn poser(&mut self, secondes: f32) {
            self.jouer(secondes, |_| trame(REPOS, 0.0, true, 1.0));
        }
        fn descendre(&mut self, de: f32, vitesse: f32) {
            self.jouer(de / vitesse, |t| {
                trame(REPOS + de - vitesse * t, vitesse, false, 1.0)
            });
        }
    }

    #[test]
    fn la_hauteur_se_compte_sous_le_train_une_fois_le_vaisseau_vu_pose() {
        let mut p = Partie(SuiviSol::default(), 0);
        p.jouer(0.1, |_| trame(REPOS + 30.0, 2.0, false, 1.0));
        let a = p.0.approche().unwrap();
        assert_eq!((a.hauteur_m, a.repos_connu), (35.0, false));
        p.poser(3.0);
        assert_eq!(p.0.approche(), None);
        p.jouer(0.1, |_| trame(REPOS + 30.0, 2.0, false, 1.0));
        let a = p.0.approche().unwrap();
        assert_eq!(
            (a.hauteur_m, a.descente_ms, a.repos_connu),
            (30.0, 2.0, true)
        );
        let repris = SuiviSol::avec_repos([("A".into(), 5.0), ("B".into(), 900.0)]);
        assert_eq!(repris.repos.len(), 1);
    }

    #[test]
    fn mesure_la_descente_au_contact_meme_si_le_jeu_dit_pose_en_retard() {
        let mut p = Partie(SuiviSol::default(), 0);
        p.poser(3.0);
        p.descendre(30.0, 6.0);
        p.descendre(4.0, 1.2);
        // Déjà par terre, mais pas encore « posé » pour le jeu.
        p.jouer(0.8, |_| trame(REPOS + 0.05, 0.0, false, 1.0));
        p.poser(1.0);
        assert_eq!(p.0.prendre_pose(), None, "attend d'être sûr");
        p.poser(1.5);
        let pose = p.0.prendre_pose().unwrap();
        assert_eq!((pose.descente_ms, pose.rebonds), (1.2, 0));
        assert_eq!(pose.repos_m, Some(REPOS));
        assert_eq!(p.0.prendre_pose(), None);
    }

    #[test]
    fn un_rebond_garde_le_contact_le_plus_dur_et_la_coque_perdue() {
        let mut p = Partie(SuiviSol::default(), 0);
        p.descendre(40.0, 8.0);
        p.jouer(0.5, |_| trame(REPOS, 0.0, true, 0.9));
        p.jouer(0.6, |_| trame(REPOS + 1.0, 0.5, false, 0.9));
        p.jouer(3.0, |_| trame(REPOS, 0.0, true, 0.9));
        let pose = p.0.prendre_pose().unwrap();
        assert_eq!(
            (pose.descente_ms, pose.rebonds, pose.coque_perdue),
            (8.0, 1, 0.1)
        );
    }

    #[test]
    fn ne_compte_ni_un_vaisseau_deja_pose_ni_un_passage_rase_mottes() {
        let mut p = Partie(SuiviSol::default(), 0);
        p.poser(5.0);
        assert_eq!(p.0.prendre_pose(), None);
        // Un petit saut de puce au démarrage des moteurs.
        p.jouer(1.0, |_| trame(REPOS + 0.4, 0.0, false, 1.0));
        p.poser(4.0);
        assert_eq!(p.0.prendre_pose(), None);
        // Effleure le sol puis repart.
        p.descendre(40.0, 5.0);
        p.jouer(0.3, |_| trame(REPOS, 0.0, true, 1.0));
        p.jouer(5.0, |t| trame(REPOS + 20.0 * t, -20.0, false, 1.0));
        assert_eq!(p.0.prendre_pose(), None);
    }

    #[test]
    fn se_tait_sans_sol_dessous_ou_quand_un_autre_pilote() {
        let mut s = SuiviSol::default();
        for h in [f32::MAX, f32::INFINITY, f32::NAN, 5000.0] {
            s.absorber(&trame(h, 3.0, false, 1.0), 0);
            assert_eq!(s.approche(), None, "{h}");
        }
        let mut passager = trame(30.0, 3.0, false, 1.0);
        passager
            .actor
            .as_mut()
            .unwrap()
            .state
            .as_mut()
            .unwrap()
            .crew_role = 0;
        s.absorber(&passager, 0);
        assert_eq!(s.approche(), None);
        // Dans l'espace, zéro sans altitude veut dire « rien dessous ».
        let mut espace = trame(0.0, 3.0, false, 1.0);
        let vol = espace.vehicle.as_mut().unwrap().state.as_mut().unwrap();
        vol.flight
            .as_mut()
            .unwrap()
            .instruments
            .as_mut()
            .unwrap()
            .altitude = None;
        s.absorber(&espace, 0);
        assert_eq!(s.approche(), None);
    }
}
