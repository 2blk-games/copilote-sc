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
}

pub use imp::{ecrire, lire};
