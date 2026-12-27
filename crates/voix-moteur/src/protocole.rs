//! Ce que l'app demande au moteur et ce qu'il répond : une ligne de JSON par message.
//!
//! Le moteur n'a accès ni au jeu ni à Internet. Il ne fait que parler, écouter quand on le lui dit,
//! et rendre le texte entendu. L'enregistrement reste en mémoire et disparaît après la transcription.

use std::io::Write;
use std::path::PathBuf;

use serde::Deserialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Quoi {
    Voix,
    Ecoute,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Bip {
    Ouvert,
    Ferme,
    Compris,
    Refus,
}

fn un() -> f32 {
    1.0
}

#[derive(Debug, Clone, Deserialize)]
pub struct Dire {
    #[serde(default)]
    pub id: u64,
    pub texte: String,
    #[serde(default)]
    pub timbre: i32,
    #[serde(default = "un")]
    pub vitesse: f32,
    #[serde(default = "un")]
    pub volume: f32,
    /// Identifiant de la sortie ; absent = celle de Windows.
    #[serde(default)]
    pub sortie: Option<String>,
    /// Un danger : coupe la phrase en cours et vide la file.
    #[serde(default)]
    pub urgent: bool,
    /// Garder le son sur le disque : la prochaine fois, la phrase part aussitôt.
    #[serde(default)]
    pub garder: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum Ordre {
    Charger {
        quoi: Quoi,
        dossier: PathBuf,
        /// Pour la voix : où garder les phrases déjà fabriquées.
        #[serde(default)]
        reserve: Option<PathBuf>,
    },
    Decharger {
        quoi: Quoi,
    },
    Dire(Dire),
    /// Fabrique des phrases d'avance, quand le moteur n'a rien d'autre à faire.
    Preparer {
        textes: Vec<String>,
        #[serde(default)]
        timbre: i32,
        #[serde(default = "un")]
        vitesse: f32,
    },
    Bip {
        sorte: Bip,
        #[serde(default = "un")]
        volume: f32,
        #[serde(default)]
        sortie: Option<String>,
    },
    Taire,
    Ecouter {
        #[serde(default)]
        micro: Option<String>,
    },
    /// Le bouton est relâché : transcrire.
    Fin,
    /// Fermer le micro sans rien garder.
    Annuler,
    Appareils,
}

/// Un message vers l'app. Une écriture ratée veut dire que l'app est partie : on s'arrête aussi.
pub fn emettre(message: &serde_json::Value) {
    let mut sortie = std::io::stdout().lock();
    if writeln!(sortie, "{message}")
        .and_then(|()| sortie.flush())
        .is_err()
    {
        std::process::exit(0);
    }
}

pub fn erreur(quoi: &str, message: impl std::fmt::Display) {
    emettre(&serde_json::json!({ "ev": "erreur", "quoi": quoi, "message": message.to_string() }));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lire(t: &str) -> Ordre {
        serde_json::from_str(t).unwrap()
    }

    #[test]
    fn les_ordres_se_lisent_avec_leurs_valeurs_d_origine() {
        let Ordre::Dire(d) = lire(r#"{"op":"dire","texte":"Train sorti."}"#) else {
            panic!()
        };
        assert_eq!(
            (d.volume, d.vitesse, d.urgent, d.garder),
            (1.0, 1.0, false, false)
        );
        assert!(matches!(
            lire(r#"{"op":"ecouter"}"#),
            Ordre::Ecouter { micro: None }
        ));
        assert!(matches!(
            lire(r#"{"op":"charger","quoi":"ecoute","dossier":"x"}"#),
            Ordre::Charger {
                quoi: Quoi::Ecoute,
                ..
            }
        ));
        assert!(serde_json::from_str::<Ordre>(r#"{"op":"inconnu"}"#).is_err());
    }
}
