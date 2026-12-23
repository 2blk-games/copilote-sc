//! FOIP et suivi de la tête : lit et change les réglages du jeu dans `attributes.xml` (ADR 0016).
//!
//! Ce fichier porte aussi le mot de passe de télémétrie. Seuls les attributs du paquet
//! `suivi_visage.json` sont lus, renvoyés à l'interface ou écrits ; tout le reste du fichier est
//! gardé à l'octet près. Écriture sur un clic du joueur seulement, jeu fermé : le jeu réécrit ce
//! fichier lui-même quand il tourne.

use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock};

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::moteur::Partage;
use crate::traduction::jeu_ouvert;

type Appli<'a> = State<'a, Arc<Partage>>;
/// Attribut → valeur, telle qu'écrite dans le fichier ; `None` = absent du fichier.
type Avant = BTreeMap<String, Option<String>>;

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

fn document(xml: &str) -> Result<roxmltree::Document<'_>, String> {
    let doc = roxmltree::Document::parse(xml)
        .map_err(|_| "Le fichier de réglages du jeu est illisible.".to_string())?;
    if !doc.root_element().has_tag_name("Attributes") {
        return Err("Ce n'est pas un fichier de réglages du jeu.".into());
    }
    Ok(doc)
}

/// Les attributs demandés, et eux seuls.
fn lire(xml: &str, voulu: impl Fn(&str) -> bool) -> Result<HashMap<String, String>, String> {
    Ok(document(xml)?
        .root_element()
        .children()
        .filter(|n| n.has_tag_name("Attr"))
        .filter_map(|n| Some((n.attribute("name")?, n.attribute("value")?)))
        .filter(|(nom, _)| voulu(nom))
        .map(|(nom, v)| (nom.to_owned(), v.to_owned()))
        .collect())
}

/// Le même fichier avec ces attributs changés, ajoutés à leur place alphabétique, ou retirés (`None`).
fn modifier(xml: &str, changements: &Avant) -> Result<String, String> {
    let doc = document(xml)?;
    let racine = doc.root_element();
    let attrs: Vec<_> = racine
        .children()
        .filter(|n| n.has_tag_name("Attr"))
        .collect();
    let fin_ligne = if xml.contains("\r\n") { "\r\n" } else { "\n" };
    // (début, fin, texte), posés de la fin vers le début pour ne pas décaler les suivants.
    let mut coupes: Vec<(usize, usize, String)> = Vec::new();
    for (nom, valeur) in changements {
        let en_place = attrs
            .iter()
            .find(|n| n.attribute("name") == Some(nom.as_str()));
        match (en_place, valeur) {
            (Some(n), Some(v)) => {
                let a = n
                    .attributes()
                    .find(|a| a.name() == "value")
                    .ok_or("Un réglage du jeu n'a pas de valeur.")?;
                let r = a.range_value();
                coupes.push((r.start, r.end, v.clone()));
            }
            (Some(n), None) => {
                // La ligne entière, avec son retrait et sa fin de ligne.
                let r = n.range();
                let debut = xml[..r.start].trim_end_matches([' ', '\t']).len();
                let reste = &xml[r.end..];
                let fin = r.end
                    + if reste.starts_with("\r\n") {
                        2
                    } else {
                        usize::from(reste.starts_with('\n'))
                    };
                coupes.push((debut, fin, String::new()));
            }
            (None, Some(v)) => {
                let suivant = attrs
                    .iter()
                    .find(|n| n.attribute("name").is_some_and(|x| x > nom.as_str()));
                let ou = match suivant {
                    Some(n) => xml[..n.range().start].trim_end_matches([' ', '\t']).len(),
                    None => xml
                        .rfind("</Attributes>")
                        .ok_or("Le fichier de réglages du jeu est vide.")?,
                };
                coupes.push((
                    ou,
                    ou,
                    format!(" <Attr name=\"{nom}\" value=\"{v}\"/>{fin_ligne}"),
                ));
            }
            (None, None) => {}
        }
    }
    // Tri stable : deux ajouts au même endroit, posés à l'envers, restent dans l'ordre alphabétique.
    coupes.sort_by_key(|c| (c.0, c.1));
    let mut sortie = xml.to_owned();
    for (debut, fin, texte) in coupes.into_iter().rev() {
        sortie.replace_range(debut..fin, &texte);
    }
    document(&sortie)?;
    Ok(sortie)
}

/// Écrit à côté puis remplace : une coupure ne laisse jamais un fichier de réglages à moitié écrit.
fn remplacer(fichier: &Path, contenu: &str) -> Result<(), String> {
    let voisin = fichier.with_extension("xml.copilote");
    std::fs::write(&voisin, contenu)
        .and_then(|()| std::fs::rename(&voisin, fichier))
        .map_err(|e| {
            let _ = std::fs::remove_file(&voisin);
            format!("Écriture impossible : {e}")
        })
}

struct Lieux {
    jeu: PathBuf,
    attributs: PathBuf,
    /// Nos réglages d'avant (jamais le fichier entier : il contient le mot de passe de télémétrie).
    avant: PathBuf,
}

impl Lieux {
    fn depuis(jeu: PathBuf, dossier_app: &Path) -> Result<Self, String> {
        let attributs = telemetrie::fichiers_profil(&jeu)
            .into_iter()
            .next()
            .ok_or("Le jeu n'a pas encore de réglages enregistrés : lance-le une fois.")?;
        // Un fichier par canal du jeu : LIVE et PTU ont chacun leurs réglages.
        let canal: String = jeu
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .chars()
            .filter(char::is_ascii_alphanumeric)
            .collect();
        Ok(Self {
            avant: dossier_app.join(format!("suivi-visage-avant-{canal}.json")),
            jeu,
            attributs,
        })
    }

    fn du_joueur(p: &Partage) -> Result<Self, String> {
        // Verrou relâché à la fin de cette ligne.
        let jeu = p.config.lock().unwrap().dossier_jeu.clone();
        let jeu = jeu.ok_or("Choisis d'abord le dossier du jeu dans les Réglages.")?;
        Self::depuis(jeu, &p.dossier_app)
    }

    fn xml(&self) -> Result<String, String> {
        std::fs::read_to_string(&self.attributs)
            .map_err(|e| format!("Réglages du jeu illisibles : {e}"))
    }

    fn vue(&self, jeu_ouvert: bool) -> Result<VueVisage, String> {
        let camera_choisie = &PAQUET.camera_choisie;
        let lus = lire(&self.xml()?, |n| {
            n == camera_choisie || PAQUET.reglages.iter().any(|r| r.id == n)
        })?;
        Ok(VueVisage {
            camera_choisie: lus.get(camera_choisie).is_some_and(|v| v != "0"),
            valeurs: lus
                .into_iter()
                .filter(|(n, _)| n != camera_choisie)
                .filter_map(|(n, v)| Some((n, v.parse().ok()?)))
                .collect(),
            camera: derniere_camera(&self.jeu),
            jeu_ouvert,
            peut_revenir: self.avant.is_file(),
        })
    }

    fn enregistrer(&self, valeurs: &BTreeMap<String, f64>) -> Result<(), String> {
        let mut changements = Avant::new();
        for (id, v) in valeurs {
            changements.insert(id.clone(), Some(valeur_permise(id, *v)?));
        }
        let xml = self.xml()?;
        let nouveau = modifier(&xml, &changements)?;
        // Les valeurs d'avant le premier changement gagnent sur celles des passages suivants.
        let lus = lire(&xml, |n| changements.contains_key(n))?;
        let mut avant = self.lire_avant().unwrap_or_default();
        for id in changements.keys() {
            avant
                .entry(id.clone())
                .or_insert_with(|| lus.get(id).cloned());
        }
        if let Some(d) = self.avant.parent() {
            std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
        }
        let copie = serde_json::to_string_pretty(&avant).map_err(|e| e.to_string())?;
        std::fs::write(&self.avant, copie).map_err(|e| format!("Copie impossible : {e}"))?;
        remplacer(&self.attributs, &nouveau)
    }

    fn lire_avant(&self) -> Option<Avant> {
        serde_json::from_str(&std::fs::read_to_string(&self.avant).ok()?).ok()
    }

    fn revenir(&self) -> Result<(), String> {
        let mut avant = self
            .lire_avant()
            .ok_or("Aucun réglage d'avant à remettre.")?;
        // La copie est un fichier modifiable : on n'en reprend que nos réglages, en nombres.
        avant.retain(|id, v| {
            PAQUET.reglages.iter().any(|r| r.id == *id)
                && v.as_ref().is_none_or(|v| v.parse::<f64>().is_ok())
        });
        remplacer(&self.attributs, &modifier(&self.xml()?, &avant)?)?;
        std::fs::remove_file(&self.avant).map_err(|e| e.to_string())
    }
}

/// La dernière webcam ouverte par le jeu, d'après Game.log puis les dix derniers anciens journaux.
fn derniere_camera(jeu: &Path) -> Option<Camera> {
    let mut anciens: Vec<_> = std::fs::read_dir(jeu.join("logbackups"))
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|f| f.extension().is_some_and(|x| x == "log"))
        .filter_map(|f| Some((std::fs::metadata(&f).ok()?.modified().ok()?, f)))
        .collect();
    anciens.sort_by_key(|(date, _)| std::cmp::Reverse(*date));
    std::iter::once(jeu.join("Game.log"))
        .chain(anciens.into_iter().take(10).map(|(_, f)| f))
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

    const PROFIL: &str = "<Attributes Version=\"35\">\r\n <Attr name=\"FOV\" value=\"58.7155\"/>\r\n <Attr name=\"FoIPCameraRotation\" value=\"1\"/>\r\n <Attr name=\"FoIPCameraSelection\" value=\"-12345\"/>\r\n <Attr name=\"GameTelemetryPassphrase\" value=\"secret &amp; exemple\"/>\r\n <Attr name=\"HeadtrackingSource\" value=\"2\"/>\r\n <Attr name=\"Width\" value=\"2560\"/>\r\n</Attributes>\r\n";

    fn lieux(nom: &str) -> Lieux {
        let base =
            std::env::temp_dir().join(format!("copilote-visage-{nom}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let profil = base.join("LIVE/user/client/0/Profiles/default");
        std::fs::create_dir_all(&profil).unwrap();
        std::fs::write(profil.join("attributes.xml"), PROFIL).unwrap();
        Lieux::depuis(base.join("LIVE"), &base.join("app")).unwrap()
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
        assert_eq!(l.xml().unwrap(), attendu);

        // Un second passage ne fait pas oublier les réglages d'origine.
        l.enregistrer(&v(&[("FoIPCameraRotation", 2.0)])).unwrap();
        assert!(l.vue(false).unwrap().peut_revenir);
        l.revenir().unwrap();
        assert_eq!(l.xml().unwrap(), PROFIL);
        assert!(!l.vue(false).unwrap().peut_revenir);
    }

    #[test]
    fn le_mot_de_passe_ne_sort_pas_du_fichier() {
        let l = lieux("secret");
        l.enregistrer(&v(&[("HeadtrackingToggle", 1.0)])).unwrap();
        let vue = serde_json::to_string(&l.vue(false).unwrap()).unwrap();
        let copie = std::fs::read_to_string(&l.avant).unwrap();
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
        assert_eq!(l.xml().unwrap(), PROFIL);
        assert!(!l.avant.exists());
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
        assert_eq!(derniere_camera(&l.jeu), None);
        std::fs::write(
            l.jeu.join("Game.log"),
            "<2026-12-22T10:35:07.406Z> FileVersion: 5.0.205.33738\n",
        )
        .unwrap();
        std::fs::create_dir_all(l.jeu.join("logbackups")).unwrap();
        std::fs::write(
            l.jeu.join("logbackups/a.log"),
            "<2026-12-21T21:21:51.808Z> [FACEWARE] Selected camera: 960x720 30.00 fps - H264 HD Pro Webcam C920\n<2026-12-21T21:21:56.764Z> [FACEWARE] Selected camera: 1920x1080 30.00 fps - MJPG HD Pro Webcam C920\n<2026-12-21T21:21:56.816Z> [FACEWARELIVE][STATUS] Switching to Camera: HD Pro Webcam C920\n",
        )
        .unwrap();
        assert_eq!(
            derniere_camera(&l.jeu),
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
