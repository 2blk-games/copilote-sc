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
use sc_telemetry_client::{stream, ConnectionStatus, Passphrase};
use serde::Serialize;

pub use sc_telemetry_client::stream::{GameTask, Receivers};
pub use sc_telemetry_client::PassphraseError;

/// Adresse par défaut du service de télémétrie du jeu.
pub const ADRESSE: &str = "127.0.0.1:2942";

const ATTRIBUT_PASSPHRASE: &str = "GameTelemetryPassphrase";
/// Option « Game Telemetry Actions » du jeu, telle qu'il l'enregistre dans le profil.
const ATTRIBUT_ACTIONS: &str = "GameTelemetryTriggerActions";

/// Cherche le mot de passe dans le contenu d'un `attributes.xml`. `None` s'il n'y est pas.
pub fn passphrase_dans_xml(xml: &str) -> Option<String> {
    attribut_dans_xml(xml, ATTRIBUT_PASSPHRASE)
}

/// La valeur d'un réglage d'`attributes.xml`, sans les blancs autour. `None` s'il manque ou est vide.
fn attribut_dans_xml(xml: &str, cherche: &str) -> Option<String> {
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
                if attr("name").as_deref() == Some(cherche) {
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

/// Le profil le plus récent laisse-t-il les applications envoyer des actions au jeu ?
pub fn actions_du_profil(canal: &Path) -> bool {
    fichiers_profil(canal)
        .first()
        .and_then(|f| std::fs::read_to_string(f).ok())
        .and_then(|x| attribut_dans_xml(&x, ATTRIBUT_ACTIONS))
        .is_some_and(|v| v == "1")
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

mod apercu;
mod autonomie;
pub mod demo;
mod mesure;
mod sol;
mod vehicules_sol;
pub use apercu::*;
pub use autonomie::{Autonomie, Combinaison, SuiviAutonomie, SORTIES_GARDEES};
pub use mesure::Mesure;
pub use sol::{Approche, Pose, SuiviSol};
pub use vehicules_sol::VehiculeSol;

/// Une action que le jeu accepte de recevoir (liste blanche donnée par le jeu à la connexion).
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ActionJeu {
    pub nom: String,
    pub categorie: String,
    /// L'action peut être maintenue (jusqu'à 10 s).
    pub maintien: bool,
}

/// Les actions déclenchables, si le jeu les autorise (option « Game Telemetry Actions »).
pub fn actions_disponibles(rx: &Receivers) -> Option<Vec<ActionJeu>> {
    let liste = rx.actions.borrow().clone()?;
    Some(
        liste
            .iter()
            .map(|a| ActionJeu {
                nom: a.action_name.clone(),
                categorie: a.category.clone(),
                maintien: a.holdable,
            })
            .collect(),
    )
}

/// Envoie UNE action au jeu. À n'appeler que sur un geste du joueur (licence du SDK, section 4) :
/// jamais depuis une boucle, un minuteur ou un changement d'état.
/// Renvoie le statut du jeu : `ok`, `inconnue`, `carte_inactive`, `trop_rapide`, `echec`,
/// `maintien_interdit`, `bloquee`.
pub async fn declencher_action(
    rx: &Receivers,
    nom: &str,
    maintien_ms: Option<u32>,
) -> Result<&'static str, String> {
    use sc_telemetry_proto::v1::TriggerGameActionStatus as S;
    let lien = rx
        .channel
        .borrow()
        .clone()
        .ok_or("télémétrie non connectée")?;
    let statut =
        sc_telemetry_client::trigger_game_action(&lien, nom, maintien_ms.map(|m| m.min(10_000)))
            .await
            .map_err(|e| e.to_string())?;
    Ok(match statut {
        S::Ok => "ok",
        S::UnknownAction => "inconnue",
        S::MapInactive => "carte_inactive",
        S::RateLimited => "trop_rapide",
        S::HoldNotAllowed => "maintien_interdit",
        S::Filtered => "bloquee",
        S::Failed | S::Unspecified => "echec",
    })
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
