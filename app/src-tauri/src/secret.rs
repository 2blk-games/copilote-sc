//! Mot de passe de télémétrie saisi à la main : coffre de Windows (Gestionnaire d'identification),
//! jamais dans un fichier de l'app.

#[cfg(windows)]
mod imp {
    const SERVICE: &str = "copilote-sc";
    const COMPTE: &str = "telemetrie";

    fn entree() -> keyring::Result<keyring::Entry> {
        keyring::Entry::new(SERVICE, COMPTE)
    }

    pub fn lire() -> Option<String> {
        entree().ok()?.get_password().ok()
    }

    /// Un autre secret de l'app (ex. la clé de l'API Claude), sous son propre nom de compte.
    pub fn lire_compte(compte: &str) -> Option<String> {
        keyring::Entry::new(SERVICE, compte)
            .ok()?
            .get_password()
            .ok()
    }

    /// Chaîne vide : le secret est effacé.
    pub fn ecrire_compte(compte: &str, valeur: &str) -> Result<(), String> {
        let e = keyring::Entry::new(SERVICE, compte).map_err(|e| e.to_string())?;
        if valeur.is_empty() {
            match e.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
                Err(x) => Err(x.to_string()),
            }
        } else {
            e.set_password(valeur).map_err(|e| e.to_string())
        }
    }

    pub fn ecrire(mdp: &str) -> Result<(), String> {
        let e = entree().map_err(|e| e.to_string())?;
        if mdp.is_empty() {
            match e.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
                Err(x) => Err(x.to_string()),
            }
        } else {
            e.set_password(mdp).map_err(|e| e.to_string())
        }
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn lire() -> Option<String> {
        None
    }

    pub fn ecrire(_: &str) -> Result<(), String> {
        Err("coffre de mots de passe disponible seulement sous Windows".into())
    }

    /// Hors Windows (développement, tests) : variable d'environnement COPILOTE_SECRET_<COMPTE>.
    pub fn lire_compte(compte: &str) -> Option<String> {
        std::env::var(format!(
            "COPILOTE_SECRET_{}",
            compte.to_uppercase().replace('-', "_")
        ))
        .ok()
    }

    pub fn ecrire_compte(_: &str, _: &str) -> Result<(), String> {
        Err("coffre de mots de passe disponible seulement sous Windows".into())
    }
}

pub use imp::{ecrire, ecrire_compte, lire, lire_compte};
