//! Écran Commandes : les commandes du joueur (actionmaps.xml), ses profils exportés, son profil
//! Joystick Gremlin et le matériel de vol (sticks Thrustmaster, vJoy).
//! L'app ne change jamais actionmaps.xml ni le profil Joystick Gremlin : elle écrit un nouveau
//! profil à côté des exports du jeu, que le joueur charge lui-même en jeu (ADR 0012).

use std::path::{Path, PathBuf};

use serde::Serialize;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Peripherique {
    /// keyboard, gamepad, joystick
    pub genre: String,
    pub instance: u32,
    pub produit: String,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Liaison {
    pub carte: String,
    pub action: String,
    /// ex. js2_button56, kb1_lshift+u ; vide = action retirée par le joueur
    pub entree: String,
}

#[derive(Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Profil {
    pub peripheriques: Vec<Peripherique>,
    pub liaisons: Vec<Liaison>,
}

/// Lit le fichier actionmaps.xml du jeu (commandes changées par le joueur seulement).
pub fn lire_profil(xml: &str) -> Result<Profil, String> {
    let doc = roxmltree::Document::parse(xml).map_err(|e| e.to_string())?;
    let mut p = Profil::default();
    for n in doc.descendants() {
        match n.tag_name().name() {
            "options" => {
                if let (Some(genre), Some(produit)) = (n.attribute("type"), n.attribute("Product"))
                {
                    p.peripheriques.push(Peripherique {
                        genre: genre.to_string(),
                        instance: n
                            .attribute("instance")
                            .and_then(|i| i.parse().ok())
                            .unwrap_or(0),
                        produit: produit.trim().to_string(),
                    });
                }
            }
            "rebind" => {
                let action = n.parent().filter(|a| a.has_tag_name("action"));
                let carte = action
                    .and_then(|a| a.parent())
                    .filter(|c| c.has_tag_name("actionmap"));
                if let (Some(a), Some(c)) = (action, carte) {
                    p.liaisons.push(Liaison {
                        carte: c.attribute("name").unwrap_or_default().to_string(),
                        action: a.attribute("name").unwrap_or_default().to_string(),
                        entree: n.attribute("input").unwrap_or_default().trim().to_string(),
                    });
                }
            }
            _ => {}
        }
    }
    Ok(p)
}

pub fn chemin_actionmaps(dossier_jeu: &Path) -> PathBuf {
    dossier_jeu.join("user/client/0/Profiles/default/actionmaps.xml")
}

/// Un fichier texte passé tel quel à l'interface, qui le lit elle-même (paquet @copilote/commandes).
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FichierTexte {
    pub nom: String,
    pub chemin: PathBuf,
    pub xml: String,
}

/// Au-delà, ce n'est pas un fichier de commandes : on ne le charge pas en mémoire.
const TAILLE_MAX: u64 = 4 * 1024 * 1024;

pub fn lire_texte(chemin: &Path) -> Option<FichierTexte> {
    if std::fs::metadata(chemin).ok()?.len() > TAILLE_MAX {
        return None;
    }
    let octets = std::fs::read(chemin).ok()?;
    Some(FichierTexte {
        nom: chemin.file_stem()?.to_string_lossy().into_owned(),
        chemin: chemin.to_path_buf(),
        xml: String::from_utf8_lossy(&octets).into_owned(),
    })
}

pub fn dossier_profils(dossier_jeu: &Path) -> PathBuf {
    dossier_jeu.join("user/client/0/controls/mappings")
}

fn dossier_sauvegardes(dossier_jeu: &Path) -> PathBuf {
    dossier_jeu.join("user/client/0/controls/sauvegardes-copilote")
}

/// Les profils exportés (`layout_*.xml`), du plus récent au plus ancien.
pub fn lire_profils(dossier_jeu: &Path) -> Vec<FichierTexte> {
    let mut fichiers: Vec<(std::time::SystemTime, PathBuf)> =
        std::fs::read_dir(dossier_profils(dossier_jeu))
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                let nom = p
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_lowercase();
                nom.starts_with("layout_") && nom.ends_with(".xml")
            })
            .map(|p| {
                let date = std::fs::metadata(&p)
                    .and_then(|m| m.modified())
                    .unwrap_or(std::time::UNIX_EPOCH);
                (date, p)
            })
            .collect();
    fichiers.sort_by_key(|a| std::cmp::Reverse(a.0));
    fichiers
        .iter()
        .take(20)
        .filter_map(|(_, p)| lire_texte(p))
        .collect()
}

fn nom_de_profil_valide(nom: &str) -> bool {
    !nom.is_empty()
        && nom.len() <= 40
        && nom
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

/// Écrit un nouveau profil `layout_<nom>.xml` à côté des exports du jeu, après avoir mis de côté
/// une copie d'actionmaps.xml. N'écrase jamais un fichier existant.
pub fn ecrire_profil(dossier_jeu: &Path, nom: &str, contenu: &str) -> Result<PathBuf, String> {
    use std::io::Write;
    if !nom_de_profil_valide(nom) {
        return Err("Nom de profil : lettres, chiffres, tiret et tiret bas seulement".into());
    }
    if !contenu.trim_start().starts_with("<ActionMaps") || contenu.len() as u64 > TAILLE_MAX {
        return Err("Ce contenu n'est pas un profil de commandes".into());
    }
    roxmltree::Document::parse(contenu).map_err(|e| format!("Profil mal formé : {e}"))?;
    let actuel = chemin_actionmaps(dossier_jeu);
    if actuel.exists() {
        let sauvegardes = dossier_sauvegardes(dossier_jeu);
        std::fs::create_dir_all(&sauvegardes).map_err(|e| e.to_string())?;
        let copie = sauvegardes.join(format!("actionmaps_avant_{nom}.xml"));
        if !copie.exists() {
            std::fs::copy(&actuel, &copie).map_err(|e| format!("Sauvegarde impossible : {e}"))?;
        }
    }
    let dossier = dossier_profils(dossier_jeu);
    std::fs::create_dir_all(&dossier).map_err(|e| e.to_string())?;
    let fichier = dossier.join(format!("layout_{nom}.xml"));
    let mut f = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&fichier)
        .map_err(|e| format!("{} : {e}", fichier.display()))?;
    f.write_all(contenu.as_bytes()).map_err(|e| e.to_string())?;
    Ok(fichier)
}

/// Ce que Joystick Gremlin retient de ses profils (`%USERPROFILE%\Joystick Gremlin\configuration.json`).
#[derive(Default, Debug, PartialEq)]
pub struct ConfigGremlin {
    pub dernier: Option<PathBuf>,
    pub recents: Vec<PathBuf>,
}

fn lire_config_gremlin(v: &serde_json::Value) -> ConfigGremlin {
    let interne = &v["global"]["internal"];
    let fichier = |v: &serde_json::Value| v.as_str().map(PathBuf::from).filter(|p| p.is_file());
    ConfigGremlin {
        dernier: fichier(&interne["last-profile"]["value"]),
        recents: interne["recent-profiles"]["value"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(fichier)
            .collect(),
    }
}

pub fn config_gremlin() -> ConfigGremlin {
    std::env::var_os("USERPROFILE")
        .map(|d| PathBuf::from(d).join("Joystick Gremlin/configuration.json"))
        .and_then(|f| std::fs::read_to_string(f).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .map(|v| lire_config_gremlin(&v))
        .unwrap_or_default()
}

/// Le profil Joystick Gremlin : celui choisi dans les réglages, sinon le dernier ouvert.
pub fn trouver_gremlin(choisi: Option<&Path>) -> Option<PathBuf> {
    choisi
        .filter(|p| p.is_file())
        .map(Path::to_path_buf)
        .or_else(|| config_gremlin().dernier)
}

#[derive(Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Materiel {
    /// Sticks Thrustmaster branchés (USB, fournisseur 044F) ; None = pas vérifiable ici.
    pub sticks_thrustmaster: Option<u32>,
    /// Joystick Gremlin lancé ?
    pub gremlin: Option<bool>,
}

#[cfg(windows)]
fn lancer(prog: &str, args: &[&str]) -> Option<String> {
    use std::os::windows::process::CommandExt;
    const SANS_FENETRE: u32 = 0x0800_0000;
    let s = std::process::Command::new(prog)
        .args(args)
        .creation_flags(SANS_FENETRE)
        .output()
        .ok()?;
    Some(String::from_utf8_lossy(&s.stdout).into_owned())
}

/// Interroge Windows (une seconde environ) : à appeler hors du fil principal.
pub fn materiel() -> Materiel {
    #[cfg(windows)]
    {
        let sticks = lancer(
            "powershell.exe",
            &[
                "-NoProfile",
                "-Command",
                "@(Get-CimInstance Win32_PnPEntity | Where-Object { $_.DeviceID -like 'USB\\VID_044F*' -and $_.DeviceID -notlike '*MI_*' }).Count",
            ],
        )
        .and_then(|s| s.trim().parse().ok());
        let gremlin = lancer(
            "tasklist",
            &["/FI", "IMAGENAME eq joystick_gremlin.exe", "/NH"],
        )
        .map(|s| s.to_lowercase().contains("joystick_gremlin.exe"));
        Materiel {
            sticks_thrustmaster: sticks,
            gremlin,
        }
    }
    #[cfg(not(windows))]
    Materiel::default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lit_un_vrai_actionmaps() {
        let p = lire_profil(include_str!("../tests/fixtures/actionmaps-extrait.xml")).unwrap();
        let vjoy: Vec<_> = p
            .peripheriques
            .iter()
            .filter(|d| d.produit.starts_with("vJoy"))
            .collect();
        assert_eq!(vjoy.len(), 2);
        assert_eq!(vjoy[1].instance, 2);
        assert!(p.liaisons.iter().any(|l| l.carte == "seat_general"
            && l.action == "v_eject"
            && l.entree == "js2_button56"));
        assert!(!p.liaisons.is_empty());
    }

    #[test]
    fn ecrit_un_profil_sans_rien_ecraser() {
        let jeu = std::env::temp_dir().join(format!("copilote-commandes-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&jeu);
        let actuel = chemin_actionmaps(&jeu);
        std::fs::create_dir_all(actuel.parent().unwrap()).unwrap();
        std::fs::write(&actuel, "<ActionMaps/>").unwrap();

        let profil = "<ActionMaps profileName=\"essai\"><actionmap name=\"a\"/></ActionMaps>";
        let f = ecrire_profil(&jeu, "essai", profil).unwrap();
        assert_eq!(std::fs::read_to_string(&f).unwrap(), profil);
        assert_eq!(std::fs::read_to_string(&actuel).unwrap(), "<ActionMaps/>");
        assert!(dossier_sauvegardes(&jeu)
            .join("actionmaps_avant_essai.xml")
            .exists());
        // Même nom : refusé, le premier fichier reste.
        assert!(ecrire_profil(&jeu, "essai", profil).is_err());
        assert!(ecrire_profil(&jeu, "../ailleurs", profil).is_err());
        assert!(ecrire_profil(&jeu, "autre", "<html/>").is_err());
        assert!(ecrire_profil(&jeu, "casse", "<ActionMaps><actionmap").is_err());
        assert_eq!(lire_profils(&jeu).len(), 1);
        assert_eq!(lire_profils(&jeu)[0].nom, "layout_essai");
        let _ = std::fs::remove_dir_all(&jeu);
    }

    #[test]
    fn trouve_le_profil_gremlin_dans_sa_configuration() {
        let ici = std::env::temp_dir().join(format!("copilote-gremlin-{}.xml", std::process::id()));
        std::fs::write(&ici, "<profile/>").unwrap();
        // Forme de la R14 à la R16 : section, groupe, nom, puis `value`.
        let json = serde_json::json!({
            "global": { "internal": {
                "last-profile": { "value": ici, "data_type": "string" },
                "recent-profiles": { "value": [ici, "C:/absent.xml"], "data_type": "list" }
            } },
            "profile": { "automation": { "entries-auto-loading": { "value": [["jeu.exe", "C:/autre.xml"]] } } }
        });
        let c = lire_config_gremlin(&json);
        assert_eq!(c.dernier, Some(ici.clone()));
        assert_eq!(c.recents, std::slice::from_ref(&ici));
        assert_eq!(
            lire_config_gremlin(&serde_json::json!({ "x": 1 })),
            ConfigGremlin::default()
        );
        assert_eq!(trouver_gremlin(Some(&ici)), Some(ici.clone()));
        let _ = std::fs::remove_file(&ici);
    }

    #[test]
    fn xml_casse_donne_une_erreur() {
        assert!(lire_profil("<ActionMaps><actionmap").is_err());
    }
}
