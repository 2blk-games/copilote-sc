//! FOIP et suivi de la tête : lit et change les réglages du jeu dans `attributes.xml` (ADR 0016).
//!
//! Ce fichier porte aussi le mot de passe de télémétrie. Seuls les attributs du paquet
//! `suivi_visage.json` sont lus, renvoyés à l'interface ou écrits ; tout le reste du fichier est
//! gardé à l'octet près. Écriture sur un clic du joueur seulement, jeu fermé : le jeu réécrit ce
//! fichier lui-même quand il tourne.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Arc, LazyLock};

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::attributs::{lire, Avant, Fichier};
use crate::moteur::Partage;
use crate::traduction::jeu_ouvert;

type Appli<'a> = State<'a, Arc<Partage>>;

#[derive(Deserialize)]
struct Paquet {
    camera_choisie: String,
    reglages: Vec<Reglage>,
}

#[derive(Deserialize)]
struct Reglage {
    id: String,
    #[serde(rename = "type")]
    genre: Genre,
    #[serde(default)]
    choix: Vec<Choix>,
    min: Option<f64>,
    max: Option<f64>,
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Genre {
    Bascule,
    Choix,
    Nombre,
}

#[derive(Deserialize)]
struct Choix {
    valeur: f64,
}

static PAQUET: LazyLock<Paquet> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../donnees/patchs/5.0.0/suivi_visage.json"
    ))
    .expect("suivi_visage.json valide")
});

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Camera {
    nom: String,
    largeur: u32,
    hauteur: u32,
    ips: f64,
    format: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VueVisage {
    /// Les réglages présents dans le fichier ; un absent vaut la valeur par défaut du jeu.
    valeurs: BTreeMap<String, f64>,
    camera_choisie: bool,
    camera: Option<Camera>,
    jeu_ouvert: bool,
    /// Les réglages d'avant le premier passage de l'app peuvent être remis.
    peut_revenir: bool,
}

/// La valeur telle que le jeu l'écrit (« 8 », « 0.05 »), si le paquet du patch la permet.
fn valeur_permise(id: &str, v: f64) -> Result<String, String> {
    let r = PAQUET
        .reglages
        .iter()
        .find(|r| r.id == id)
        .ok_or_else(|| format!("réglage inconnu : {id}"))?;
    let permise = match r.genre {
        Genre::Bascule => v == 0.0 || v == 1.0,
        Genre::Choix => r.choix.iter().any(|c| c.valeur == v),
        Genre::Nombre => r.min.is_some_and(|m| v >= m) && r.max.is_some_and(|m| v <= m),
    };
    if !permise {
        return Err(format!("valeur refusée pour {id} : {v}"));
    }
    Ok(format!("{}", (v * 10_000.0).round() / 10_000.0))
}

const COPIE: &str = "suivi-visage-avant";

struct Lieux(Fichier);

impl Lieux {
    fn du_joueur(p: &Partage) -> Result<Self, String> {
        Fichier::du_joueur(p, COPIE).map(Self)
    }

    fn vue(&self, jeu_ouvert: bool) -> Result<VueVisage, String> {
        let camera_choisie = &PAQUET.camera_choisie;
        let lus = lire(&self.0.xml()?, |n| {
            n == camera_choisie || PAQUET.reglages.iter().any(|r| r.id == n)
        })?;
        Ok(VueVisage {
            camera_choisie: lus.get(camera_choisie).is_some_and(|v| v != "0"),
            valeurs: lus
                .into_iter()
                .filter(|(n, _)| n != camera_choisie)
                .filter_map(|(n, v)| Some((n, v.parse().ok()?)))
                .collect(),
            camera: derniere_camera(&self.0.jeu),
            jeu_ouvert,
            peut_revenir: self.0.peut_revenir(),
        })
    }

    fn enregistrer(&self, valeurs: &BTreeMap<String, f64>) -> Result<(), String> {
        let mut changements = Avant::new();
        for (id, v) in valeurs {
            changements.insert(id.clone(), Some(valeur_permise(id, *v)?));
        }
        self.0.changer(&changements)
    }

    fn revenir(&self) -> Result<(), String> {
        self.0
            .revenir(|id| PAQUET.reglages.iter().any(|r| r.id == *id))
    }
}

/// La dernière webcam ouverte par le jeu, d'après Game.log puis les dix derniers anciens journaux.
fn derniere_camera(jeu: &Path) -> Option<Camera> {
    gamelog::journaux_recents(jeu, 10)
        .into_iter()
        .find_map(|f| {
            let octets = std::fs::read(f).ok()?;
            String::from_utf8_lossy(&octets)
                .lines()
                .rev()
                .filter(|l| l.contains("[FACEWARE]"))
                .find_map(|l| match gamelog::analyser_ligne(l)?.evenement {
                    gamelog::Evenement::CameraFoip {
                        largeur,
                        hauteur,
                        ips,
                        format,
                        nom,
                    } => Some(Camera {
                        nom,
                        largeur,
                        hauteur,
                        ips,
                        format,
                    }),
                    _ => None,
                })
        })
}

async fn en_fond(
    p: Appli<'_>,
    action: impl FnOnce(&Lieux) -> Result<(), String> + Send + 'static,
    ecrit: bool,
) -> Result<VueVisage, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || {
        let ouvert = jeu_ouvert()?;
        if ecrit && ouvert {
            return Err("Ferme d'abord Star Citizen : il réécrit ces réglages en tournant.".into());
        }
        let lieux = Lieux::du_joueur(&p)?;
        action(&lieux)?;
        lieux.vue(ouvert)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn lire_visage(p: Appli<'_>) -> Result<VueVisage, String> {
    en_fond(p, |_| Ok(()), false).await
}

/// Écrit seulement les réglages donnés (ceux que le joueur vient de changer).
#[tauri::command]
pub async fn enregistrer_visage(
    p: Appli<'_>,
    valeurs: BTreeMap<String, f64>,
) -> Result<VueVisage, String> {
    en_fond(p, move |l| l.enregistrer(&valeurs), true).await
}

/// Remet les réglages d'avant le premier passage de l'app.
#[tauri::command]
pub async fn revenir_visage(p: Appli<'_>) -> Result<VueVisage, String> {
    en_fond(p, Lieux::revenir, true).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::attributs::modifier;

    const PROFIL: &str = "<Attributes Version=\"35\">\r\n <Attr name=\"FOV\" value=\"58.7155\"/>\r\n <Attr name=\"FoIPCameraRotation\" value=\"1\"/>\r\n <Attr name=\"FoIPCameraSelection\" value=\"-12345\"/>\r\n <Attr name=\"GameTelemetryPassphrase\" value=\"secret &amp; exemple\"/>\r\n <Attr name=\"HeadtrackingSource\" value=\"2\"/>\r\n <Attr name=\"Width\" value=\"2560\"/>\r\n</Attributes>\r\n";

    fn lieux(nom: &str) -> Lieux {
        let base =
            std::env::temp_dir().join(format!("copilote-visage-{nom}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let profil = base.join("LIVE/user/client/0/Profiles/default");
        std::fs::create_dir_all(&profil).unwrap();
        std::fs::write(profil.join("attributes.xml"), PROFIL).unwrap();
        Lieux(Fichier::depuis(base.join("LIVE"), &base.join("app"), COPIE).unwrap())
    }

    fn v(liste: &[(&str, f64)]) -> BTreeMap<String, f64> {
        liste.iter().map(|(n, x)| (n.to_string(), *x)).collect()
    }

    #[test]
    fn change_ajoute_et_revient_a_l_octet_pres() {
        let l = lieux("aller-retour");
        l.enregistrer(&v(&[
            ("FoIPCameraRotation", 0.0),
            ("EnableFacewareSystemLive", 1.0),
            ("HeadtrackingToggle", 1.0),
            ("HeadtrackingThirdPersonCameraToggle", 1.0),
        ]))
        .unwrap();
        let attendu = PROFIL
            .replace("Rotation\" value=\"1\"", "Rotation\" value=\"0\"")
            .replace(
                " <Attr name=\"FOV\"",
                " <Attr name=\"EnableFacewareSystemLive\" value=\"1\"/>\r\n <Attr name=\"FOV\"",
            )
            .replace(
                " <Attr name=\"Width\"",
                " <Attr name=\"HeadtrackingThirdPersonCameraToggle\" value=\"1\"/>\r\n <Attr name=\"HeadtrackingToggle\" value=\"1\"/>\r\n <Attr name=\"Width\"",
            );
        assert_eq!(l.0.xml().unwrap(), attendu);

        // Un second passage ne fait pas oublier les réglages d'origine.
        l.enregistrer(&v(&[("FoIPCameraRotation", 2.0)])).unwrap();
        assert!(l.vue(false).unwrap().peut_revenir);
        l.revenir().unwrap();
        assert_eq!(l.0.xml().unwrap(), PROFIL);
        assert!(!l.vue(false).unwrap().peut_revenir);
    }

    #[test]
    fn le_mot_de_passe_ne_sort_pas_du_fichier() {
        let l = lieux("secret");
        l.enregistrer(&v(&[("HeadtrackingToggle", 1.0)])).unwrap();
        let vue = serde_json::to_string(&l.vue(false).unwrap()).unwrap();
        let copie = std::fs::read_to_string(&l.0.avant).unwrap();
        for t in [&vue, &copie] {
            assert!(!t.contains("secret") && !t.contains("Telemetry"), "{t}");
        }
        assert!(vue.contains("\"cameraChoisie\":true") && !vue.contains("12345"));
    }

    #[test]
    fn refuse_ce_que_le_paquet_ne_permet_pas() {
        let l = lieux("refus");
        for (id, x) in [
            ("GameTelemetryEnabled", 1.0),
            ("FoIPCameraSelection", 1.0),
            ("HeadtrackingSource", 4.0),
            ("HeadtrackingToggle", 0.5),
            ("HeadTrackingFacewareYawMultiplier", 900.0),
            ("HeadTrackingFacewareYawMultiplier", f64::NAN),
        ] {
            assert!(l.enregistrer(&v(&[(id, x)])).is_err(), "{id} = {x}");
        }
        assert_eq!(l.0.xml().unwrap(), PROFIL);
        assert!(!l.0.avant.exists());
        assert_eq!(
            valeur_permise("HeadtrackingGlobalSmoothingRotation", 0.15000000000000002).unwrap(),
            "0.15"
        );
    }

    #[test]
    fn ne_touche_pas_a_un_fichier_abime() {
        assert!(modifier("<Attributes><Attr", &Avant::new()).is_err());
        assert!(modifier("<ActionMaps/>", &Avant::new()).is_err());
    }

    #[test]
    fn retrouve_la_derniere_webcam_dans_les_anciens_journaux() {
        let l = lieux("camera");
        assert_eq!(derniere_camera(&l.0.jeu), None);
        std::fs::write(
            l.0.jeu.join("Game.log"),
            "<2026-12-22T10:35:07.406Z> FileVersion: 5.0.205.33738\n",
        )
        .unwrap();
        std::fs::create_dir_all(l.0.jeu.join("logbackups")).unwrap();
        std::fs::write(
            l.0.jeu.join("logbackups/a.log"),
            "<2026-12-21T21:21:51.808Z> [FACEWARE] Selected camera: 960x720 30.00 fps - H264 HD Pro Webcam C920\n<2026-12-21T21:21:56.764Z> [FACEWARE] Selected camera: 1920x1080 30.00 fps - MJPG HD Pro Webcam C920\n<2026-12-21T21:21:56.816Z> [FACEWARELIVE][STATUS] Switching to Camera: HD Pro Webcam C920\n",
        )
        .unwrap();
        assert_eq!(
            derniere_camera(&l.0.jeu),
            Some(Camera {
                nom: "HD Pro Webcam C920".into(),
                largeur: 1920,
                hauteur: 1080,
                ips: 30.0,
                format: "MJPG".into()
            })
        );
    }
}
