//! HidHide : cacher les vrais sticks aux jeux, pour que Star Citizen ne voie que les vJoy remplis par
//! Joystick Gremlin. L'app passe par l'outil officiel `HidHideCLI.exe` (ADR 0017), jamais par le pilote.
//!
//! Trois pièges de cet outil, lus dans son code source (nefarius/HidHide) :
//! - il rend toujours le code 0, même refusé : on relit l'état après chaque écriture ;
//! - il lit des ordres sur l'entrée standard si elle est redirigée : on la branche sur `NUL` ;
//! - il écrit un octet par caractère (Latin-1), pas de l'UTF-8.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

#[derive(Serialize, Default, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EtatHidHide {
    pub installe: bool,
    pub version: Option<String>,
    /// Le masquage est en marche.
    pub actif: bool,
    /// Liste d'applications inversée : elle devient une liste d'interdits. L'app n'y touche pas.
    pub inverse: bool,
    /// Programmes qui voient quand même les appareils cachés.
    pub applis: Vec<String>,
    /// Manettes et sticks branchés, appareils virtuels compris.
    pub appareils: Vec<Appareil>,
    pub erreur: Option<String>,
}

#[derive(Serialize, Default, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Appareil {
    /// `VID_xxxx&PID_xxxx` : reste le même quand on change de prise USB.
    pub cle: String,
    pub nom: String,
    /// vJoy : ce que le jeu doit voir, à ne jamais cacher.
    pub vjoy: bool,
    /// Sur la liste des appareils cachés (sans effet si le masquage est arrêté).
    pub cache: bool,
    /// Un programme ordinaire peut-il l'ouvrir ? Essayé pour de vrai, depuis l'app ; None = pas su.
    pub visible: Option<bool>,
    #[serde(skip)]
    chemins: Vec<String>,
}

// Ce que rend `--dev-gaming`.
#[derive(Deserialize)]
struct Groupe {
    #[serde(rename = "friendlyName")]
    nom: String,
    devices: Vec<Hid>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Hid {
    present: bool,
    gaming_device: bool,
    symbolic_link: String,
    product: String,
    device_instance_path: String,
    base_container_device_instance_path: String,
    base_container_class_guid: String,
    base_container_device_count: usize,
}

const VJOY: &str = "VID_1234&PID_BEAD";
/// Classes Windows « HIDClass » et « XUSB » : les seules où HidHide cache aussi l'appareil parent.
const CLASSES_PARENT: [&str; 2] = [
    "745a17a0-74d3-11d0-b6fe-00a0c90f57da",
    "d61ca365-5af4-4486-998b-9db734c6ca3e",
];

fn cle(chemin: &str) -> Option<String> {
    let milieu = chemin.split('\\').nth(1)?.to_uppercase();
    let morceaux: Vec<&str> = milieu
        .split('&')
        .filter(|m| m.starts_with("VID_") || m.starts_with("PID_"))
        .collect();
    (morceaux.len() == 2).then(|| morceaux.join("&"))
}

fn contient(liste: &[String], x: &str) -> bool {
    liste.iter().any(|y| y.eq_ignore_ascii_case(x))
}

/// Les valeurs entre guillemets des lignes `--app-reg "…"` ou `--dev-hide "…"`.
fn valeurs(sortie: &str, option: &str) -> Vec<String> {
    sortie
        .lines()
        .filter_map(|l| l.trim().strip_prefix(option))
        .map(|v| v.trim().trim_matches('"').to_string())
        .collect()
}

/// Lit la sortie de `--cloak-state --dev-list --dev-gaming --app-list`.
fn lire_sortie(sortie: &str, inverse: bool, visible: impl Fn(&str) -> Option<bool>) -> EtatHidHide {
    let caches = valeurs(sortie, "--dev-hide ");
    let mut etat = EtatHidHide {
        installe: true,
        actif: sortie.lines().any(|l| l.trim() == "--cloak-on"),
        inverse,
        applis: valeurs(sortie, "--app-reg "),
        ..Default::default()
    };
    // La liste JSON commence une ligne ; un nom d'appareil peut contenir « [L] ».
    let debut = sortie
        .match_indices('[')
        .map(|(i, _)| i)
        .find(|i| sortie[..*i].lines().last().unwrap_or("").trim().is_empty());
    let groupes: Result<Vec<Groupe>, _> = match debut {
        Some(i) => serde_json::Deserializer::from_str(&sortie[i..])
            .into_iter()
            .next()
            .unwrap_or_else(|| Ok(Vec::new())),
        None => {
            etat.erreur = Some("HidHide n'a pas donné la liste des appareils".into());
            return etat;
        }
    };
    match groupes {
        Err(e) => etat.erreur = Some(format!("Réponse de HidHide illisible : {e}")),
        Ok(groupes) => {
            etat.appareils = groupes
                .iter()
                .filter_map(|g| appareil(g, &caches, &visible))
                .collect()
        }
    }
    etat
}

fn appareil(
    g: &Groupe,
    caches: &[String],
    visible: &impl Fn(&str) -> Option<bool>,
) -> Option<Appareil> {
    let presents: Vec<&Hid> = g.devices.iter().filter(|d| d.present).collect();
    // Un appareil déjà caché peut perdre sa mention « jeu » : le chemin suffit alors.
    let jeu: Vec<&&Hid> = presents.iter().filter(|d| d.gaming_device).collect();
    let premier = jeu.first().copied().or(presents.first())?;
    let cle = cle(&premier.device_instance_path)?;
    let mut chemins: Vec<String> = presents
        .iter()
        .map(|d| d.device_instance_path.clone())
        .collect();
    // Comme la fenêtre de HidHide : le parent aussi, s'il ne porte que des appareils HID.
    let classe = premier
        .base_container_class_guid
        .trim_matches(['{', '}'])
        .to_lowercase();
    if !premier.base_container_device_instance_path.is_empty()
        && CLASSES_PARENT.contains(&classe.as_str())
        && premier.base_container_device_count == g.devices.len()
    {
        chemins.push(premier.base_container_device_instance_path.clone());
    }
    Some(Appareil {
        vjoy: cle == VJOY,
        cache: jeu
            .iter()
            .all(|d| contient(caches, &d.device_instance_path))
            && contient(caches, &premier.device_instance_path),
        visible: visible(&premier.symbolic_link),
        nom: if premier.product.trim().is_empty() {
            g.nom.trim().to_string()
        } else {
            premier.product.trim().to_string()
        },
        cle,
        chemins,
    })
}

/// Les ordres pour cacher : Joystick Gremlin d'abord autorisé, sinon il perdrait lui aussi les sticks.
fn ordres_masquer(etat: &EtatHidHide, cles: &[String], gremlin: &Path) -> Vec<String> {
    let mut o = vec!["--app-reg".to_string(), gremlin.display().to_string()];
    for c in choisis(etat, cles).flat_map(|a| &a.chemins) {
        o.extend(["--dev-hide".to_string(), c.clone()]);
    }
    o.push("--cloak-on".into());
    o
}

fn ordres_montrer(etat: &EtatHidHide, cles: &[String]) -> Vec<String> {
    choisis(etat, cles)
        .flat_map(|a| &a.chemins)
        .flat_map(|c| ["--dev-unhide".to_string(), c.clone()])
        .collect()
}

fn choisis<'a>(
    etat: &'a EtatHidHide,
    cles: &'a [String],
) -> impl Iterator<Item = &'a Appareil> + 'a {
    etat.appareils
        .iter()
        .filter(move |a| !a.vjoy && contient(cles, &a.cle))
}

/// `HidHideCLI.exe`, dans `Program Files\Nefarius Software Solutions…\HidHide\[x64\]`.
pub fn trouver_cli() -> Option<PathBuf> {
    let programmes = PathBuf::from(std::env::var_os("ProgramFiles")?);
    std::fs::read_dir(programmes)
        .ok()?
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with("Nefarius"))
        .flat_map(|e| {
            let d = e.path().join("HidHide");
            [
                d.join("HidHideCLI.exe"),
                d.join("x64").join("HidHideCLI.exe"),
            ]
        })
        .find(|p| p.is_file())
}

fn executer(cli: &Path, ordres: &[String]) -> Result<String, String> {
    // Le pilote n'accepte qu'un programme à la fois : deux étapes de l'écran ne l'appellent pas ensemble.
    static UN_SEUL: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _garde = UN_SEUL.lock().unwrap_or_else(|e| e.into_inner());
    let mut c = std::process::Command::new(cli);
    c.args(ordres).stdin(std::process::Stdio::null());
    crate::lancement::sans_fenetre(&mut c);
    let s = c.output().map_err(|e| format!("HidHide : {e}"))?;
    let erreur = latin1(&s.stderr);
    if !erreur.trim().is_empty() {
        return Err(expliquer(erreur.trim()));
    }
    Ok(latin1(&s.stdout))
}

fn latin1(octets: &[u8]) -> String {
    octets.iter().map(|&o| o as char).collect()
}

fn expliquer(erreur: &str) -> String {
    // La fenêtre de HidHide, tant qu'elle est ouverte, garde le pilote pour elle.
    format!(
        "HidHide a refusé : {erreur}. Si sa fenêtre de réglage est ouverte, ferme-la et réessaie."
    )
}

/// Un programme ordinaire peut-il ouvrir cet appareil ? L'app n'est pas sur la liste des programmes
/// autorisés : elle voit exactement ce que voit le jeu.
fn ouvrable(lien: &str) -> Option<bool> {
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const PARTAGE_LECTURE_ECRITURE: u32 = 3;
        const ACCES_REFUSE: i32 = 5;
        match std::fs::OpenOptions::new()
            .access_mode(0)
            .share_mode(PARTAGE_LECTURE_ECRITURE)
            .open(lien)
        {
            Ok(_) => Some(true),
            Err(e) if e.raw_os_error() == Some(ACCES_REFUSE) => Some(false),
            Err(_) => None,
        }
    }
    #[cfg(not(windows))]
    {
        let _ = lien;
        None
    }
}

pub fn lire() -> EtatHidHide {
    let Some(cli) = trouver_cli() else {
        return EtatHidHide::default();
    };
    let ordres = ["--cloak-state", "--dev-list", "--dev-gaming", "--app-list"].map(String::from);
    match executer(&cli, &ordres) {
        // `--inv-state` n'existe pas dans les vieilles versions, qui n'ont pas non plus ce mode.
        Ok(sortie) => {
            let inverse =
                executer(&cli, &["--inv-state".into()]).is_ok_and(|s| s.contains("--inv-on"));
            EtatHidHide {
                version: executer(&cli, &["--version".into()])
                    .ok()
                    .and_then(|s| crate::versions_outils::lire_numero(&s)),
                ..lire_sortie(&sortie, inverse, ouvrable)
            }
        }
        Err(e) => EtatHidHide {
            installe: true,
            erreur: Some(e),
            ..Default::default()
        },
    }
}

/// Cache (ou montre de nouveau) les appareils choisis, puis relit l'état pour être sûr du résultat.
pub fn regler(
    masquer: bool,
    cles: &[String],
    gremlin: Option<&Path>,
) -> Result<EtatHidHide, String> {
    let cli = trouver_cli().ok_or("HidHide n'est pas installé")?;
    let avant = lire();
    if let Some(e) = avant.erreur {
        return Err(e);
    }
    let ordres = if masquer {
        if avant.inverse {
            return Err("HidHide est en mode inversé : décoche « Inverse application cloak » dans sa fenêtre.".into());
        }
        let gremlin = gremlin
            .ok_or("Indique d'abord où est Joystick Gremlin : sans lui, tes sticks ne répondraient plus nulle part.")?;
        if choisis(&avant, cles).next().is_none() {
            return Err("Aucun des sticks choisis n'est branché.".into());
        }
        ordres_masquer(&avant, cles, gremlin)
    } else {
        ordres_montrer(&avant, cles)
    };
    if !ordres.is_empty() {
        executer(&cli, &ordres)?;
    }
    let apres = lire();
    if let Some(e) = apres.erreur {
        return Err(e);
    }
    let fait = choisis(&apres, cles).all(|a| a.cache == masquer) && (!masquer || apres.actif);
    if fait {
        Ok(apres)
    } else {
        Err("HidHide n'a pas gardé le réglage. Ouvre sa fenêtre pour vérifier.".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Forme de la sortie recopiée du code source de HidHideCLI ; appareils inventés.
    fn hid(produit: &str, chemin: &str, parent: &str, nb: usize, present: bool) -> String {
        format!(
            r#"{{ "present" : {present} ,
"gamingDevice" : true ,
"symbolicLink" : "\\\\?\\{}" ,
"vendor" : "Fabricant" ,
"product" : "{produit}" ,
"serialNumber" : "" ,
"usage" : "Generic Desktop / Joystick" ,
"description" : "HID" ,
"deviceInstancePath" : "{}" ,
"xusbDeviceInstancePath" : "" ,
"baseContainerDeviceInstancePath" : "{}" ,
"baseContainerClassGuid" : "{{745A17A0-74D3-11D0-B6FE-00A0C90F57DA}}" ,
"baseContainerDeviceCount" : {nb} }}"#,
            chemin.replace('\\', "#"),
            chemin.replace('\\', "\\\\"),
            parent.replace('\\', "\\\\"),
        )
    }

    fn sortie(actif: bool, caches: &[&str]) -> String {
        let groupe = |nom: &str, d: String| {
            format!("{{ \"friendlyName\" : \"{nom}\" , \"devices\" : [\n{d} ] }} ")
        };
        let mut s = format!("--cloak-{}\r\n", if actif { "on" } else { "off" });
        for c in caches {
            s += &format!("--dev-hide \"{c}\"\r\n");
        }
        s += " [ ";
        s += &[
            groupe(
                "Stick [L]",
                hid(
                    "Sol-R [L] Flightstick",
                    r"HID\VID_044F&PID_0422\7&1&0&0000",
                    r"USB\VID_044F&PID_0422\5&1",
                    1,
                    true,
                ),
            ),
            groupe(
                "Stick [R]",
                hid(
                    "Sol-R [R] Flightstick",
                    r"HID\VID_044F&PID_042A\7&2&0&0000",
                    r"USB\VID_044F&PID_042A\5&2",
                    3,
                    true,
                ),
            ),
            groupe(
                "vJoy",
                hid(
                    "vJoy - Virtual Joystick",
                    r"HID\HIDCLASS&VID_1234&PID_BEAD\1&0",
                    "",
                    0,
                    true,
                ),
            ),
            groupe(
                "Absent",
                hid(
                    "Vieille manette",
                    r"HID\VID_045E&PID_0001\7&9",
                    "",
                    0,
                    false,
                ),
            ),
        ]
        .join(",\n");
        s + "] \r\n\r\n--app-reg \"D:\\Jeux\\Joystick\\joystick_gremlin.exe\"\r\n"
    }

    const GAUCHE: &str = r"HID\VID_044F&PID_0422\7&1&0&0000";

    #[test]
    fn lit_l_etat_et_les_appareils() {
        let e = lire_sortie(&sortie(true, &[&GAUCHE.to_lowercase()]), false, |_| {
            Some(true)
        });
        assert!(e.actif && e.erreur.is_none(), "{e:?}");
        assert_eq!(e.applis, [r"D:\Jeux\Joystick\joystick_gremlin.exe"]);
        let noms: Vec<_> = e
            .appareils
            .iter()
            .map(|a| (a.nom.as_str(), a.cache, a.vjoy))
            .collect();
        assert_eq!(
            noms,
            [
                ("Sol-R [L] Flightstick", true, false),
                ("Sol-R [R] Flightstick", false, false),
                ("vJoy - Virtual Joystick", false, true),
            ]
        );
        assert_eq!(e.appareils[0].cle, "VID_044F&PID_0422");
    }

    #[test]
    fn autorise_gremlin_avant_de_cacher_et_ne_cache_jamais_vjoy() {
        let e = lire_sortie(&sortie(false, &[]), false, |_| None);
        let cles = ["VID_044F&PID_0422", "vid_044f&pid_042a", VJOY].map(String::from);
        let o = ordres_masquer(
            &e,
            &cles,
            Path::new(r"D:\Jeux\Joystick\joystick_gremlin.exe"),
        );
        assert_eq!(o[0], "--app-reg");
        assert_eq!(o.last().unwrap(), "--cloak-on");
        let caches: Vec<_> = o.iter().skip(2).filter(|x| !x.starts_with("--")).collect();
        // Le parent du stick gauche ne porte que lui ; celui du droit porte autre chose : on le laisse.
        assert_eq!(
            caches,
            [
                GAUCHE,
                r"USB\VID_044F&PID_0422\5&1",
                r"HID\VID_044F&PID_042A\7&2&0&0000"
            ]
        );
    }

    #[test]
    fn montrer_ne_touche_pas_aux_autres_appareils_ni_au_masquage() {
        let e = lire_sortie(&sortie(true, &[GAUCHE]), false, |_| None);
        let o = ordres_montrer(&e, &["VID_044F&PID_0422".to_string()]);
        assert_eq!(
            o,
            [
                "--dev-unhide",
                GAUCHE,
                "--dev-unhide",
                r"USB\VID_044F&PID_0422\5&1"
            ]
        );
    }

    #[test]
    fn une_reponse_coupee_donne_une_erreur() {
        let s = sortie(true, &[]);
        assert!(lire_sortie(&s[..400], false, |_| None).erreur.is_some());
        assert!(lire_sortie("--cloak-on\r\n", false, |_| None)
            .erreur
            .is_some());
    }
}
