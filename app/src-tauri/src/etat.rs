//! L'état en direct affiché par l'interface (`EtatDirect`, même forme que
//! `packages/domaine/src/etat.ts`). Il fusionne deux vues :
//! - celle du Game.log, toujours disponible mais pauvre ;
//! - celle de la télémétrie, riche, qui gagne dès qu'elle est connectée et en jeu.

use std::collections::HashMap;

use gamelog::{Evenement, LigneLue};
use serde::Serialize;
use telemetrie::{
    Alarmes, Apercu, Approche, Armes, Autonomie, EtatConnexion, Pied, Pose, VehiculeSol, Vol,
};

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
    /// Tous les contrats en cours (Game.log), suivis ou non.
    pub contrats: Vec<ContratEnCours>,
    pub quantum: Option<Quantum>,
    pub vaisseau: Option<Vaisseau>,
    /// Véhicule au sol où le joueur est assis (télémétrie). Souvent sans `vaisseau` : le jeu ne l'envoie pas.
    pub vehicule_sol: Option<VehiculeSol>,
    pub pied: Option<Pied>,
    /// Temps restants estimés ; `None` si le joueur n'en veut pas.
    pub autonomie: Option<Autonomie>,
    /// Les pièces d'armure portées (Game.log) ; `None` tant que le jeu n'a pas annoncé le personnage.
    pub tenue: Option<Vec<PiecePortee>>,
    /// Les blessures que le jeu a signalées et qui ne sont pas encore soignées (Game.log).
    pub blessures: Vec<Blessure>,
    pub vol: Option<Vol>,
    /// Près du sol, aux commandes : hauteur sous le train et vitesse de descente.
    pub approche: Option<Approche>,
    /// Le dernier posé de la partie, mesuré au contact.
    pub dernier_pose: Option<Pose>,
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

/// Une partie du corps blessée.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Blessure {
    /// `tete`, `torse`, `bras_gauche`, `bras_droit`, `jambe_gauche` ou `jambe_droite`.
    pub partie: &'static str,
    /// 1 légère, 2 modérée, 3 grave.
    pub gravite: u8,
    /// Heure du signalement (ms depuis l'époque Unix, heure du Game.log).
    pub vue_le: i64,
}

/// Une pièce portée : où elle est, et sa classe dans le jeu (couleur comprise).
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PiecePortee {
    /// `combinaison`, `casque`, `torse`, `bras`, `jambes` ou `sac`.
    pub emplacement: &'static str,
    pub classe: String,
}

/// Du casque aux jambes : l'ordre de la tenue ne dépend pas de celui du journal.
const EMPLACEMENTS: [&str; 6] = ["casque", "torse", "bras", "jambes", "sac", "combinaison"];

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

/// Un contrat accepté. `contrat_id` le relie aux récompenses du paquet `missions.json` ; il manque
/// tant que le jeu n'a affiché aucun repère pour lui.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContratEnCours {
    pub mission_id: String,
    pub contrat_id: Option<String>,
    pub titre: Option<String>,
    pub donneur: Option<String>,
    pub objectif: Option<String>,
    /// Tous les objectifs annoncés par le jeu, dans l'ordre.
    pub objectifs: Vec<Objectif>,
    /// Où le jeu a posé des repères pour ce contrat, sans doublon.
    pub reperes: Vec<Repere>,
    /// Articles achetés en boutique depuis que le contrat est suivi (identifiant du jeu, quantité).
    pub achats: Vec<Achat>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Objectif {
    pub id: Option<String>,
    pub texte: String,
    pub fait: bool,
}

/// Position en mètres : repère du système pour une station, de l'astre pour un lieu au sol.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Repere {
    pub objectif_id: String,
    pub position: [f64; 3],
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Achat {
    pub objet: String,
    pub quantite: u32,
}

/// Au-delà, le jeu pose un repère par cible ou par caisse : la liste n'aiderait plus.
const MAX_REPERES: usize = 24;

impl ContratEnCours {
    fn annoncer(&mut self, texte: &str, id: Option<&String>) {
        self.objectif = Some(texte.to_owned());
        let connu = self.objectifs.iter_mut().find(|o| match id {
            Some(_) => o.id.as_ref() == id,
            None => o.texte == texte,
        });
        match connu {
            // Le jeu réannonce un objectif quand son compteur ou son lieu change.
            Some(o) => o.texte = texte.to_owned(),
            None => self.objectifs.push(Objectif {
                id: id.cloned(),
                texte: texte.to_owned(),
                fait: false,
            }),
        }
    }

    fn terminer(&mut self, quel: impl Fn(&Objectif) -> bool) {
        for o in self.objectifs.iter_mut().filter(|o| quel(o)) {
            o.fait = true;
        }
        if let Some(o) = self.objectifs.iter().find(|o| !o.fait) {
            self.objectif = Some(o.texte.clone());
        }
    }

    fn reperer(&mut self, objectif_id: &str, position: [f64; 3]) {
        let connu = self.reperes.iter().any(|r| {
            r.objectif_id == objectif_id
                && r.position
                    .iter()
                    .zip(position)
                    .all(|(a, b)| (a - b).abs() < 100.0)
        });
        if !connu && self.reperes.len() < MAX_REPERES {
            self.reperes.push(Repere {
                objectif_id: objectif_id.to_owned(),
                position,
            });
        }
    }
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
    contrats: Vec<ContratEnCours>,
    vaisseau: Option<String>,
    commerce: Option<Commerce>,
    /// Emplacement -> (classe, identifiant de l'objet).
    tenue: Option<HashMap<&'static str, (String, String)>>,
    blessures: Vec<Blessure>,
}

#[derive(Debug)]
pub struct Fusion {
    log: VueLog,
    tele: Option<Apercu>,
    pub statut_tele: EtatConnexion,
    pub gamelog_lu: bool,
    version: Option<String>,
    /// Numéro complet du jeu qui a écrit ce journal (`5.0.205.51942`).
    build: Option<String>,
    solde_debut: Option<i64>,
    pub demo: bool,
    pub actions_disponibles: bool,
    /// Temps restants estimés à partir des dernières trames.
    pub autonomie: Option<Autonomie>,
    pub approche: Option<Approche>,
    pub dernier_pose: Option<Pose>,
}

impl Default for Fusion {
    fn default() -> Self {
        Self {
            log: VueLog::default(),
            tele: None,
            statut_tele: EtatConnexion::Inactive,
            gamelog_lu: false,
            version: None,
            build: None,
            solde_debut: None,
            demo: false,
            actions_disponibles: false,
            autonomie: None,
            approche: None,
            dernier_pose: None,
        }
    }
}

impl VueLog {
    fn contrat(&mut self, mission_id: &str) -> &mut ContratEnCours {
        let i = self
            .contrats
            .iter()
            .position(|c| c.mission_id == mission_id)
            .unwrap_or_else(|| {
                self.contrats.push(ContratEnCours {
                    mission_id: mission_id.to_owned(),
                    ..Default::default()
                });
                self.contrats.len() - 1
            });
        &mut self.contrats[i]
    }
}

impl Fusion {
    /// Faux si la ligne n'apprend rien au journal : le jeu réécrit le type d'un contrat à chaque repère
    /// affiché (des dizaines de fois), l'état de chaque objectif, même caché, et annonce chaque objet
    /// pris en main, armes comprises. À demander avant `appliquer_ligne`, qui, lui, reçoit toutes les lignes.
    pub fn a_journaliser(&self, l: &LigneLue) -> bool {
        let porte = |id: &String| {
            self.log
                .tenue
                .as_ref()
                .is_some_and(|t| t.values().any(|(_, o)| o == id))
        };
        match &l.evenement {
            Evenement::ContratIdentifie {
                mission_id,
                contrat_id,
                ..
            } => {
                !self.log.contrats.iter().any(|c| {
                    c.mission_id == *mission_id && c.contrat_id.as_ref() == Some(contrat_id)
                })
            }
            Evenement::ObjectifEtat { .. } => false,
            Evenement::ArmurePortee { objet, .. } => !porte(objet),
            Evenement::ObjetDetache { objet } => porte(objet),
            _ => true,
        }
    }

    pub fn build(&self) -> Option<&str> {
        self.build.as_deref()
    }

    pub fn version(&self) -> Option<&str> {
        self.version.as_deref()
    }

    /// Applique un événement du Game.log.
    /// Applique une ligne lue (avec son heure, utile pour le commerce).
    pub fn appliquer_ligne(&mut self, l: &LigneLue) {
        let (signe, genre, scu) = match &l.evenement {
            Evenement::AchatMarchandise { quantite_scu, .. } => (1.0, "achat", *quantite_scu),
            Evenement::VenteMarchandise { quantite_scu, .. } => (-1.0, "vente", *quantite_scu),
            Evenement::Blessure { partie, gravite } => {
                let b = &mut self.log.blessures;
                b.retain(|b| b.partie != *partie);
                if *gravite > 0 {
                    b.push(Blessure {
                        partie,
                        gravite: *gravite,
                        vue_le: l.ts_ms,
                    });
                }
                return;
            }
            _ => return self.appliquer_log(&l.evenement),
        };
        let avant = self.log.commerce.as_ref().map_or(0.0, |c| c.scu_a_bord);
        self.log.commerce = Some(Commerce {
            scu_a_bord: (avant + signe * scu).max(0.0),
            dernier: genre,
            dernier_le: l.ts_ms,
        });
    }

    /// Retire une blessure : le jeu n'écrit pas toujours qu'elle est guérie.
    pub fn soigner(&mut self, partie: &str) {
        self.log.blessures.retain(|b| b.partie != partie);
    }

    pub fn appliquer_log(&mut self, e: &Evenement) {
        let v = &mut self.log;
        match e {
            Evenement::VersionJeu { version } => self.build = Some(version.clone()),
            Evenement::BrancheJeu { patch: Some(p), .. } => self.version = Some(p.clone()),
            Evenement::EntreeUnivers => {
                // Nouvelle session : le gain de session repart de zéro.
                self.solde_debut = None;
                // Une blessure, elle, suit le personnage d'une connexion à l'autre.
                *v = VueLog {
                    blessures: std::mem::take(&mut v.blessures),
                    ..Default::default()
                };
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
                let c = v.contrat(mission_id);
                c.titre = Some(titre.clone());
                c.donneur = donneur.clone();
            }
            Evenement::ContratIdentifie {
                mission_id,
                contrat_id,
                objectif_id,
                position,
                ..
            } => {
                let c = v.contrat(mission_id);
                c.contrat_id = Some(contrat_id.clone());
                if let Some((id, p)) = objectif_id.as_ref().zip(*position) {
                    c.reperer(id, p);
                }
            }
            Evenement::ObjectifEtat {
                mission_id,
                objectif_id,
                etat,
            } => {
                if etat == "completed" {
                    if let Some(c) = v.contrats.iter_mut().find(|c| c.mission_id == *mission_id) {
                        c.terminer(|o| o.id.as_ref() == Some(objectif_id));
                    }
                }
            }
            // Cette notification ne donne pas la mission sur sa ligne : le texte suffit à la retrouver.
            Evenement::ObjectifTermine { texte } => {
                for c in &mut v.contrats {
                    c.terminer(|o| o.texte == *texte);
                }
            }
            Evenement::AchatBoutique {
                objet, quantite, ..
            } => {
                for c in &mut v.contrats {
                    match c.achats.iter_mut().find(|a| a.objet == *objet) {
                        Some(a) => a.quantite += quantite,
                        None => c.achats.push(Achat {
                            objet: objet.clone(),
                            quantite: *quantite,
                        }),
                    }
                }
            }
            Evenement::ObjectifNouveau {
                mission_id,
                texte,
                objectif_id,
            } => {
                if let Some(c) = v.contrats.iter_mut().find(|c| c.mission_id == *mission_id) {
                    c.annoncer(texte, objectif_id.as_ref());
                }
                if let Some((_, m)) = v.mission.as_mut().filter(|(id, _)| id == mission_id) {
                    m.objectif = Some(texte.clone());
                }
            }
            Evenement::MissionTerminee { mission_id, .. } => {
                v.contrats.retain(|c| c.mission_id != *mission_id);
                if v.mission.as_ref().is_some_and(|(id, _)| id == mission_id) {
                    v.mission = None;
                }
            }
            Evenement::SoinLit { parties } => v.blessures.retain(|b| !parties.contains(&b.partie)),
            Evenement::Mort => v.blessures.clear(),
            Evenement::CorpsRecree => v.tenue = Some(HashMap::new()),
            Evenement::ArmurePortee {
                emplacement,
                classe,
                objet,
            } => {
                v.tenue
                    .get_or_insert_default()
                    .insert(emplacement, (classe.clone(), objet.clone()));
            }
            Evenement::ObjetDetache { objet } => {
                if let Some(t) = v.tenue.as_mut() {
                    t.retain(|_, (_, o)| o != objet);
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

    /// Faux seulement si le jeu a annoncé la tenue et qu'elle n'a pas de casque.
    pub fn casque_possible(&self) -> bool {
        self.log
            .tenue
            .as_ref()
            .is_none_or(|t| t.contains_key("casque"))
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
            vehicule_sol: t.and_then(|t| t.vehicule_sol.clone()),
            pied: t.and_then(|t| t.pied.clone()),
            autonomie: t.and(self.autonomie.clone()),
            tenue: l.tenue.as_ref().map(|t| {
                EMPLACEMENTS
                    .iter()
                    .filter_map(|e| {
                        t.get(e).map(|(classe, _)| PiecePortee {
                            emplacement: e,
                            classe: classe.clone(),
                        })
                    })
                    .collect()
            }),
            blessures: l.blessures.clone(),
            vol: t.and_then(|t| t.vol.clone()),
            approche: t.and_then(|_| self.approche.clone()),
            dernier_pose: self.dernier_pose.clone(),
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
            contrats: l.contrats.clone(),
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
            objectif_id: None,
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
    fn les_contrats_en_cours_gardent_leur_type_jusqu_a_la_fin() {
        let ligne = |evenement| LigneLue {
            ts_ms: 1,
            regle: "test",
            evenement,
        };
        let repere = |m: &str| {
            ligne(Evenement::ContratIdentifie {
                mission_id: m.into(),
                generateur: "G".into(),
                contrat: "C".into(),
                contrat_id: "def".into(),
                objectif_id: None,
                position: None,
            })
        };
        let mut f = Fusion::default();
        // Le repère arrive quelques millisecondes avant « Contract Accepted ».
        assert!(f.a_journaliser(&repere("m1")));
        f.appliquer_ligne(&repere("m1"));
        assert!(!f.a_journaliser(&repere("m1")));
        assert!(f.a_journaliser(&repere("m2")));
        for m in ["m1", "m2"] {
            f.appliquer_log(&Evenement::ContratAccepte {
                mission_id: m.into(),
                titre: m.into(),
                donneur: None,
            });
        }
        let c = f.etat().contrats;
        assert_eq!(c.len(), 2);
        assert_eq!(c[0].contrat_id.as_deref(), Some("def"));
        assert_eq!(c[0].titre.as_deref(), Some("m1"));
        assert_eq!(c[1].contrat_id, None);
        f.appliquer_log(&Evenement::MissionTerminee {
            mission_id: "m1".into(),
            issue: "Complete".into(),
            raison: String::new(),
        });
        assert_eq!(f.etat().contrats.len(), 1);
    }

    #[test]
    fn un_contrat_garde_tous_ses_objectifs_ses_reperes_et_les_achats() {
        let mut f = Fusion::default();
        let mut journalisees = Vec::new();
        for l in include_str!("../../../fixtures/gamelog/5.0.0-mission-fr.log").lines() {
            let l = gamelog::analyser_ligne(l).expect("ligne connue");
            if matches!(l.evenement, Evenement::MissionTerminee { .. }) {
                break;
            }
            if f.a_journaliser(&l) {
                journalisees.push(l.regle);
            }
            f.appliquer_ligne(&l);
            if matches!(l.evenement, Evenement::ContratIdentifie { .. }) {
                f.appliquer_ligne(&l);
            }
        }
        assert!(!journalisees.contains(&"objectif_etat"));
        let c = &f.etat().contrats[0];
        assert_eq!(c.titre.as_deref(), Some("Très Faim"));
        let faits: Vec<_> = c.objectifs.iter().map(|o| o.fait).collect();
        assert_eq!(faits, [false, true]);
        // L'objectif affiché est le premier qui reste à faire.
        assert_eq!(
            c.objectif.as_deref(),
            Some("Besoin de 0/1 Smoothie Fruits rouges")
        );
        assert_eq!(c.reperes.len(), 1, "un repère répété ne compte qu'une fois");
        assert_eq!(
            c.achats,
            [Achat {
                objet: "0794d4f6-1e8b-4ad4-afea-df58458ef5e9".into(),
                quantite: 1
            }]
        );
    }

    #[test]
    fn les_blessures_durent_jusqu_au_soin_ou_a_la_mort() {
        let mut f = Fusion::default();
        let mut lire = |evenement: Evenement| {
            f.appliquer_ligne(&LigneLue {
                ts_ms: 5,
                regle: "essai",
                evenement,
            });
            f.etat()
                .blessures
                .iter()
                .map(|b| (b.partie, b.gravite))
                .collect::<Vec<_>>()
        };
        let blesse = |partie, gravite| Evenement::Blessure { partie, gravite };
        lire(blesse("bras_gauche", 1));
        assert_eq!(lire(blesse("bras_gauche", 3)), [("bras_gauche", 3)]);
        lire(blesse("torse", 2));
        // Se reconnecter ne guérit pas.
        assert_eq!(lire(Evenement::EntreeUnivers).len(), 2);
        let soin = Evenement::SoinLit {
            parties: vec!["bras_gauche"],
        };
        assert_eq!(lire(soin), [("torse", 2)]);
        assert_eq!(lire(blesse("torse", 0)), []);
        lire(blesse("tete", 1));
        assert_eq!(lire(Evenement::Mort), []);
    }

    #[test]
    fn la_tenue_suit_le_journal() {
        // Suite de lignes réelles (pseudo et identifiants retirés) : menu, entrée en jeu, casque en main.
        let ligne = |classe: &str, id: &str, etat: &str, port: &str| {
            format!("<2026-12-23T21:29:14.775Z> [Notice] <AttachmentReceived> Player[Joueur] Attachment[{classe}_{id}, {classe}, {id}] Status[{etat}] Port[{port}] Elapsed[0.0] [Team_CoreGameplayFeatures][Inventory]")
        };
        let casque = "outlaw_legacy_armor_light_helmet_01_04_04";
        let torse = "cds_combat_medium_core_04_01_01";
        let mut f = Fusion::default();
        let mut lire = |l: &str| {
            if let Some(l) = gamelog::analyser_ligne(l) {
                f.appliquer_ligne(&l);
            }
            f.etat()
                .tenue
                .map(|t| t.iter().map(|p| p.emplacement).collect::<Vec<_>>())
        };
        let p = "persistent";
        // Le personnage du menu ne compte pas.
        assert_eq!(
            lire(&ligne(
                "body_01_noMagicPocket",
                "200000000218",
                p,
                "Body_ItemPort"
            )),
            None
        );
        assert_eq!(
            lire(&ligne(
                "rsi_odyssey_undersuit_01_01_01",
                "200000000221",
                p,
                "Armor_Undersuit"
            )),
            None
        );
        let corps = ligne("body_01_noMagicPocket", "1000000000001", p, "Body_ItemPort");
        assert_eq!(lire(&corps), Some(vec![]));
        lire(&ligne(torse, "1000000000002", p, "Armor_Torso"));
        let casque_mis = ligne(casque, "1000000000003", p, "Armor_Helmet");
        assert_eq!(lire(&casque_mis), Some(vec!["casque", "torse"]));
        // Un aperçu ne change rien, une arme en main non plus.
        lire(&ligne("Default", "1000000000009", "local", "Armor_Torso"));
        lire(&ligne(
            "behr_rifle_ballistic_01",
            "1000000000008",
            p,
            "weapon_attach_hand_right",
        ));
        assert_eq!(lire(&casque_mis), Some(vec!["casque", "torse"]));
        assert_eq!(
            lire(&ligne(
                casque,
                "1000000000003",
                p,
                "weapon_attach_hand_left"
            )),
            Some(vec!["torse"])
        );
        assert_eq!(lire(&casque_mis), Some(vec!["casque", "torse"]));
        assert_eq!(
            lire(&format!("<2026-12-20T20:10:36.382Z> [Notice] <Add Inventory Management Move> New Request[91] Player[Joueur] Type[Store] SourceInventory[1:Container:0] TargetInventory[2:Container:0] ItemClass[{torse}] StoredEntity[{torse}_1000000000002] LocallyDetached[Yes] LocalAttached[NULL, ] PendingMoves[1, ]")),
            Some(vec!["casque"])
        );
        // Réapparition : tout repart de zéro.
        assert_eq!(lire(&corps), Some(vec![]));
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
