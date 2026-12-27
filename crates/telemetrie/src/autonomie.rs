//! Combien de temps il reste : oxygène, faim, soif, et réserve d'air de la combinaison.
//!
//! Tout est une estimation, tirée de la vitesse à laquelle les jauges du jeu descendent.
//! - **Faim et soif** baissent sans arrêt, lentement : on part de la vitesse au repos des fichiers du jeu,
//!   corrigée par ce qui a été vu pendant le dernier quart d'heure (courir va plus vite).
//! - **Oxygène** : la jauge du jeu est celle du *sang*. Elle reste pleine tant que la combinaison fournit de
//!   l'air, puis descend vite. On ne donne un temps que pendant qu'elle descend.
//! - **Réserve de la combinaison** : le jeu ne la transmet pas. On compte le temps passé hors d'un air
//!   respirable, et on retient combien elle a duré quand l'oxygène finit par baisser.

use std::collections::VecDeque;
use std::sync::LazyLock;

use sc_telemetry_proto::v1::{ActorLocomotionState, Gauge, TelemetryStreamResponse};
use serde::{Deserialize, Serialize};

/// Ce qui reste, déjà arrondi : une valeur qui ne bouge pas ne redessine rien.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Autonomie {
    /// Secondes avant que l'oxygène du sang soit à zéro ; `None` tant qu'il ne descend pas.
    pub oxygene_s: Option<u32>,
    pub faim_min: Option<u32>,
    pub soif_min: Option<u32>,
    pub combinaison: Option<Combinaison>,
}

/// L'air de la combinaison, hors d'une atmosphère respirable.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Combinaison {
    /// Depuis combien de minutes le joueur respire sur sa réserve.
    pub depuis_min: u32,
    /// Ce qui reste d'après ses sorties passées ; `None` tant qu'aucune n'est allée au bout.
    pub reste_min: Option<u32>,
}

#[derive(Deserialize)]
struct Paquet {
    jauges: Jauges,
    combinaison: Reserve,
}
#[derive(Deserialize)]
struct Jauges {
    faim: Rythme,
    soif: Rythme,
}
#[derive(Deserialize)]
struct Rythme {
    part_par_s: f64,
}
#[derive(Deserialize)]
struct Reserve {
    recharge_s: f64,
}

static PAQUET: LazyLock<Paquet> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../donnees/patchs/5.0.0/vitaux.json"))
        .expect("vitaux.json lisible")
});

/// Trou dans les relevés (jeu fermé, chargement) au-delà duquel tout repart de zéro.
const TROU_S: f64 = 30.0;
/// Fenêtre d'observation de la faim et de la soif, et poids de la vitesse des fichiers.
const FENETRE_LENTE_S: f64 = 900.0;
const POIDS_FICHIERS_S: f64 = 300.0;
const PAS_LENT_S: f64 = 5.0;
/// Oxygène : la vitesse des dernières secondes, une fois la baisse bien visible.
const FENETRE_OXYGENE_S: f64 = 8.0;
const BAISSE_MIN: f64 = 0.01;
const OBSERVATION_MIN_S: f64 = 1.5;
/// Une réserve vidée plus vite que cela n'en est pas une : casque retiré, air pris en route.
const SORTIE_MIN_S: f64 = 180.0;
/// Sous ce niveau, la réserve est bien finie : un simple essoufflement ne descend pas si bas.
const SANG_BAS: f64 = 0.9;
/// Sorties gardées : la plus courte des dernières sert d'estimation, par prudence.
pub const SORTIES_GARDEES: usize = 5;

type Releves = VecDeque<(f64, f64)>;

/// Une jauge qui descend lentement et sans arrêt.
struct Lente {
    releves: Releves,
    au_repos: f64,
    reste_min: Option<u32>,
}

impl Lente {
    fn nouvelle(au_repos: f64) -> Self {
        Self {
            releves: Releves::new(),
            au_repos,
            reste_min: None,
        }
    }

    fn suivre(&mut self, t: f64, part: Option<f64>) {
        let Some(part) = part else {
            self.releves.clear();
            self.reste_min = None;
            return;
        };
        match self.releves.back() {
            // Manger ou boire remonte la jauge : ce qui précède ne dit plus rien de la suite.
            Some((_, p)) if part > p + 0.001 => self.releves.clear(),
            Some((d, _)) if t - d < PAS_LENT_S => return,
            _ => {}
        }
        self.releves.push_back((t, part));
        while self
            .releves
            .front()
            .is_some_and(|(d, _)| t - d > FENETRE_LENTE_S)
        {
            self.releves.pop_front();
        }
        let (debut, haut) = self.releves[0];
        let vitesse = (self.au_repos * POIDS_FICHIERS_S + (haut - part).max(0.0))
            / (POIDS_FICHIERS_S + t - debut);
        self.reste_min = (vitesse > 0.0).then(|| arrondi_min(part / vitesse / 60.0));
    }
}

/// Plus c'est loin, moins c'est précis : à la minute près, puis à 5, puis à 10.
fn arrondi_min(min: f64) -> u32 {
    let pas = match min {
        m if m < 30.0 => 1.0,
        m if m < 120.0 => 5.0,
        _ => 10.0,
    };
    ((min / pas).floor() * pas) as u32
}

/// L'oxygène du sang : plein la plupart du temps, puis il tombe.
#[derive(Default)]
struct Oxygene {
    releves: Releves,
}

impl Oxygene {
    /// Secondes restantes, seulement pendant la baisse.
    fn suivre(&mut self, t: f64, part: f64) -> Option<f64> {
        if self.releves.back().is_some_and(|(_, p)| part > p + 0.001) {
            self.releves.clear();
        }
        self.releves.push_back((t, part));
        while self.releves.len() > 1 && t - self.releves[1].0 >= FENETRE_OXYGENE_S {
            self.releves.pop_front();
        }
        // La baisse commence au dernier relevé encore au plus haut.
        let haut = self.releves[0].1;
        let (debut, _) = *self.releves.iter().rev().find(|(_, p)| *p >= haut)?;
        let (baisse, duree) = (haut - part, t - debut);
        // Une baisse finie depuis un moment n'est plus une baisse.
        let bouge = self
            .releves
            .iter()
            .any(|(d, p)| t - d <= FENETRE_OXYGENE_S / 2.0 && *p > part + 1e-6);
        (bouge && baisse >= BAISSE_MIN && duree >= OBSERVATION_MIN_S)
            .then_some(part * duree / baisse)
    }
}

/// Suit les jauges trame après trame.
pub struct SuiviAutonomie {
    dernier: Option<f64>,
    oxygene: Oxygene,
    faim: Lente,
    soif: Lente,
    /// Début de la sortie en cours, et début de l'air respirable s'il est revenu.
    sortie: Option<f64>,
    respire: Option<f64>,
    /// La sortie en cours a déjà été comptée.
    comptee: bool,
    /// Durées, en secondes, des dernières sorties allées au bout de la réserve.
    sorties: Vec<u32>,
    resultat: Autonomie,
}

impl SuiviAutonomie {
    /// `sorties` : les durées gardées des parties précédentes.
    pub fn nouveau(sorties: Vec<u32>) -> Self {
        Self {
            dernier: None,
            oxygene: Oxygene::default(),
            faim: Lente::nouvelle(PAQUET.jauges.faim.part_par_s),
            soif: Lente::nouvelle(PAQUET.jauges.soif.part_par_s),
            sortie: None,
            respire: None,
            comptee: false,
            sorties,
            resultat: Autonomie::default(),
        }
    }

    pub fn resultat(&self) -> &Autonomie {
        &self.resultat
    }

    /// Prend une trame. Rend les durées à garder quand une sortie vient d'aller au bout de la réserve.
    /// `casque` : faux si le journal du jeu dit que le joueur n'en porte pas.
    pub fn suivre(
        &mut self,
        trame: &TelemetryStreamResponse,
        t_ms: i64,
        casque: bool,
    ) -> Option<&[u32]> {
        let t = t_ms as f64 / 1000.0;
        let acteur = trame.actor.as_ref();
        let vitaux = acteur.and_then(|a| a.vitals.as_ref());
        let Some(v) = vitaux else {
            self.oublier();
            return None;
        };
        if self
            .dernier
            .is_some_and(|d| !(0.0..=TROU_S).contains(&(t - d)))
        {
            self.oublier();
        }
        self.dernier = Some(t);
        self.faim.suivre(t, part(v.hunger.as_ref()));
        self.soif.suivre(t, part(v.thirst.as_ref()));

        let oxygene = part(v.oxygen.as_ref());
        let reste = oxygene.and_then(|o| self.oxygene.suivre(t, o));

        // Dans un vaisseau, l'air est celui de la cabine : seule une sortie use la réserve.
        let debout = acteur.and_then(|a| a.state.as_ref()).is_some_and(|s| {
            matches!(
                ActorLocomotionState::try_from(s.locomotion),
                Ok(ActorLocomotionState::OnFoot | ActorLocomotionState::Eva)
            )
        });
        let respirable = acteur
            .and_then(|a| a.environment.as_ref())
            .is_none_or(|e| e.breathable_atmosphere)
            || (trame.vehicle.is_some() && !debout);
        if respirable {
            let depuis = *self.respire.get_or_insert(t);
            if t - depuis >= PAQUET.combinaison.recharge_s {
                self.sortie = None;
                self.comptee = false;
            }
        } else {
            self.respire = None;
            self.sortie.get_or_insert(t);
        }
        let mut a_garder = false;
        let finie = reste.is_some() && oxygene.is_some_and(|o| o < SANG_BAS);
        if let (Some(debut), true, false) = (self.sortie, finie, respirable) {
            if casque && !self.comptee && t - debut >= SORTIE_MIN_S {
                self.sorties.push((t - debut) as u32);
                let trop = self.sorties.len().saturating_sub(SORTIES_GARDEES);
                self.sorties.drain(..trop);
                a_garder = true;
            }
            self.comptee = true;
        }

        self.resultat = Autonomie {
            oxygene_s: reste.map(arrondi_s),
            faim_min: self.faim.reste_min,
            soif_min: self.soif.reste_min,
            combinaison: self.sortie.filter(|_| !respirable).map(|d| Combinaison {
                depuis_min: ((t - d) / 60.0) as u32,
                // La réserve est finie quand le sang manque déjà d'oxygène.
                reste_min: self
                    .sorties
                    .iter()
                    .min()
                    .filter(|_| !self.comptee)
                    .map(|s| ((f64::from(*s) - (t - d)).max(0.0) / 60.0) as u32),
            }),
        };
        a_garder.then_some(&self.sorties)
    }

    /// Chargement, mort, jeu fermé : rien de ce qui précède ne vaut encore.
    fn oublier(&mut self) {
        *self = Self::nouveau(std::mem::take(&mut self.sorties));
    }
}

fn part(j: Option<&Gauge>) -> Option<f64> {
    j.filter(|j| j.max > 0.0)
        .map(|j| f64::from(j.current / j.max).clamp(0.0, 1.0))
}

/// Par pas de 5 secondes, puis de 30 au-delà de deux minutes ; vers le bas, par prudence.
fn arrondi_s(s: f64) -> u32 {
    let pas = if s < 120.0 { 5.0 } else { 30.0 };
    ((s / pas).floor() * pas).min(3600.0) as u32
}

#[cfg(test)]
mod tests {
    use super::*;
    use sc_telemetry_proto::v1::{ActorEnvironment, ActorFrame, ActorState, ActorVitals};

    fn trame(oxygene: f32, faim: f32, soif: f32, respirable: bool) -> TelemetryStreamResponse {
        let jauge = |x: f32| {
            Some(Gauge {
                current: x,
                max: 100.0,
            })
        };
        TelemetryStreamResponse {
            actor: Some(ActorFrame {
                vitals: Some(ActorVitals {
                    oxygen: jauge(oxygene),
                    hunger: jauge(faim),
                    thirst: jauge(soif),
                    ..Default::default()
                }),
                state: Some(ActorState {
                    locomotion: ActorLocomotionState::OnFoot as i32,
                    ..Default::default()
                }),
                environment: Some(ActorEnvironment {
                    breathable_atmosphere: respirable,
                    ..Default::default()
                }),
            }),
            ..Default::default()
        }
    }

    /// Joue `duree` secondes à quatre trames par seconde ; `f` donne la trame à chaque instant.
    fn jouer(
        s: &mut SuiviAutonomie,
        debut: f64,
        duree: f64,
        f: impl Fn(f64) -> TelemetryStreamResponse,
    ) -> Vec<Vec<u32>> {
        (0..=(duree * 4.0) as i64)
            .filter_map(|i| {
                let t = i as f64 / 4.0;
                s.suivre(&f(t), ((debut + t) * 1000.0) as i64, true)
                    .map(<[u32]>::to_vec)
            })
            .collect()
    }

    #[test]
    fn la_faim_et_la_soif_partent_des_fichiers_du_jeu() {
        let mut s = SuiviAutonomie::nouveau(vec![]);
        jouer(&mut s, 0.0, 1.0, |_| trame(100.0, 100.0, 50.0, true));
        // 3 h 45 pour une faim pleine, 2 h 30 pour une soif pleine.
        assert_eq!(s.resultat().faim_min, Some(220));
        assert_eq!(s.resultat().soif_min, Some(75));
        assert_eq!(s.resultat().oxygene_s, None);
        assert_eq!(s.resultat().combinaison, None);
    }

    #[test]
    fn courir_raccourcit_et_manger_repart_de_zero() {
        let mut s = SuiviAutonomie::nouveau(vec![]);
        let double = 2.0 * 0.007_407_4;
        jouer(&mut s, 0.0, 900.0, |t| {
            trame(100.0, 80.0 - (t * double) as f32, 60.0, true)
        });
        // 66,7 % restants : 150 min au repos, 75 min en courant. L'estimation est entre les deux, près de 75.
        let en_courant = s.resultat().faim_min.unwrap();
        assert!((75..=100).contains(&en_courant), "{en_courant}");
        jouer(&mut s, 901.0, 1.0, |_| trame(100.0, 100.0, 60.0, true));
        assert_eq!(s.resultat().faim_min, Some(220));
    }

    #[test]
    fn l_oxygene_ne_donne_un_temps_que_pendant_qu_il_descend() {
        let mut s = SuiviAutonomie::nouveau(vec![]);
        jouer(&mut s, 0.0, 60.0, |_| trame(100.0, 80.0, 80.0, false));
        assert_eq!(s.resultat().oxygene_s, None);
        // 1 % par seconde pendant 40 s : il reste 60 s.
        jouer(&mut s, 60.0, 40.0, |t| {
            trame(100.0 - t as f32, 80.0, 80.0, false)
        });
        let reste = s.resultat().oxygene_s.unwrap();
        assert!((55..=60).contains(&reste), "{reste}");
        // La baisse s'arrête : plus de compte à rebours.
        jouer(&mut s, 100.0, 10.0, |_| trame(60.0, 80.0, 80.0, false));
        assert_eq!(s.resultat().oxygene_s, None);
        jouer(&mut s, 110.0, 5.0, |t| {
            trame(60.0 + 5.0 * t as f32, 80.0, 80.0, true)
        });
        assert_eq!(s.resultat().oxygene_s, None);
    }

    #[test]
    fn la_reserve_s_apprend_d_une_sortie_allee_au_bout() {
        let mut s = SuiviAutonomie::nouveau(vec![]);
        let sortie = |t: f64| {
            let sang = if t < 600.0 { 100.0 } else { 600.0 + 100.0 - t };
            trame(sang as f32, 80.0, 80.0, false)
        };
        let garde = jouer(&mut s, 0.0, 630.0, sortie);
        assert_eq!(garde.len(), 1, "une sortie ne compte qu'une fois");
        assert!((600..=615).contains(&garde[0][0]), "{garde:?}");
        // De retour à l'air 20 s, puis dehors 4 min : il en reste environ 6.
        jouer(&mut s, 631.0, 20.0, |_| trame(100.0, 80.0, 80.0, true));
        assert_eq!(s.resultat().combinaison, None);
        jouer(&mut s, 652.0, 241.0, |_| trame(100.0, 80.0, 80.0, false));
        assert_eq!(
            s.resultat().combinaison,
            Some(Combinaison {
                depuis_min: 4,
                reste_min: Some(6)
            })
        );
    }

    #[test]
    fn une_sortie_courte_ou_sans_casque_n_apprend_rien() {
        let mut s = SuiviAutonomie::nouveau(vec![700]);
        let tombe = |t: f64| trame(100.0 - 2.0 * t as f32, 80.0, 80.0, false);
        assert!(jouer(&mut s, 0.0, 30.0, tombe).is_empty());
        let mut s = SuiviAutonomie::nouveau(vec![]);
        jouer(&mut s, 0.0, 200.0, |_| trame(100.0, 80.0, 80.0, false));
        for i in 0..80_i64 {
            let sang = 100.0 - i as f32 / 2.0;
            assert!(s
                .suivre(&trame(sang, 80.0, 80.0, false), 200_250 + i * 250, false)
                .is_none());
        }
        // Un trou dans les relevés oublie la sortie, pas ce qui a été appris.
        let mut s = SuiviAutonomie::nouveau(vec![700]);
        jouer(&mut s, 0.0, 120.0, |_| trame(100.0, 80.0, 80.0, false));
        jouer(&mut s, 500.0, 1.0, |_| trame(100.0, 80.0, 80.0, false));
        assert_eq!(
            s.resultat().combinaison,
            Some(Combinaison {
                depuis_min: 0,
                reste_min: Some(11)
            })
        );
    }
}
