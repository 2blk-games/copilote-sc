//! Deux canaux de mise à jour (ADR 0037) : la version publique, pour tout le monde, et les versions de
//! test, seulement pour qui les a demandées. Rien ne se télécharge ici : l'interface reçoit la version
//! trouvée et l'installe par le greffon officiel, sur un clic.

use std::path::{Path, PathBuf};
use std::time::Duration;

use semver::Version;
use serde::Serialize;
use tauri::{Manager, ResourceId, Webview};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::config::{dossier_donnees_defaut, Config};

/// Adresse fixe, réécrite par la CI à chaque version de test. L'adresse publique est dans `tauri.conf.json`.
const CANAL_TEST: &str =
    "https://github.com/2blk-games/copilote-sc/releases/download/canal-essai/latest.json";
const ATTENTE: Duration = Duration::from_secs(15);

/// Ce que le greffon de mise à jour attend pour construire son objet `Update` côté interface.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionTrouvee {
    rid: ResourceId,
    current_version: String,
    version: String,
    body: Option<String>,
    raw_json: serde_json::Value,
}

fn remettre(fenetre: &Webview, u: Update) -> VersionTrouvee {
    VersionTrouvee {
        current_version: u.current_version.clone(),
        version: u.version.clone(),
        body: u.body.clone(),
        raw_json: u.raw_json.clone(),
        rid: fenetre.resources_table().add(u),
    }
}

async fn chercher(
    fenetre: &Webview,
    test: bool,
    meme_plus_ancienne: bool,
) -> Result<Option<Update>, String> {
    let mut b = fenetre.updater_builder().timeout(ATTENTE);
    if test {
        let adresse = CANAL_TEST.parse().expect("adresse du canal de test");
        b = b.endpoints(vec![adresse]).map_err(|e| e.to_string())?;
    }
    if meme_plus_ancienne {
        b = b.version_comparator(|installee, trouvee| trouvee.version != installee);
    }
    let greffon = b.build().map_err(|e| e.to_string())?;
    greffon.check().await.map_err(|e| e.to_string())
}

/// La plus récente des deux réponses. Une seule adresse muette ne cache pas l'autre ; les deux, si.
fn choisir<T>(
    publique: Result<Option<T>, String>,
    test: Result<Option<T>, String>,
    numero: impl Fn(&T) -> &str,
) -> Result<Option<T>, String> {
    match (publique, test) {
        (Err(e), Err(_) | Ok(None)) | (Ok(None), Err(e)) => Err(e),
        (Ok(Some(p)), Ok(Some(t))) => {
            let lire = |x: &T| Version::parse(numero(x)).ok();
            Ok(Some(if lire(&t) > lire(&p) { t } else { p }))
        }
        (Ok(p), Ok(t)) => Ok(p.or(t)),
        (Ok(p), Err(_)) => Ok(p),
        (Err(_), Ok(t)) => Ok(t),
    }
}

/// Une version plus récente que celle installée. Les versions de test ne comptent que si `essais`.
#[tauri::command]
pub async fn version_chercher(
    fenetre: Webview,
    essais: bool,
) -> Result<Option<VersionTrouvee>, String> {
    let publique = chercher(&fenetre, false, false).await;
    let trouvee = if essais {
        let test = chercher(&fenetre, true, false).await;
        choisir(publique, test, |u| &u.version)?
    } else {
        publique?
    };
    Ok(trouvee.map(|u| remettre(&fenetre, u)))
}

/// La version publique du moment, même plus ancienne que la version de test installée.
#[tauri::command]
pub async fn version_publique(fenetre: Webview) -> Result<Option<VersionTrouvee>, String> {
    let u = chercher(&fenetre, false, true).await?;
    Ok(u.map(|u| remettre(&fenetre, u)))
}

fn copier_dossier(de: &Path, vers: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(vers)?;
    for e in std::fs::read_dir(de)?.flatten() {
        // Un fichier tenu par la vue web (son verrou) ne doit pas empêcher de copier les autres.
        let _ = std::fs::copy(e.path(), vers.join(e.file_name()));
    }
    Ok(())
}

/// En passant de la version publique à une version de test, garde une copie des réglages et du journal
/// dans `<données de l'app>/avant-essai/`. À appeler avant d'ouvrir le journal. Une copie ratée se note
/// et n'empêche pas l'app de démarrer.
pub fn garder_avant_essai(
    version: &str,
    fichier_config: &Path,
    config: &Config,
    dossier_app: &Path,
    dossier_web: Option<PathBuf>,
) {
    let temoin = dossier_app.join("derniere-version.txt");
    let avant = std::fs::read_to_string(&temoin).unwrap_or_default();
    if avant.trim() == version {
        return;
    }
    let essai = |v: &str| v.contains("-essai.");
    if essai(version) && !essai(&avant) {
        let vers = dossier_app.join("avant-essai");
        let donnees = config
            .dossier_donnees
            .clone()
            .unwrap_or_else(|| dossier_donnees_defaut(dossier_app));
        let faire = || -> std::io::Result<()> {
            if vers.exists() {
                std::fs::remove_dir_all(&vers)?;
            }
            std::fs::create_dir_all(&vers)?;
            let journal = ["journal.sqlite", "journal.sqlite-wal"].map(|n| donnees.join(n));
            // Les choix du joueur (ADR 0036) sont à côté de la configuration.
            let reglages = [
                fichier_config.to_path_buf(),
                fichier_config.with_file_name("preferences.json"),
            ];
            for f in reglages.into_iter().chain(journal) {
                if f.is_file() {
                    std::fs::copy(&f, vers.join(f.file_name().expect("fichier nommé")))?;
                }
            }
            // Les réglages d'affichage, le carnet et les repères vivent dans la vue web.
            if let Some(web) = dossier_web.filter(|d| d.is_dir()) {
                copier_dossier(&web, &vers.join("vue-web"))?;
            }
            Ok(())
        };
        if let Err(e) = faire() {
            crate::signaler!("copie avant la version de test : {e}");
        }
    }
    let _ = std::fs::create_dir_all(dossier_app);
    if let Err(e) = std::fs::write(&temoin, version) {
        crate::signaler!("version installée non notée : {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    type R = Result<Option<&'static str>, String>;
    fn choix(p: R, t: R) -> R {
        choisir(p, t, |v| v)
    }

    #[test]
    fn la_plus_recente_des_deux_gagne() {
        let e = || Err("muet".to_string());
        assert_eq!(
            choix(Ok(Some("0.12.1")), Ok(Some("0.13.0-essai.310"))),
            Ok(Some("0.13.0-essai.310"))
        );
        // La version publique remplace les essais qui l'ont préparée.
        assert_eq!(
            choix(Ok(Some("0.13.0")), Ok(Some("0.13.0-essai.310"))),
            Ok(Some("0.13.0"))
        );
        assert_eq!(
            choix(Ok(Some("0.13.0-essai.99")), Ok(Some("0.13.0-essai.310"))),
            Ok(Some("0.13.0-essai.310"))
        );
        assert_eq!(choix(Ok(None), Ok(Some("1.0.0"))), Ok(Some("1.0.0")));
        assert_eq!(choix(e(), Ok(Some("1.0.0"))), Ok(Some("1.0.0")));
        assert_eq!(choix(Ok(Some("1.0.0")), e()), Ok(Some("1.0.0")));
        assert_eq!(choix(Ok(None), Ok(None)), Ok(None));
        // « À jour » ne se dit que si les deux ont répondu.
        assert!(choix(Ok(None), e()).is_err());
        assert!(choix(e(), Ok(None)).is_err());
        assert!(choix(e(), e()).is_err());
    }

    #[test]
    fn une_copie_au_passage_vers_les_essais_seulement() {
        let d = std::env::temp_dir().join(format!("copilote-essai-{}", std::process::id()));
        std::fs::remove_dir_all(&d).ok();
        let (app, donnees, web) = (d.join("app"), d.join("donnees"), d.join("web"));
        for x in [&app, &donnees, &web] {
            std::fs::create_dir_all(x).unwrap();
        }
        let conf = d.join("config.json");
        let journal = donnees.join("journal.sqlite");
        std::fs::write(&conf, "{}").unwrap();
        std::fs::write(d.join("preferences.json"), "{}").unwrap();
        std::fs::write(&journal, "public").unwrap();
        std::fs::write(web.join("000003.log"), "carnet").unwrap();
        let config = Config {
            dossier_donnees: Some(donnees.clone()),
            ..Default::default()
        };
        let passer = |v| garder_avant_essai(v, &conf, &config, &app, Some(web.clone()));
        let copie = app.join("avant-essai/journal.sqlite");
        passer("0.12.0");
        assert!(!copie.exists());
        passer("0.13.0-essai.310");
        assert_eq!(std::fs::read_to_string(&copie).unwrap(), "public");
        assert!(app.join("avant-essai/config.json").is_file());
        assert!(app.join("avant-essai/preferences.json").is_file());
        assert!(app.join("avant-essai/vue-web/000003.log").is_file());
        // D'un essai à l'autre, la copie d'avant les essais reste.
        std::fs::write(&journal, "essai").unwrap();
        passer("0.13.0-essai.320");
        assert_eq!(std::fs::read_to_string(&copie).unwrap(), "public");
        // Revenu en public puis reparti en essai : la copie est refaite.
        passer("0.13.0");
        passer("0.14.0-essai.330");
        assert_eq!(std::fs::read_to_string(&copie).unwrap(), "essai");
        std::fs::remove_dir_all(&d).ok();
    }
}
