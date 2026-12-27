//! Ce qui empêche vraiment d'écouter, et ce qui n'est qu'un accroc.

use cpal::ErrorKind;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Cause {
    /// Windows interdit le micro aux applications.
    Refuse,
    Debranche,
    /// Un autre programme le garde pour lui seul.
    Occupe,
    /// Ouvert, mais aucun son n'arrive.
    SansSon,
    /// Format que le moteur ne sait pas lire.
    Format,
    Autre,
}

impl Cause {
    pub fn code(self) -> &'static str {
        match self {
            Self::Refuse => "refuse",
            Self::Debranche => "debranche",
            Self::Occupe => "occupe",
            Self::SansSon => "sans_son",
            Self::Format => "format",
            Self::Autre => "autre",
        }
    }

    /// Rouvrir le micro a une chance de suffire.
    pub fn se_retente(self) -> bool {
        matches!(self, Self::Occupe | Self::SansSon | Self::Autre)
    }
}

#[derive(Clone, Debug)]
pub struct Panne {
    pub cause: Cause,
    /// Les mots de Windows, pour chercher la panne.
    pub detail: String,
}

impl Panne {
    pub fn nouvelle(cause: Cause, detail: impl std::fmt::Display) -> Self {
        Self {
            cause,
            detail: detail.to_string(),
        }
    }
}

/// E_ACCESSDENIED : cpal ne le distingue pas, il ne reste que le numéro dans le texte.
const ACCES_REFUSE: [&str; 2] = ["-2147024891", "0x80070005"];

impl From<&cpal::Error> for Panne {
    fn from(e: &cpal::Error) -> Self {
        let detail = e.to_string();
        let cause = match e.kind() {
            ErrorKind::PermissionDenied => Cause::Refuse,
            _ if ACCES_REFUSE.iter().any(|c| detail.contains(c)) => Cause::Refuse,
            ErrorKind::DeviceNotAvailable => Cause::Debranche,
            ErrorKind::DeviceBusy => Cause::Occupe,
            ErrorKind::UnsupportedConfig => Cause::Format,
            _ => Cause::Autre,
        };
        Self { cause, detail }
    }
}

/// Le flux continue après ces signalements : un trou de quelques millisecondes (courant sur le micro
/// d'une webcam USB), une priorité refusée, ou un changement d'appareil que cpal suit tout seul.
pub fn sans_gravite(genre: ErrorKind) -> bool {
    matches!(
        genre,
        ErrorKind::Xrun | ErrorKind::RealtimeDenied | ErrorKind::DeviceChanged
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn un_trou_dans_le_son_n_arrete_pas_l_ecoute() {
        assert!(sans_gravite(ErrorKind::Xrun));
        assert!(sans_gravite(ErrorKind::RealtimeDenied));
        assert!(sans_gravite(ErrorKind::DeviceChanged));
        assert!(!sans_gravite(ErrorKind::DeviceNotAvailable));
        assert!(!sans_gravite(ErrorKind::StreamInvalidated));
        assert!(!sans_gravite(ErrorKind::BackendError));
    }

    #[test]
    fn reconnait_la_cause() {
        let cause = |g, t: &str| Panne::from(&cpal::Error::with_message(g, t.to_owned())).cause;
        assert_eq!(
            cause(
                ErrorKind::BackendError,
                "Access is denied. (os error -2147024891)"
            ),
            Cause::Refuse
        );
        assert_eq!(cause(ErrorKind::DeviceBusy, ""), Cause::Occupe);
        assert_eq!(cause(ErrorKind::DeviceNotAvailable, ""), Cause::Debranche);
        assert_eq!(cause(ErrorKind::BackendError, "autre"), Cause::Autre);
    }
}
