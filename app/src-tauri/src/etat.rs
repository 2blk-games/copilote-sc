//! L'état en direct affiché par l'interface (`EtatDirect`, même forme que
//! `packages/domaine/src/etat.ts`). Il fusionne deux vues :
//! - celle du Game.log, toujours disponible mais pauvre ;
//! - celle de la télémétrie, riche, qui gagne dès qu'elle est connectée et en jeu.

use gamelog::{Evenement, LigneLue};
use serde::Serialize;
use telemetrie::{Alarmes, Apercu, Armes, EtatConnexion, Pied, Vol};

pub use telemetrie::Vaisseau;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EtatDirect {
    /// `live` (le vrai jeu) ou `demo` (partie simulée).
    pub mode: &'static str,
    pub connexions: Connexions,
    /// Où est le joueur : `pied`, `eva`, `pilote`, `tourelle`, `equipage`, `assis` (télémétrie seulement).
    pub contexte: Option<&'static str>,
    /// Mode opérateur du siège (`vol`, `combat`, `minage`, `scan`…).
    pub operateur: Option<&'static str>,
    pub menu_ouvert: bool,
    pub version_jeu: Option<String>,
    pub lieu: Option<Lieu>,
    pub solde: Option<Solde>,
    pub mission: Option<Mission>,
    pub quantum: Option<Quantum>,
    pub vaisseau: Option<Vaisseau>,
    pub pied: Option<Pied>,
    pub vol: Option<Vol>,
    pub alarmes: Option<Alarmes>,
    /// Armes, groupe actif et leurres (télémétrie, quand le joueur a les commandes de tir).
    pub armes: Option<Armes>,
    /// Le jeu accepte des actions (option « Game Telemetry Actions » activée), ou mode démo.
    pub actions_disponibles: bool,
    /// Commerce de la session, lu dans le Game.log (achats et ventes de marchandises).
    pub commerce: Option<Commerce>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Commerce {
    /// SCU achetés moins SCU vendus depuis l'entrée dans l'univers (estimation de la soute).
    pub scu_a_bord: f64,
    /// `achat` ou `vente`.
    pub dernier: &'static str,
    /// Heure de la dernière transaction (ms depuis l'époque Unix, heure du Game.log).
    pub dernier_le: i64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Connexions {
    pub telemetrie: EtatConnexion,
    /// `introuvable` ou `lecture`.
    pub gamelog: &'static str,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Lieu {
    pub chemin: Vec<String>,
    pub juridiction: Option<String>,
    pub armistice: bool,
    pub crime_stat: u32,
    /// `telemetrie` ou `gamelog`.
    pub source: &'static str,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Solde {
    #[serde(rename = "aUEC")]
    pub a_uec: i64,
    pub debut_session: Option<i64>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Mission {
    pub titre: String,
    pub donneur: String,
    pub objectif: Option<String>,
    pub faits: u32,
    pub total: u32,
    pub fin_le: Option<i64>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Quantum {
    pub etat: &'static str,
    pub destination: Option<String>,
    pub eta_s: Option<u32>,
    pub distance_m: Option<u64>,
    /// Lancement et calibrage du moteur quantique, de 0 à 1 (télémétrie seulement).
    pub armement: Option<f32>,
    pub calibrage: Option<f32>,
}

/// Ce que le Game.log nous a appris jusqu'ici.
#[derive(Clone, Debug, Default)]
struct VueLog {
    code_lieu: Option<String>,
    juridiction: Option<String>,
    armistice: bool,
    quantum: Option<&'static str>,
    mission: Option<(String, Mission)>,
    vaisseau: Option<String>,
    commerce: Option<Commerce>,
}

#[derive(Debug)]
pub struct Fusion {
    log: VueLog,
    tele: Option<Apercu>,
    pub statut_tele: EtatConnexion,
    pub gamelog_lu: bool,
    version: Option<String>,
    solde_debut: Option<i64>,
    pub demo: bool,
    pub actions_disponibles: bool,
}

impl Default for Fusion {
    fn default() -> Self {
        Self {
            log: VueLog::default(),
            tele: None,
            statut_tele: EtatConnexion::Inactive,
            gamelog_lu: false,
            version: None,
            solde_debut: None,
            demo: false,
            actions_disponibles: false,
        }
    }
}

impl Fusion {
    pub fn version(&self) -> Option<&str> {
        self.version.as_deref()
    }

    /// Applique un événement du Game.log.
    /// Applique une ligne lue (avec son heure, utile pour le commerce).
    pub fn appliquer_ligne(&mut self, l: &LigneLue) {
        let (signe, genre, scu) = match &l.evenement {
            Evenement::AchatMarchandise { quantite_scu, .. } => (1.0, "achat", *quantite_scu),
            Evenement::VenteMarchandise { quantite_scu, .. } => (-1.0, "vente", *quantite_scu),
            _ => return self.appliquer_log(&l.evenement),
        };
        let avant = self.log.commerce.as_ref().map_or(0.0, |c| c.scu_a_bord);
        self.log.commerce = Some(Commerce {
            scu_a_bord: (avant + signe * scu).max(0.0),
            dernier: genre,
            dernier_le: l.ts_ms,
        });
    }

    pub fn appliquer_log(&mut self, e: &Evenement) {
        let v = &mut self.log;
        match e {
            Evenement::BrancheJeu { patch: Some(p), .. } => self.version = Some(p.clone()),
            Evenement::EntreeUnivers => {
                // Nouvelle session : le gain de session repart de zéro.
                self.solde_debut = None;
                *v = VueLog::default();
            }
            Evenement::Lieu { code } => v.code_lieu = Some(code.clone()),
            Evenement::Juridiction { nom } => v.juridiction = Some(nom.clone()),
            Evenement::Armistice { dedans } => v.armistice = *dedans,
            Evenement::QuantumRoute { .. } => v.quantum = Some("alignement"),
            Evenement::QuantumArrivee { .. } => v.quantum = Some("pret"),
            Evenement::ContratAccepte {
                mission_id,
                titre,
                donneur,
            } => {
                let m = Mission {
                    titre: titre.clone(),
                    donneur: donneur.clone().unwrap_or_default(),
                    objectif: None,
                    faits: 0,
                    total: 0,
                    fin_le: None,
                };
                v.mission = Some((mission_id.clone(), m));
            }
            Evenement::ObjectifNouveau { mission_id, texte } => {
                if let Some((_, m)) = v.mission.as_mut().filter(|(id, _)| id == mission_id) {
                    m.objectif = Some(texte.clone());
                }
            }
            Evenement::MissionTerminee { mission_id, .. } => {
                if v.mission.as_ref().is_some_and(|(id, _)| id == mission_id) {
                    v.mission = None;
                }
            }
            Evenement::VaisseauQuitte { .. } => {
                v.vaisseau = None;
                v.quantum = None;
            }
            _ => {}
        }
        if let Evenement::QuantumRoute { vaisseau, .. } | Evenement::QuantumArrivee { vaisseau } = e
        {
            v.vaisseau = Some(vaisseau.clone());
        }
    }

    /// Remplace la vue télémétrie (une par trame, l'appelant ne l'appelle que si elle a changé).
    pub fn appliquer_tele(&mut self, a: Option<Apercu>) {
        if let Some(s) = a.as_ref().filter(|a| a.en_jeu).and_then(|a| a.solde) {
            self.solde_debut.get_or_insert(s);
        }
        self.tele = a;
    }

    pub fn etat(&self) -> EtatDirect {
        let t = self
            .tele
            .as_ref()
            .filter(|a| a.en_jeu && self.statut_tele == EtatConnexion::Connectee);
        let l = &self.log;
        let lieu = match t.and_then(|t| t.lieu.as_ref()) {
            Some(x) => Some(Lieu {
                chemin: x.chemin.clone(),
                juridiction: x.juridiction.clone(),
                armistice: x.armistice,
                crime_stat: x.crime_stat,
                source: "telemetrie",
            }),
            None if l.code_lieu.is_some() || l.juridiction.is_some() => Some(Lieu {
                chemin: l.code_lieu.iter().cloned().collect(),
                juridiction: l.juridiction.clone(),
                armistice: l.armistice,
                crime_stat: 0,
                source: "gamelog",
            }),
            None => None,
        };
        let solde = t.and_then(|t| t.solde).map(|s| Solde {
            a_uec: s,
            debut_session: self.solde_debut,
        });
        let mission = match t {
            Some(t) => t.mission.as_ref().map(|m| Mission {
                titre: m.titre.clone(),
                donneur: m.donneur.clone(),
                objectif: m.objectif.clone(),
                faits: m.faits,
                total: m.total,
                fin_le: m.fin_le_ms,
            }),
            None => l.mission.as_ref().map(|(_, m)| m.clone()),
        };
        let quantum = match t {
            Some(t) => t.quantum.as_ref().map(|q| Quantum {
                etat: q.etat,
                destination: q.destination.clone(),
                eta_s: q.eta_s,
                distance_m: q.distance_km.map(|k| k * 1000),
                armement: Some(q.armement),
                calibrage: Some(q.calibrage),
            }),
            None => l.quantum.map(|e| Quantum {
                etat: e,
                destination: None,
                eta_s: None,
                distance_m: None,
                armement: None,
                calibrage: None,
            }),
        };
        let vaisseau = match t {
            Some(t) => t.vaisseau.clone(),
            None => l.vaisseau.as_ref().map(|v| Vaisseau {
                nom: lisible(v),
                classe: v.clone(),
                constructeur: String::new(),
                coque: None,
                boucliers: None,
                energie: None,
                mode_maitre: None,
                lumieres: false,
                portes: None,
            }),
        };
        EtatDirect {
            mode: if self.demo { "demo" } else { "live" },
            contexte: t.and_then(|t| t.contexte),
            operateur: t.and_then(|t| t.operateur),
            menu_ouvert: t.is_some_and(|t| t.menu_ouvert),
            pied: t.and_then(|t| t.pied.clone()),
            vol: t.and_then(|t| t.vol.clone()),
            alarmes: t.and_then(|t| t.alarmes.clone()),
            armes: t.and_then(|t| t.armes.clone()),
            commerce: l.commerce.clone(),
            actions_disponibles: self.actions_disponibles && t.is_some(),
            connexions: Connexions {
                telemetrie: self.statut_tele,
                gamelog: if self.gamelog_lu {
                    "lecture"
                } else {
                    "introuvable"
                },
            },
            version_jeu: self.version.clone(),
            lieu,
            solde,
            mission,
            quantum,
            vaisseau,
        }
    }
}

/// « DRAK_Clipper » -> « DRAK Clipper ».
fn lisible(classe: &str) -> String {
    classe.replace('_', " ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use telemetrie::{Lieu as TLieu, Quantum as TQ};

    #[test]
    fn le_game_log_seul_donne_lieu_mission_et_vaisseau() {
        let mut f = Fusion::default();
        f.appliquer_log(&Evenement::BrancheJeu {
            branche: "sc-alpha-5.0.0".into(),
            patch: Some("5.0.0".into()),
        });
        f.appliquer_log(&Evenement::Juridiction { nom: "UEE".into() });
        f.appliquer_log(&Evenement::QuantumRoute {
            vaisseau: "DRAK_Clipper".into(),
            depart: "Nyx I".into(),
            destination_id: "1".into(),
        });
        f.appliquer_log(&Evenement::ContratAccepte {
            mission_id: "m1".into(),
            titre: "Livraison".into(),
            donneur: Some("Bob".into()),
        });
        f.appliquer_log(&Evenement::ObjectifNouveau {
            mission_id: "m1".into(),
            texte: "Aller à A".into(),
        });
        let e = f.etat();
        assert_eq!(e.version_jeu.as_deref(), Some("5.0.0"));
        assert_eq!(e.lieu.as_ref().unwrap().source, "gamelog");
        assert_eq!(e.lieu.unwrap().juridiction.as_deref(), Some("UEE"));
        assert_eq!(e.vaisseau.unwrap().nom, "DRAK Clipper");
        assert_eq!(e.quantum.unwrap().etat, "alignement");
        assert_eq!(
            e.mission.as_ref().unwrap().objectif.as_deref(),
            Some("Aller à A")
        );
        assert!(e.solde.is_none());
        f.appliquer_log(&Evenement::MissionTerminee {
            mission_id: "m1".into(),
            issue: "Complete".into(),
            raison: String::new(),
        });
        assert!(f.etat().mission.is_none());
    }

    #[test]
    fn la_telemetrie_gagne_quand_elle_est_connectee() {
        let mut f = Fusion::default();
        f.appliquer_log(&Evenement::Juridiction { nom: "UEE".into() });
        let apercu = |solde| Apercu {
            en_jeu: true,
            solde: Some(solde),
            lieu: Some(TLieu {
                chemin: vec!["Stanton".into(), "Hurston".into()],
                juridiction: Some("HD".into()),
                armistice: true,
                crime_stat: 0,
            }),
            quantum: Some(TQ {
                etat: "voyage",
                destination: Some("ArcCorp".into()),
                eta_s: Some(42),
                distance_km: Some(1500),
                armement: 1.0,
                calibrage: 1.0,
            }),
            ..Default::default()
        };
        f.appliquer_tele(Some(apercu(1000)));
        // Pas encore connectée : le Game.log reste la source.
        assert_eq!(f.etat().lieu.unwrap().source, "gamelog");
        f.statut_tele = EtatConnexion::Connectee;
        f.appliquer_tele(Some(apercu(1500)));
        let e = f.etat();
        assert_eq!(e.lieu.unwrap().chemin, ["Stanton", "Hurston"]);
        assert_eq!(
            e.solde,
            Some(Solde {
                a_uec: 1500,
                debut_session: Some(1000)
            })
        );
        assert_eq!(e.quantum.unwrap().distance_m, Some(1_500_000));
        let json = serde_json::to_value(f.etat()).unwrap();
        assert_eq!(json["solde"]["aUEC"], 1500);
        assert_eq!(json["connexions"]["telemetrie"], "connectee");
        assert_eq!(json["lieu"]["crimeStat"], 0);
    }
}
