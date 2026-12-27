//! Écran Graphismes (ADR 0030) : ce que le jeu dit du PC, ses réglages graphiques et ses performances.
//!
//! - Matériel et bilans viennent du Game.log et de ses anciens journaux, en lecture seule.
//! - Les réglages s'écrivent dans `attributes.xml` sur un clic, jeu fermé, et seulement ceux de
//!   `graphismes.json`. L'app sait remettre ceux d'avant.
//! - Les mesures viennent de la télémétrie officielle et ne quittent pas ce PC.
//! - ReShade n'est ni livré ni installé : on regarde s'il est là, et on prépare un préréglage à côté.

use std::collections::{BTreeMap, HashMap, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::SystemTime;

use gamelog::graphismes::{BilanImages, Lecture, Materiel};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::State;
use telemetrie::{Apercu, Mesure};

use crate::attributs::{lire, Avant, Fichier};
use crate::moteur::Partage;
use crate::traduction::jeu_ouvert;

type Appli<'a> = State<'a, Arc<Partage>>;

const COPIE: &str = "graphismes-avant";
const ANCIENS_JOURNAUX: usize = 12;
/// Cinq minutes, une mesure par seconde : de quoi couvrir un essai de deux minutes.
const SECONDES_GARDEES: usize = 300;
/// Une minute à moitié vide (chargement, menu) ne représente pas le jeu.
const MESURES_PAR_MINUTE: usize = 30;
/// Environ 80 heures de jeu.
const MINUTES_RENDUES: usize = 5_000;
const ESSAIS_RENDUS: usize = 100;

#[derive(Deserialize)]
struct Paquet {
    reglages: Vec<Reglage>,
    reshade: ReshadePaquet,
}

#[derive(Deserialize)]
struct Reglage {
    id: String,
    niveaux: Vec<i32>,
    defaut: i32,
}

#[derive(Deserialize)]
struct ReshadePaquet {
    prereglage: Prereglage,
}

#[derive(Deserialize)]
struct Prereglage {
    nom: String,
    nettete: f64,
    eclat: f64,
}

static PAQUET: LazyLock<Paquet> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../donnees/patchs/5.0.0/graphismes.json"
    ))
    .expect("graphismes.json valide")
});

fn est_a_nous(id: &str) -> bool {
    PAQUET.reglages.iter().any(|r| r.id == id)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VueGraphismes {
    /// Les réglages présents dans le fichier ; un absent vaut la valeur d'origine du jeu.
    valeurs: BTreeMap<String, i32>,
    /// Empreinte de ces réglages, la même que sur les mesures prises avec eux.
    profil: String,
    jeu_ouvert: bool,
    peut_revenir: bool,
    /// Lu dans le dernier journal qui nomme la carte graphique.
    materiel: Option<Materiel>,
    /// Du plus récent au plus ancien.
    bilans: Vec<BilanImages>,
    reshade: Option<Reshade>,
}

/// ReShade trouvé dans le dossier du jeu.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Reshade {
    version: Option<String>,
    /// Ce qu'il faut retirer du dossier du jeu pour s'en passer.
    fichiers: Vec<String>,
    /// Son journal existe : il a démarré au moins une fois avec le jeu.
    demarre: bool,
    /// Les effets de notre préréglage sont dans son dossier.
    effets: bool,
    /// Notre préréglage est celui qu'il charge.
    prereglage: bool,
}

fn valeurs_du_jeu(xml: &str) -> Result<BTreeMap<String, i32>, String> {
    Ok(lire(xml, est_a_nous)?
        .into_iter()
        .filter_map(|(n, v)| Some((n, v.parse().ok()?)))
        .collect())
}

/// Deux mesures ne se comparent qu'à réglages égaux : cette empreinte dit s'ils le sont.
/// L'option qui envoie les mesures ne change rien à l'image, elle ne compte pas.
fn profil(valeurs: &BTreeMap<String, i32>) -> String {
    let texte: String = PAQUET
        .reglages
        .iter()
        .filter(|r| r.id != "GameTelemetryDebugInfo")
        .map(|r| format!("{}={};", r.id, valeurs.get(&r.id).unwrap_or(&r.defaut)))
        .collect();
    let h = Sha256::digest(texte.as_bytes());
    h.iter().take(4).map(|o| format!("{o:02x}")).collect()
}

fn valeur_permise(id: &str, v: i32) -> Result<String, String> {
    let r = PAQUET
        .reglages
        .iter()
        .find(|r| r.id == id)
        .ok_or_else(|| format!("réglage inconnu : {id}"))?;
    if v != r.defaut && !r.niveaux.contains(&v) {
        return Err(format!("valeur refusée pour {id} : {v}"));
    }
    Ok(v.to_string())
}

fn enregistrer(f: &Fichier, valeurs: &BTreeMap<String, i32>) -> Result<(), String> {
    let mut changements = Avant::new();
    for (id, v) in valeurs {
        changements.insert(id.clone(), Some(valeur_permise(id, *v)?));
    }
    f.changer(&changements)
}

fn vue(f: &Fichier, jeu_ouvert: bool) -> Result<VueGraphismes, String> {
    let valeurs = valeurs_du_jeu(&f.xml()?)?;
    let lectures = lire_journaux(&f.jeu);
    let mut bilans: Vec<_> = lectures.iter().flat_map(|l| l.bilans.clone()).collect();
    bilans.sort_by_key(|b| std::cmp::Reverse(b.ts_ms));
    Ok(VueGraphismes {
        profil: profil(&valeurs),
        valeurs,
        jeu_ouvert,
        peut_revenir: f.peut_revenir(),
        materiel: lectures
            .into_iter()
            .map(|l| l.materiel)
            .find(|m| m.carte.is_some()),
        bilans,
        reshade: chercher_reshade(&f.jeu.join("Bin64")),
    })
}

/// Les journaux font plusieurs mégaoctets et les anciens ne changent plus : chacun est lu une fois.
fn lire_journaux(jeu: &Path) -> Vec<Lecture> {
    type Cle = (PathBuf, SystemTime, u64);
    static LUS: LazyLock<Mutex<HashMap<Cle, Lecture>>> = LazyLock::new(Mutex::default);
    let mut lus = LUS.lock().unwrap();
    let mut gardes = HashMap::new();
    let mut sortie = Vec::new();
    for f in gamelog::journaux_recents(jeu, ANCIENS_JOURNAUX) {
        let Some(cle) = std::fs::metadata(&f)
            .ok()
            .and_then(|m| Some((f.clone(), m.modified().ok()?, m.len())))
        else {
            continue;
        };
        let Some(lecture) = lus.remove(&cle).or_else(|| {
            let octets = std::fs::read(&f).ok()?;
            Some(gamelog::graphismes::lire(&String::from_utf8_lossy(&octets)))
        }) else {
            continue;
        };
        gardes.insert(cle, lecture.clone());
        sortie.push(lecture);
    }
    *lus = gardes;
    sortie
}

/// Les deux effets du préréglage.
const EFFETS: [&str; 2] = ["CAS.fx", "Vibrance.fx"];

/// Cherche un fichier par son nom, sans descendre plus bas que `niveaux` dossiers.
fn contient(dossier: &Path, nom: &str, niveaux: u8) -> bool {
    dossier.join(nom).is_file()
        || niveaux > 0
            && std::fs::read_dir(dossier).is_ok_and(|l| {
                l.flatten()
                    .any(|e| e.path().is_dir() && contient(&e.path(), nom, niveaux - 1))
            })
}

/// `ReShade.ini` nomme le préréglage chargé dans `PresetPath`, en chemin absolu ou relatif au jeu.
fn prereglage_choisi(ini: &str) -> bool {
    ini.lines()
        .filter_map(|l| l.trim().strip_prefix("PresetPath="))
        .filter_map(|c| c.rsplit(['\\', '/']).next())
        .any(|n| n.eq_ignore_ascii_case(&PAQUET.reshade.prereglage.nom))
}

/// En Vulkan, ReShade ne pose qu'un `ReShade.ini` à côté du jeu ; en DirectX, aussi une DLL à son nom.
fn chercher_reshade(bin: &Path) -> Option<Reshade> {
    let journal = std::fs::read(bin.join("ReShade.log")).ok();
    let mut fichiers: Vec<String> = ["ReShade.ini", "ReShade.log", "ReShade64.dll"]
        .into_iter()
        .filter(|n| bin.join(n).is_file())
        .map(str::to_owned)
        .collect();
    // Le nom interne de ReShade, en UTF-16 dans les propriétés de la DLL.
    let marque: Vec<u8> = "ReShade"
        .encode_utf16()
        .flat_map(u16::to_le_bytes)
        .collect();
    for nom in ["dxgi.dll", "d3d11.dll"] {
        let sienne = std::fs::read(bin.join(nom))
            .is_ok_and(|o| o.windows(marque.len()).any(|f| f == marque));
        if sienne {
            fichiers.push(nom.to_owned());
        }
    }
    if fichiers.is_empty() {
        return None;
    }
    let shaders = bin.join("reshade-shaders");
    if shaders.is_dir() {
        fichiers.push("reshade-shaders".to_owned());
    }
    let reglages = std::fs::read(bin.join("ReShade.ini")).unwrap_or_default();
    Some(Reshade {
        demarre: journal.is_some(),
        effets: EFFETS.iter().all(|e| contient(&shaders, e, 4)),
        prereglage: prereglage_choisi(&String::from_utf8_lossy(&reglages)),
        version: journal.and_then(|o| {
            let texte = String::from_utf8_lossy(&o).into_owned();
            let v = texte.split_once("ReShade version '")?.1;
            Some(v.split('\'').next()?.to_owned())
        }),
        fichiers,
    })
}

/// Un préréglage léger : un peu de netteté et de couleur, rien de lourd.
fn prereglage() -> String {
    let p = &PAQUET.reshade.prereglage;
    format!(
        "Techniques=ContrastAdaptiveSharpen@CAS.fx,Vibrance@Vibrance.fx\r\n\
         TechniqueSorting=ContrastAdaptiveSharpen@CAS.fx,Vibrance@Vibrance.fx\r\n\r\n\
         [CAS.fx]\r\nContrast=0.000000\r\nSharpening={:.6}\r\n\r\n\
         [Vibrance.fx]\r\nVibrance={:.6}\r\nVibranceRGBBalance=1.000000,1.000000,1.000000\r\n",
        p.nettete, p.eclat
    )
}

/// Une minute de jeu, telle qu'elle est gardée.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Minute {
    images_s: f64,
    /// 95 % des secondes sont au-dessus : la fluidité quand ça se gâte.
    images_s_bas: f64,
    principal_ms: f64,
    rendu_ms: f64,
    carte_ms: Option<f64>,
    vram_mo: Option<u32>,
    vram_budget_mo: Option<u32>,
    serveur_s: Option<f64>,
    lieu: Option<String>,
    secondes: usize,
}

/// Les dernières secondes, et la minute en cours.
#[derive(Default)]
pub struct Releveur {
    secondes: VecDeque<(i64, Mesure)>,
    minute: Vec<Mesure>,
    /// Numéro de la minute en cours depuis l'époque Unix.
    en_cours: i64,
    lieu: Option<String>,
}

fn arrondi(x: f64) -> f64 {
    (x * 10.0).round() / 10.0
}

fn moyenne(valeurs: impl Iterator<Item = f32>) -> Option<f64> {
    let (somme, n) = valeurs.fold((0.0, 0), |(s, n), x| (s + f64::from(x), n + 1));
    (n > 0).then(|| arrondi(somme / f64::from(n)))
}

impl Releveur {
    /// Note une seconde ; rend la minute précédente quand elle vient de finir.
    pub fn noter(&mut self, ts_ms: i64, m: Mesure, lieu: Option<&str>) -> Option<(i64, Minute)> {
        let numero = ts_ms.div_euclid(60_000);
        let finie = (numero != self.en_cours)
            .then(|| self.finir().map(|m| (self.en_cours * 60_000, m)))
            .flatten();
        if numero != self.en_cours {
            self.minute.clear();
            self.en_cours = numero;
        }
        self.lieu = lieu.map(str::to_owned);
        self.minute.push(m.clone());
        self.secondes.push_back((ts_ms, m));
        while self.secondes.len() > SECONDES_GARDEES {
            self.secondes.pop_front();
        }
        finie
    }

    fn finir(&self) -> Option<Minute> {
        let v = &self.minute;
        if v.len() < MESURES_PAR_MINUTE {
            return None;
        }
        let mut images: Vec<f32> = v.iter().map(|m| m.images_s).collect();
        images.sort_by(f32::total_cmp);
        Some(Minute {
            images_s: moyenne(images.iter().copied())?,
            images_s_bas: arrondi(f64::from(images[images.len() / 20])),
            principal_ms: moyenne(v.iter().map(|m| m.principal_ms))?,
            rendu_ms: moyenne(v.iter().map(|m| m.rendu_ms))?,
            carte_ms: moyenne(v.iter().filter_map(|m| m.carte_ms)),
            vram_mo: v.iter().filter_map(|m| m.vram_mo).max(),
            vram_budget_mo: v.iter().filter_map(|m| m.vram_budget_mo).next_back(),
            serveur_s: moyenne(v.iter().filter_map(|m| m.serveur_s)),
            lieu: self.lieu.clone(),
            secondes: v.len(),
        })
    }
}

/// Note une seconde de jeu et écrit la minute finie dans la base, à part du journal.
pub fn relever(p: &Partage, ts_ms: i64, m: Mesure, apercu: Option<&Apercu>, build: Option<&str>) {
    let lieu = apercu
        .and_then(|a| a.lieu.as_ref())
        .and_then(|l| l.chemin.last())
        .map(String::as_str);
    let finie = p.mesures.lock().unwrap().noter(ts_ms, m, lieu);
    let Some((debut, minute)) = finie else { return };
    // Les réglages peuvent changer en pleine partie : on relit ceux du moment.
    let empreinte = Fichier::du_joueur(p, COPIE)
        .and_then(|f| valeurs_du_jeu(&f.xml()?))
        .map(|v| profil(&v))
        .ok();
    let mut donnees = serde_json::to_value(&minute).unwrap_or_default();
    donnees["profil"] = empreinte.into();
    ecrire_mesure(p, debut, "minute", build, donnees)
        .unwrap_or_else(|e| crate::signaler!("mesure : {e}"));
}

fn ecrire_mesure(
    p: &Partage,
    ts_ms: i64,
    genre: &str,
    build: Option<&str>,
    donnees: serde_json::Value,
) -> Result<(), String> {
    let j = p.journal.lock().unwrap();
    j.as_ref()
        .ok_or("journal indisponible")?
        .ajouter_mesure(&journal::Mesure {
            ts_ms,
            genre: genre.into(),
            version_jeu: build.map(str::to_owned),
            donnees,
        })
        .map_err(|e| e.to_string())
}

async fn en_fond(
    p: Appli<'_>,
    action: impl FnOnce(&Fichier) -> Result<(), String> + Send + 'static,
    ecrit: bool,
) -> Result<VueGraphismes, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || {
        let ouvert = jeu_ouvert()?;
        if ecrit && ouvert {
            return Err("Ferme d'abord Star Citizen : il réécrit ces réglages en tournant.".into());
        }
        let fichier = Fichier::du_joueur(&p, COPIE)?;
        action(&fichier)?;
        vue(&fichier, ouvert)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn lire_graphismes(p: Appli<'_>) -> Result<VueGraphismes, String> {
    en_fond(p, |_| Ok(()), false).await
}

/// Écrit seulement les réglages donnés (ceux que le joueur vient de choisir).
#[tauri::command]
pub async fn enregistrer_graphismes(
    p: Appli<'_>,
    valeurs: BTreeMap<String, i32>,
) -> Result<VueGraphismes, String> {
    en_fond(p, move |f| enregistrer(f, &valeurs), true).await
}

/// Remet les réglages d'avant le premier passage de l'app.
#[tauri::command]
pub async fn revenir_graphismes(p: Appli<'_>) -> Result<VueGraphismes, String> {
    en_fond(p, |f| f.revenir(est_a_nous), true).await
}

#[derive(Serialize)]
pub struct Mesures {
    minutes: Vec<journal::Mesure>,
    essais: Vec<journal::Mesure>,
}

#[tauri::command]
pub async fn mesures_graphismes(p: Appli<'_>) -> Result<Mesures, String> {
    let j = p.journal.lock().unwrap();
    let j = j.as_ref().ok_or("journal indisponible")?;
    let lire = |genre, n| j.mesures(genre, n).map_err(|e| e.to_string());
    Ok(Mesures {
        minutes: lire("minute", MINUTES_RENDUES)?,
        essais: lire("essai", ESSAIS_RENDUS)?,
    })
}

/// Les mesures reçues depuis cet instant, une par seconde.
#[tauri::command]
pub async fn direct_graphismes(p: Appli<'_>, depuis_ms: i64) -> Result<Vec<(i64, Mesure)>, String> {
    let r = p.mesures.lock().unwrap();
    Ok(r.secondes
        .iter()
        .filter(|(t, _)| *t >= depuis_ms)
        .cloned()
        .collect())
}

/// Garde le résultat d'un essai. La partie simulée n'en laisse pas : elle fausserait les vrais.
#[tauri::command]
pub async fn garder_essai_graphismes(
    p: Appli<'_>,
    ts_ms: i64,
    version_jeu: Option<String>,
    essai: serde_json::Value,
) -> Result<(), String> {
    if p.demo.load(Ordering::Relaxed) {
        return Err("Un essai de la démo n'est pas gardé.".into());
    }
    if !essai.is_object() || essai.to_string().len() > 8_192 {
        return Err("essai illisible".into());
    }
    ecrire_mesure(&p, ts_ms, "essai", version_jeu.as_deref(), essai)
}

#[tauri::command]
pub async fn effacer_mesures_graphismes(p: Appli<'_>) -> Result<(), String> {
    let j = p.journal.lock().unwrap();
    let j = j.as_ref().ok_or("journal indisponible")?;
    for genre in ["minute", "essai"] {
        j.effacer_mesures(genre).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Écrit le préréglage ReShade dans le dossier du Copilote, jamais dans celui du jeu, et le montre.
#[tauri::command]
pub async fn preparer_preset_graphismes(p: Appli<'_>) -> Result<PathBuf, String> {
    let dossier = p.dossier_donnees().join("reshade");
    let fichier = dossier.join(&PAQUET.reshade.prereglage.nom);
    std::fs::create_dir_all(&dossier)
        .and_then(|()| std::fs::write(&fichier, prereglage()))
        .map_err(|e| format!("Écriture impossible : {e}"))?;
    if let Err(e) = tauri_plugin_opener::reveal_item_in_dir(&fichier) {
        crate::signaler!("explorateur : {e}");
    }
    Ok(fichier)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PROFIL: &str = "<Attributes Version=\"35\">\r\n <Attr name=\"GameTelemetryDebugInfo\" value=\"1\"/>\r\n <Attr name=\"GameTelemetryPassphrase\" value=\"secret &amp; exemple\"/>\r\n <Attr name=\"SysSpec_PlanetVolumetricClouds\" value=\"4\"/>\r\n <Attr name=\"Upscaling\" value=\"2\"/>\r\n</Attributes>\r\n";
    const JOURNAL: &str = include_str!("../../../fixtures/gamelog/5.0.0-graphismes.log");

    fn fichier(nom: &str) -> Fichier {
        let base =
            std::env::temp_dir().join(format!("copilote-graphismes-{nom}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let profil = base.join("LIVE/user/client/0/Profiles/default");
        std::fs::create_dir_all(&profil).unwrap();
        std::fs::create_dir_all(base.join("LIVE/Bin64")).unwrap();
        std::fs::write(profil.join("attributes.xml"), PROFIL).unwrap();
        std::fs::write(base.join("LIVE/Game.log"), JOURNAL).unwrap();
        Fichier::depuis(base.join("LIVE"), &base.join("app"), COPIE).unwrap()
    }

    fn v(liste: &[(&str, i32)]) -> BTreeMap<String, i32> {
        liste.iter().map(|(n, x)| (n.to_string(), *x)).collect()
    }

    #[test]
    fn applique_puis_remet_a_l_octet_pres() {
        let f = fichier("aller-retour");
        let avant = vue(&f, false).unwrap();
        enregistrer(
            &f,
            &v(&[("SysSpec_PlanetVolumetricClouds", 3), ("VSync", 0)]),
        )
        .unwrap();
        let apres = vue(&f, false).unwrap();
        assert_eq!(apres.valeurs["SysSpec_PlanetVolumetricClouds"], 3);
        assert_eq!(apres.valeurs["VSync"], 0);
        assert!(apres.peut_revenir && apres.profil != avant.profil);
        f.revenir(est_a_nous).unwrap();
        assert_eq!(f.xml().unwrap(), PROFIL);
        assert_eq!(vue(&f, false).unwrap().profil, avant.profil);
    }

    #[test]
    fn refuse_ce_que_le_paquet_ne_permet_pas_et_garde_le_secret() {
        let f = fichier("refus");
        for (id, x) in [
            ("Upscaling", 1),
            ("GameTelemetryPassphrase", 1),
            ("SysSpec_GasCloud", 5),
            ("SysSpec_TextureGround", 2),
            ("VSync", 2),
        ] {
            assert!(enregistrer(&f, &v(&[(id, x)])).is_err(), "{id} = {x}");
        }
        assert_eq!(f.xml().unwrap(), PROFIL);
        enregistrer(&f, &v(&[("SysSpec_GasCloud", -1)])).unwrap();
        let vue = serde_json::to_string(&vue(&f, false).unwrap()).unwrap();
        let copie = std::fs::read_to_string(&f.avant).unwrap();
        for t in [&vue, &copie] {
            assert!(!t.contains("secret") && !t.contains("Passphrase"), "{t}");
        }
    }

    #[test]
    fn lit_le_pc_et_les_bilans_des_journaux() {
        let v = vue(&fichier("journaux"), false).unwrap();
        assert_eq!(v.materiel.unwrap().vram_mo, Some(11943));
        assert_eq!(v.bilans[0].images_s, 62.9);
        assert_eq!(v.reshade, None);
    }

    #[test]
    fn reconnait_reshade_mais_pas_une_autre_dll() {
        let f = fichier("reshade");
        let bin = f.jeu.join("Bin64");
        std::fs::write(bin.join("dxgi.dll"), b"une autre surcouche").unwrap();
        assert_eq!(chercher_reshade(&bin), None);
        std::fs::write(bin.join("ReShade.ini"), "[GENERAL]").unwrap();
        std::fs::write(
            bin.join("ReShade.log"),
            "INFO | Initializing crosire's ReShade version '6.7.3.2098' (64-bit)",
        )
        .unwrap();
        let r = chercher_reshade(&bin).unwrap();
        assert_eq!(r.version.as_deref(), Some("6.7.3.2098"));
        assert_eq!(r.fichiers, ["ReShade.ini", "ReShade.log"]);
        assert!(r.demarre && !r.effets && !r.prereglage);
        let effets = bin.join("reshade-shaders/Shaders/SweetFX");
        std::fs::create_dir_all(&effets).unwrap();
        for e in EFFETS {
            std::fs::write(effets.join(e), "").unwrap();
        }
        std::fs::write(
            bin.join("ReShade.ini"),
            "[GENERAL]\r\nPresetPath=.\\Copilote.ini\r\n",
        )
        .unwrap();
        let r = chercher_reshade(&bin).unwrap();
        assert!(r.effets && r.prereglage);
        assert!(prereglage().contains("[CAS.fx]\r\nContrast=0.000000\r\nSharpening=0.500000\r\n"));
    }

    #[test]
    fn resume_chaque_minute_et_ignore_les_minutes_creuses() {
        let m = |images_s: f32| Mesure {
            images_s,
            image_ms: 1000.0 / images_s,
            principal_ms: 10.0,
            rendu_ms: 6.0,
            carte_ms: Some(7.0),
            vram_mo: Some(7000),
            vram_budget_mo: Some(11000),
            ping_ms: None,
            serveur_s: None,
        };
        let mut r = Releveur::default();
        for s in 0..60 {
            let ips = if s < 6 { 40.0 } else { 60.0 };
            assert!(r.noter(s * 1000, m(ips), Some("Area18")).is_none());
        }
        let (debut, minute) = r.noter(60_000, m(60.0), None).unwrap();
        assert_eq!((debut, minute.secondes), (0, 60));
        assert_eq!((minute.images_s, minute.images_s_bas), (58.0, 40.0));
        assert_eq!(minute.lieu.as_deref(), Some("Area18"));
        // Une seule seconde dans la minute suivante : rien à garder.
        assert!(r.noter(120_000, m(60.0), None).is_none());
        for s in 0..400 {
            r.noter(180_000 + s * 1000, m(60.0), None);
        }
        assert_eq!(r.secondes.len(), SECONDES_GARDEES);
    }
}
