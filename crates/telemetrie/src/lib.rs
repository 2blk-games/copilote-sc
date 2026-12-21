//! Connecteur de télémétrie officielle de Star Citizen (SDK CIG, `sc.game.telemetry.v1`).
//!
//! - [`passphrase_du_profil`] lit le mot de passe enregistré par le jeu dans
//!   `USER\Client\<n>\Profiles\default\attributes.xml` (comme le plugin StarDeck de CIG).
//! - [`demarrer`] lance la tâche du SDK, qui se connecte et se reconnecte toute seule.
//! - [`Apercu::depuis_trame`] réduit une trame (20 par seconde) à ce que l'app affiche ; l'app
//!   compare les aperçus et ne fait rien quand rien n'a changé.
//!
//! Licence du SDK : on ne fait que lire. Aucune action n'est envoyée au jeu par ce module.

use std::path::{Path, PathBuf};

use quick_xml::events::Event;
use sc_telemetry_client::{stream, ConnectionStatus, ContractLatch, Passphrase};
use sc_telemetry_proto::v1::{QuantumTravelState, TelemetryStreamResponse};
use serde::Serialize;

pub use sc_telemetry_client::stream::{GameTask, Receivers};
pub use sc_telemetry_client::PassphraseError;

/// Adresse par défaut du service de télémétrie du jeu.
pub const ADRESSE: &str = "127.0.0.1:2942";

const ATTRIBUT_PASSPHRASE: &str = "GameTelemetryPassphrase";

/// Cherche le mot de passe dans le contenu d'un `attributes.xml`. `None` s'il n'y est pas.
pub fn passphrase_dans_xml(xml: &str) -> Option<String> {
    let mut lecteur = quick_xml::Reader::from_str(xml);
    loop {
        match lecteur.read_event() {
            Ok(Event::Start(b) | Event::Empty(b)) if b.name().as_ref() == b"Attr" => {
                let attr = |nom: &str| {
                    b.try_get_attribute(nom)
                        .ok()
                        .flatten()
                        .and_then(|a| a.unescape_value().ok().map(|v| v.into_owned()))
                };
                if attr("name").as_deref() == Some(ATTRIBUT_PASSPHRASE) {
                    return attr("value")
                        .map(|v| v.trim().to_owned())
                        .filter(|v| !v.is_empty());
                }
            }
            Ok(Event::Eof) | Err(_) => return None,
            Ok(_) => {}
        }
    }
}

/// Les `attributes.xml` des profils d'un canal (`...\StarCitizen\LIVE`), le plus récent d'abord.
pub fn fichiers_profil(canal: &Path) -> Vec<PathBuf> {
    let Some(clients) = sous_dossier(canal, "USER").and_then(|u| sous_dossier(&u, "Client")) else {
        return Vec::new();
    };
    let Ok(entrees) = std::fs::read_dir(clients) else {
        return Vec::new();
    };
    let mut v: Vec<_> = entrees
        .flatten()
        .filter_map(|c| {
            let f = sous_dossier(&c.path(), "Profiles")
                .and_then(|p| sous_dossier(&p, "default"))
                .map(|d| d.join("attributes.xml"))?;
            let date = std::fs::metadata(&f).and_then(|m| m.modified()).ok()?;
            Some((date, f))
        })
        .collect();
    v.sort_by_key(|e| std::cmp::Reverse(e.0));
    v.into_iter().map(|(_, f)| f).collect()
}

fn sous_dossier(dossier: &Path, nom: &str) -> Option<PathBuf> {
    std::fs::read_dir(dossier)
        .ok()?
        .flatten()
        .find(|e| e.file_name().to_string_lossy().eq_ignore_ascii_case(nom))
        .map(|e| e.path())
}

/// Le mot de passe enregistré par le jeu dans le profil du canal, s'il y en a un.
pub fn passphrase_du_profil(canal: &Path) -> Option<String> {
    fichiers_profil(canal).iter().find_map(|f| {
        std::fs::read_to_string(f)
            .ok()
            .and_then(|x| passphrase_dans_xml(&x))
    })
}

/// Vérifie un mot de passe collé à la main (ASCII imprimable, longueur maximale).
pub fn verifier_passphrase(texte: &str) -> Result<Option<Passphrase>, PassphraseError> {
    Passphrase::parse(texte)
}

/// Lance la connexion (avec reconnexion automatique). À appeler dans un runtime tokio.
/// Pour changer de mot de passe : `abort()` la tâche et en relancer une.
pub fn demarrer(adresse: &str, passphrase: Option<Passphrase>) -> (GameTask, Receivers) {
    let (envoi, reception) = stream::channels();
    let tache = stream::spawn(
        stream::Dial {
            addr: adresse.to_owned(),
            passphrase,
            after_rejection: false,
            fast_until: None,
        },
        envoi,
    );
    (tache, reception)
}

/// État de la connexion, tel que l'interface l'affiche.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EtatConnexion {
    Inactive,
    Connexion,
    Connectee,
    Refusee,
    Deconnectee,
}

impl From<&ConnectionStatus> for EtatConnexion {
    fn from(s: &ConnectionStatus) -> Self {
        match s {
            ConnectionStatus::Connecting => Self::Connexion,
            ConnectionStatus::Connected => Self::Connectee,
            ConnectionStatus::Unauthenticated => Self::Refusee,
            ConnectionStatus::Disconnected { .. } | ConnectionStatus::Stale => Self::Deconnectee,
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Lieu {
    /// Du plus large au plus précis : système, planète, lune, lieu.
    pub chemin: Vec<String>,
    pub juridiction: Option<String>,
    pub armistice: bool,
    pub crime_stat: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Quantum {
    /// `off`, `pret`, `alignement`, `voyage`, `refroidissement`.
    pub etat: &'static str,
    pub destination: Option<String>,
    /// Arrondi à la seconde : inutile de redessiner pour des dixièmes.
    pub eta_s: Option<u32>,
    /// Arrondi au kilomètre.
    pub distance_km: Option<u64>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Mission {
    pub titre: String,
    pub donneur: String,
    pub objectif: Option<String>,
    pub faits: u32,
    pub total: u32,
    pub fin_le_ms: Option<i64>,
}

/// Ce que l'app garde d'une trame. Égal d'une trame à l'autre tant que rien de visible ne change.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Apercu {
    pub en_jeu: bool,
    pub menu_ouvert: bool,
    pub solde: Option<i64>,
    pub lieu: Option<Lieu>,
    pub quantum: Option<Quantum>,
    pub vaisseau: Option<String>,
    pub mission: Option<Mission>,
}

impl Apercu {
    pub fn depuis_trame(trame: &TelemetryStreamResponse, contrat: &ContractLatch) -> Self {
        use sc_telemetry_proto::v1::GameState;
        let jeu = trame.game.as_ref();
        let etat = trame.actor.as_ref().and_then(|a| a.state.as_ref());
        let lieu = etat.and_then(|s| {
            let l = s.location.as_ref()?;
            Some(Lieu {
                chemin: l.hierarchy.iter().map(|n| n.display_name.clone()).collect(),
                juridiction: l.jurisdiction.as_ref().map(|j| j.display_name.clone()),
                armistice: l.armistice_zone,
                crime_stat: s.crime_stat,
            })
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
            solde: etat.map(|s| s.uec_balance),
            lieu,
            quantum,
            vaisseau: vehicule.map(|v| v.name.clone()).filter(|n| !n.is_empty()),
            mission,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lit_le_mot_de_passe_du_profil() {
        let xml = r#"<Attributes Version="35">
 <Attr name="Other" value="x"/>
 <Attr name="GameTelemetryPassphrase" value="pilote&amp;vanguard"/>
</Attributes>"#;
        assert_eq!(passphrase_dans_xml(xml).as_deref(), Some("pilote&vanguard"));
        assert_eq!(
            passphrase_dans_xml(
                r#"<Attributes><Attr name="GameTelemetryPassphrase" value="  "/></Attributes>"#
            ),
            None
        );
        assert_eq!(passphrase_dans_xml("<Attributes/>"), None);
        assert_eq!(passphrase_dans_xml("pas du xml <<<"), None);
    }

    #[test]
    fn trouve_le_profil_sur_le_disque() {
        let canal = std::env::temp_dir()
            .join(format!("tele-test-{}", std::process::id()))
            .join("LIVE");
        let profil = canal.join("user/client/0/Profiles/default");
        std::fs::create_dir_all(&profil).unwrap();
        std::fs::write(
            profil.join("attributes.xml"),
            r#"<Attributes><Attr name="GameTelemetryPassphrase" value="abc"/></Attributes>"#,
        )
        .unwrap();
        assert_eq!(passphrase_du_profil(&canal).as_deref(), Some("abc"));
        std::fs::remove_dir_all(canal.parent().unwrap()).ok();
    }
}
