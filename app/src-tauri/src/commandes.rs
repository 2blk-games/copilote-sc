//! Écran Commandes : les commandes du joueur (actionmaps.xml) et le matériel de vol
//! (sticks Thrustmaster, vJoy, Joystick Gremlin). Lecture seule : rien n'est écrit dans le jeu.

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
    fn xml_casse_donne_une_erreur() {
        assert!(lire_profil("<ActionMaps><actionmap").is_err());
    }
}
