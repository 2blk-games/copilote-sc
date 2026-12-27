//! Ce que le joueur a choisi, gardé en double dans `preferences.json`, à côté de `config.json` (ADR 0036).
//!
//! L'interface range ses choix dans le stockage de la vue web, que Windows n'écrit sur le disque qu'au
//! bout de quelques secondes : une app fermée ou mise à jour juste après un réglage pouvait le perdre.
//! Chaque choix est donc aussi écrit ici, tout de suite, et rendu à l'ouverture suivante.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::State;

const FICHIER: &str = "preferences.json";
/// Au-delà, ce n'est plus un choix du joueur.
const MAX_OCTETS: usize = 4 * 1024 * 1024;

type Choix = BTreeMap<String, String>;

pub struct Memoire {
    fichier: PathBuf,
    choix: Mutex<Choix>,
}

impl Memoire {
    pub fn ouvrir(dossier: &Path) -> Self {
        let fichier = dossier.join(FICHIER);
        let choix = match std::fs::read(&fichier) {
            Ok(octets) => serde_json::from_slice(&octets).unwrap_or_else(|e| {
                // Mis de côté plutôt qu'écrasé : la vue web a peut-être encore les choix, et le fichier se répare.
                crate::signaler!("{FICHIER} illisible : {e}");
                let _ = std::fs::rename(&fichier, fichier.with_extension("illisible.json"));
                Choix::new()
            }),
            Err(_) => Choix::new(),
        };
        Self {
            fichier,
            choix: Mutex::new(choix),
        }
    }

    /// Garde un choix, ou l'oublie avec `None`. N'écrit que si quelque chose change.
    fn garder(&self, cle: String, valeur: Option<String>) -> Result<(), String> {
        if !cle.starts_with("copilote.") || valeur.as_ref().is_some_and(|v| v.len() > MAX_OCTETS) {
            return Err("choix refusé".into());
        }
        let mut choix = self.choix.lock().unwrap();
        if choix.get(&cle) == valeur.as_ref() {
            return Ok(());
        }
        let avant = match valeur {
            Some(v) => choix.insert(cle.clone(), v),
            None => choix.remove(&cle),
        };
        ecrire(&self.fichier, &choix).inspect_err(|_| {
            // Rien n'est sur le disque : le prochain essai ne doit pas croire que c'est fait.
            match avant {
                Some(v) => choix.insert(cle.clone(), v),
                None => choix.remove(&cle),
            };
        })
    }
}

fn ecrire(fichier: &Path, choix: &Choix) -> Result<(), String> {
    let octets = serde_json::to_vec_pretty(choix).map_err(|e| e.to_string())?;
    if let Some(d) = fichier.parent() {
        std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
    }
    let tmp = fichier.with_extension("json.tmp");
    std::fs::write(&tmp, octets)
        .and_then(|()| std::fs::rename(&tmp, fichier))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn lire_preferences(m: State<Memoire>) -> Choix {
    m.choix.lock().unwrap().clone()
}

/// Synchrone exprès : deux écritures de suite s'exécutent dans l'ordre où l'interface les a demandées.
#[tauri::command]
pub fn garder_preference(
    m: State<Memoire>,
    cle: String,
    valeur: Option<String>,
) -> Result<(), String> {
    m.garder(cle, valeur)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dossier(nom: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("copilote-memoire-{nom}-{}", std::process::id()));
        std::fs::remove_dir_all(&d).ok();
        d
    }

    #[test]
    fn un_choix_survit_a_la_fermeture() {
        let d = dossier("survit");
        let m = Memoire::ouvrir(&d);
        m.garder("copilote.voix.v1".into(), Some("{\"active\":false}".into()))
            .unwrap();
        m.garder("copilote.nav.v1".into(), Some("{}".into()))
            .unwrap();
        m.garder("copilote.nav.v1".into(), None).unwrap();
        let relu = Memoire::ouvrir(&d).choix.into_inner().unwrap();
        assert_eq!(
            relu.into_iter().collect::<Vec<_>>(),
            [(
                "copilote.voix.v1".to_owned(),
                "{\"active\":false}".to_owned()
            )]
        );
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn un_fichier_abime_est_mis_de_cote() {
        let d = dossier("abime");
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join(FICHIER), "{\"copilote.voix").unwrap();
        let m = Memoire::ouvrir(&d);
        assert!(m.choix.lock().unwrap().is_empty());
        assert!(d.join("preferences.illisible.json").is_file());
        m.garder("copilote.a".into(), Some("1".into())).unwrap();
        assert_eq!(Memoire::ouvrir(&d).choix.lock().unwrap().len(), 1);
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn une_cle_etrangere_est_refusee() {
        let m = Memoire::ouvrir(&dossier("etrangere"));
        assert!(m.garder("autre".into(), Some("1".into())).is_err());
    }
}
