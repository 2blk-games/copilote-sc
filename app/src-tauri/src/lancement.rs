//! Écran Lancement : trouver, ouvrir et fermer Joystick Gremlin, lister ses profils, lire les manettes
//! que voit un programme ordinaire, ouvrir le lanceur RSI (ADR 0017).
//! Joystick Gremlin n'a pas d'interface de commande : on passe par ses options de démarrage officielles
//! (`--profile`, `--enable`, `--start-minimized`, présentes de la R14 à la R16). Changer de profil
//! demande donc de le fermer puis de le rouvrir.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use serde::Serialize;

use crate::hidhide::{self, EtatHidHide};
use crate::{commandes, versions_outils, Etat, Partage};

const GREMLIN: &str = "joystick_gremlin.exe";
const JEU: &str = "StarCitizen.exe";
const LANCEUR: &str = "RSI Launcher.exe";

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProfilGremlin {
    pub nom: String,
    pub chemin: PathBuf,
    /// Dernière modification, en ms depuis 1970.
    pub modifie_ms: u64,
    /// Noms des sticks auxquels ce profil donne au moins une action.
    pub sticks: Vec<String>,
    pub modes: Vec<String>,
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct EtatGremlin {
    pub exe: Option<PathBuf>,
    /// None : pas su (avant la 14.3, rien ne la donne).
    pub version: Option<String>,
    pub lance: bool,
    /// Dernier profil ouvert par Joystick Gremlin, d'après sa configuration.
    pub charge: Option<PathBuf>,
    /// Profil à utiliser : celui choisi dans l'app, sinon le dernier ouvert.
    pub choisi: Option<PathBuf>,
    pub profils: Vec<ProfilGremlin>,
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct EtatJeu {
    pub lance: bool,
    pub lanceur: Option<PathBuf>,
    /// Le programme tourne, peut-être sans fenêtre (près de l'horloge).
    pub lanceur_ouvert: bool,
    /// Il a une fenêtre, même réduite.
    pub lanceur_visible: bool,
}

/// Une manette telle que Windows la donne à un programme ordinaire.
#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Manette {
    pub index: u32,
    pub vjoy: bool,
    pub axes: [u32; 6],
    pub boutons: u32,
    pub chapeau: u32,
}

/// Pas de fenêtre noire qui clignote quand on appelle un outil en ligne de commande.
pub fn sans_fenetre(c: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const SANS_FENETRE: u32 = 0x0800_0000;
        c.creation_flags(SANS_FENETRE);
    }
    #[cfg(not(windows))]
    let _ = c;
}

fn sortie(prog: &str, args: &[&str]) -> Option<String> {
    let mut c = Command::new(prog);
    c.args(args).stdin(std::process::Stdio::null());
    sans_fenetre(&mut c);
    Some(String::from_utf8_lossy(&c.output().ok()?.stdout).into_owned())
}

/// Noms et numéros des programmes ouverts, tirés de `tasklist /FO CSV /NH`.
fn lire_programmes(csv: &str) -> Vec<(String, u32)> {
    csv.lines()
        .filter_map(|l| {
            let mut champs = l.strip_prefix('"')?.split("\",\"");
            Some((champs.next()?.to_string(), champs.next()?.parse().ok()?))
        })
        .collect()
}

struct Programmes(Vec<(String, u32)>);
impl Programmes {
    fn lire() -> Self {
        Self(
            sortie("tasklist", &["/FO", "CSV", "/NH"])
                .map(|s| lire_programmes(&s))
                .unwrap_or_default(),
        )
    }
    fn ouvert(&self, exe: &str) -> bool {
        !self.numeros(exe).is_empty()
    }
    fn numeros(&self, exe: &str) -> Vec<u32> {
        self.0
            .iter()
            .filter(|(n, _)| n.eq_ignore_ascii_case(exe))
            .map(|(_, numero)| *numero)
            .collect()
    }
}

fn est_exe(p: &Path, nom: &str) -> bool {
    p.is_file()
        && p.file_name()
            .is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case(nom))
}

/// Cherche un programme dans un dossier et ses sous-dossiers proches, sans fouiller tout le disque.
fn chercher(dossier: &Path, nom: &str, profondeur: u32, reste: &mut u32) -> Option<PathBuf> {
    let direct = dossier.join(nom);
    if direct.is_file() {
        return Some(direct);
    }
    if profondeur == 0 {
        return None;
    }
    for e in std::fs::read_dir(dossier).ok()?.flatten() {
        *reste = reste.checked_sub(1)?;
        if e.file_type().is_ok_and(|t| t.is_dir()) {
            if let Some(p) = chercher(&e.path(), nom, profondeur - 1, reste) {
                return Some(p);
            }
        }
    }
    None
}

/// Le fichier d'un programme ouvert, d'après son numéro.
#[cfg(windows)]
fn fichier_du_programme(numero: u32) -> Option<PathBuf> {
    use std::ffi::{c_void, OsString};
    use std::os::windows::ffi::OsStringExt;
    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(acces: u32, herite: i32, numero: u32) -> *mut c_void;
        fn QueryFullProcessImageNameW(
            programme: *mut c_void,
            drapeaux: u32,
            nom: *mut u16,
            taille: *mut u32,
        ) -> i32;
        fn CloseHandle(objet: *mut c_void) -> i32;
    }
    const LIRE_LE_NOM: u32 = 0x1000; // PROCESS_QUERY_LIMITED_INFORMATION
    let mut nom = [0u16; 1024];
    let mut taille = nom.len() as u32;
    // SAFETY : le tampon et sa taille vont ensemble, et le programme ouvert est refermé.
    let lu = unsafe {
        let programme = OpenProcess(LIRE_LE_NOM, 0, numero);
        if programme.is_null() {
            return None;
        }
        let lu = QueryFullProcessImageNameW(programme, 0, nom.as_mut_ptr(), &mut taille);
        CloseHandle(programme);
        lu
    };
    (lu != 0).then(|| PathBuf::from(OsString::from_wide(&nom[..taille as usize])))
}
#[cfg(not(windows))]
fn fichier_du_programme(_: u32) -> Option<PathBuf> {
    None
}

/// Où est Joystick Gremlin : programme ouvert, réglage, emplacement d'installation, à côté du profil,
/// puis programmes autorisés dans HidHide. Celui qui est ouvert passe devant le réglage : chaque version a
/// son dossier, et le joueur qui en ouvre une nouvelle lui-même n'a pas à la montrer à l'app.
fn trouver_exe(
    regle: Option<&Path>,
    profil: Option<&Path>,
    ouvert: Option<PathBuf>,
) -> Option<PathBuf> {
    if let Some(p) = ouvert.filter(|p| est_exe(p, GREMLIN)) {
        return Some(p);
    }
    if let Some(p) = regle.filter(|p| est_exe(p, GREMLIN)) {
        return Some(p.to_path_buf());
    }
    let installe = ["ProgramFiles(x86)", "ProgramFiles"]
        .iter()
        .filter_map(std::env::var_os)
        .map(|d| {
            PathBuf::from(d)
                .join("H2ik")
                .join("Joystick Gremlin")
                .join(GREMLIN)
        })
        .find(|p| p.is_file());
    installe
        .or_else(|| {
            let mut reste = 3000;
            profil?
                .ancestors()
                .skip(1)
                .take(2)
                .filter(|d| d.parent().is_some()) // jamais la racine d'un disque
                .find_map(|d| chercher(d, GREMLIN, 2, &mut reste))
        })
        .or_else(|| {
            hidhide::lire()
                .applis
                .iter()
                .map(PathBuf::from)
                .find(|p| est_exe(p, GREMLIN))
        })
}

/// Les sticks dont le profil se sert vraiment. La liste `<devices>` ne suffit pas : Joystick Gremlin y
/// garde tous les appareils déjà rencontrés et ne l'épure jamais (gremlin/profile.py, DeviceDatabase).
/// Profil de Nate, 23/12/2026 : 7 appareils listés (ses 2 sticks, 2 anciens, 3 vJoy), 2 utilisés.
fn sticks_utilises(racine: roxmltree::Node) -> Vec<String> {
    let texte = |n: roxmltree::Node, balise: &str| -> String {
        n.children()
            .find(|e| e.has_tag_name(balise))
            .and_then(|e| e.text())
            .map(|t| t.trim().to_string())
            .unwrap_or_default()
    };
    let dans = |bloc: &'static str, balise: &'static str| {
        racine
            .children()
            .filter(move |n| n.has_tag_name(bloc))
            .flat_map(|n| n.children())
            .filter(move |n| n.has_tag_name(balise))
    };
    let utilises: Vec<String> = dans("inputs", "input")
        .filter(|i| {
            i.children().any(|c| c.has_tag_name("action-configuration"))
                && matches!(texte(*i, "input-type").as_str(), "axis" | "button" | "hat")
        })
        .map(|i| texte(i, "device-id").to_lowercase())
        .collect();
    dans("devices", "device")
        .filter(|d| utilises.contains(&texte(*d, "device-id").to_lowercase()))
        .map(|d| texte(d, "device-name"))
        .filter(|n| !n.is_empty() && !n.to_lowercase().contains("vjoy"))
        .collect()
}

fn lire_profil(chemin: &Path) -> Option<ProfilGremlin> {
    let f = commandes::lire_texte(chemin)?;
    let doc = roxmltree::Document::parse(&f.xml).ok()?;
    let racine = doc.root_element();
    if !racine.has_tag_name("profile") {
        return None;
    }
    let modes = racine
        .children()
        .find(|n| n.has_tag_name("modes"))
        .map(|m| {
            m.children()
                .filter(|n| n.has_tag_name("mode"))
                .filter_map(|n| n.text())
                .map(|t| t.trim().to_string())
                .collect()
        })
        .unwrap_or_default();
    Some(ProfilGremlin {
        nom: f.nom,
        chemin: f.chemin,
        modifie_ms: std::fs::metadata(chemin)
            .and_then(|m| m.modified())
            .ok()
            .and_then(|d| d.duration_since(std::time::UNIX_EPOCH).ok())
            .map_or(0, |d| d.as_millis() as u64),
        sticks: sticks_utilises(racine),
        modes,
    })
}

/// Les profils connus : le choisi, ceux ouverts récemment, et leurs voisins de dossier.
fn lister_profils(connus: &[PathBuf]) -> Vec<ProfilGremlin> {
    let mut chemins: Vec<PathBuf> = connus.to_vec();
    let mut dossiers: Vec<&Path> = connus.iter().filter_map(|p| p.parent()).collect();
    dossiers.sort();
    dossiers.dedup();
    for d in dossiers {
        chemins.extend(
            std::fs::read_dir(d)
                .into_iter()
                .flatten()
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("xml")))
                .take(40),
        );
    }
    let mut vus: Vec<PathBuf> = Vec::new();
    chemins.retain(|p| {
        let nouveau = !vus.iter().any(|v| meme_chemin(v, p));
        if nouveau {
            vus.push(p.clone());
        }
        nouveau
    });
    chemins.iter().filter_map(|p| lire_profil(p)).collect()
}

fn normal(p: &Path) -> String {
    p.to_string_lossy().replace('/', "\\").to_lowercase()
}
/// Joystick Gremlin écrit parfois ses chemins avec des barres obliques, et Windows ignore la casse.
fn meme_chemin(a: &Path, b: &Path) -> bool {
    normal(a) == normal(b)
}

fn etat_gremlin(p: &Partage) -> EtatGremlin {
    let (exe_regle, profil_regle) = {
        let c = p.config.lock().unwrap();
        (c.gremlin_exe.clone(), c.profil_gremlin.clone())
    };
    let conf = commandes::config_gremlin();
    let choisi = profil_regle
        .filter(|f| f.is_file())
        .or_else(|| conf.dernier.clone());
    let numeros = Programmes::lire().numeros(GREMLIN);
    let lance = !numeros.is_empty();
    let ouvert = numeros.into_iter().find_map(fichier_du_programme);
    let exe = trouver_exe(exe_regle.as_deref(), choisi.as_deref(), ouvert);
    let deja = matches!((&exe, &exe_regle), (Some(a), Some(b)) if meme_chemin(a, b));
    if exe.is_some() && !deja {
        // Trouvé une fois : on le retient, la recherche ne se refait pas à chaque lancement.
        let mut c = p.config.lock().unwrap();
        c.gremlin_exe = exe.clone();
        let _ = c.ecrire(&p.fichier_config);
    }
    let connus: Vec<PathBuf> = choisi
        .iter()
        .chain(&conf.dernier)
        .chain(&conf.recents)
        .cloned()
        .collect();
    EtatGremlin {
        version: exe.as_deref().and_then(versions_outils::version_gremlin),
        exe,
        lance,
        charge: conf.dernier,
        choisi,
        profils: lister_profils(&connus),
    }
}

fn options(profil: Option<&Path>, regler: bool) -> Vec<std::ffi::OsString> {
    let mut o = Vec::new();
    if let Some(p) = profil {
        o.extend(["--profile".into(), p.as_os_str().to_owned()]);
    }
    if !regler {
        o.extend(["--enable".into(), "--start-minimized".into()]);
    }
    o
}

fn demarrer(exe: &Path, args: &[std::ffi::OsString]) -> Result<(), String> {
    let mut c = Command::new(exe);
    c.args(args);
    if let Some(d) = exe.parent() {
        c.current_dir(d);
    }
    c.spawn().map(|_| ()).map_err(|e| match e.raw_os_error() {
        Some(740) => format!(
            "{} demande les droits d'administrateur. Décoche « Exécuter en tant qu'administrateur » dans ses propriétés, ou ouvre-le toi-même.",
            exe.file_stem().unwrap_or_default().to_string_lossy()
        ),
        _ => format!("{} : {e}", exe.display()),
    })
}

fn fermer(forcer: bool) -> Result<(), String> {
    if !Programmes::lire().ouvert(GREMLIN) {
        return Ok(());
    }
    let args: &[&str] = if forcer {
        &["/F", "/IM", GREMLIN]
    } else {
        &["/IM", GREMLIN]
    };
    sortie("taskkill", args);
    for _ in 0..12 {
        std::thread::sleep(Duration::from_millis(400));
        if !Programmes::lire().ouvert(GREMLIN) {
            return Ok(());
        }
    }
    Err("Joystick Gremlin ne s'est pas fermé : il demande peut-être d'enregistrer une modification. Réponds dans sa fenêtre, ou ferme-le de force.".into())
}

fn trouver_lanceur(
    regle: Option<&Path>,
    dossier_jeu: Option<&Path>,
    ouvert: Option<PathBuf>,
) -> Option<PathBuf> {
    if let Some(p) = regle.filter(|p| est_exe(p, LANCEUR)) {
        return Some(p.to_path_buf());
    }
    if let Some(p) = ouvert.filter(|p| est_exe(p, LANCEUR)) {
        return Some(p);
    }
    // …\Roberts Space Industries\StarCitizen\LIVE → …\Roberts Space Industries\RSI Launcher,
    // ou le lanceur dans son propre dossier, à côté de « Roberts Space Industries ».
    let a_cote = dossier_jeu
        .into_iter()
        .flat_map(|d| d.ancestors().skip(2).take(2))
        .map(Path::to_path_buf);
    let installe =
        std::env::var_os("ProgramFiles").map(|d| PathBuf::from(d).join("Roberts Space Industries"));
    a_cote
        .chain(installe)
        .map(|d| d.join("RSI Launcher").join(LANCEUR))
        .find(|p| p.is_file())
}

fn etat_jeu(p: &Partage) -> EtatJeu {
    let (regle, dossier) = {
        let c = p.config.lock().unwrap();
        (c.lanceur_rsi.clone(), c.dossier_jeu.clone())
    };
    let programmes = Programmes::lire();
    let numeros = programmes.numeros(LANCEUR);
    let ouvert = numeros.iter().copied().find_map(fichier_du_programme);
    EtatJeu {
        lance: programmes.ouvert(JEU),
        lanceur_ouvert: programmes.ouvert(LANCEUR),
        lanceur_visible: fenetres::trouver(&numeros).is_some(),
        lanceur: trouver_lanceur(regle.as_deref(), dossier.as_deref(), ouvert),
    }
}

/// Copie d'un profil sous un nouveau nom, à côté de l'original. N'écrase jamais.
fn copier_profil(profil: &Path, nom: &str) -> Result<PathBuf, String> {
    let nom = nom.trim();
    if nom.is_empty()
        || nom.len() > 80
        || nom.starts_with('.')
        || nom.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|'])
    {
        return Err("Nom de profil refusé : évite les signes \\ / : * ? \" < > |".into());
    }
    lire_profil(profil).ok_or("Ce fichier n'est pas un profil Joystick Gremlin")?;
    let cible = profil.with_file_name(format!("{nom}.xml"));
    let contenu = std::fs::read(profil).map_err(|e| e.to_string())?;
    let mut f = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&cible)
        .map_err(|e| match e.kind() {
            std::io::ErrorKind::AlreadyExists => format!("« {nom} » existe déjà."),
            _ => format!("{} : {e}", cible.display()),
        })?;
    std::io::Write::write_all(&mut f, &contenu).map_err(|e| e.to_string())?;
    Ok(cible)
}

#[cfg(windows)]
mod winmm {
    use super::Manette;

    #[repr(C)]
    struct Position {
        taille: u32,
        drapeaux: u32,
        axes: [u32; 6],
        boutons: u32,
        numero_bouton: u32,
        chapeau: u32,
        reserve: [u32; 2],
    }
    /// JOYCAPSW : 728 octets, dont seuls les deux premiers champs servent ici.
    #[repr(C, align(4))]
    struct Capacites {
        fabricant: u16,
        produit: u16,
        reste: [u8; 724],
    }
    #[link(name = "winmm")]
    extern "system" {
        fn joyGetNumDevs() -> u32;
        fn joyGetPosEx(id: u32, position: *mut Position) -> u32;
        fn joyGetDevCapsW(id: usize, capacites: *mut Capacites, taille: u32) -> u32;
        fn joyConfigChanged(drapeaux: u32) -> u32;
    }
    const TOUT_LIRE: u32 = 0xFF;

    pub fn lire(relire_la_liste: bool) -> Vec<Manette> {
        // Appels sans pointeur gardé : les structures vivent sur la pile le temps de l'appel.
        unsafe {
            if relire_la_liste {
                joyConfigChanged(0);
            }
            (0..joyGetNumDevs().min(16))
                .filter_map(|index| {
                    let mut p: Position = std::mem::zeroed();
                    p.taille = std::mem::size_of::<Position>() as u32;
                    p.drapeaux = TOUT_LIRE;
                    if joyGetPosEx(index, &mut p) != 0 {
                        return None;
                    }
                    let mut c: Capacites = std::mem::zeroed();
                    let taille = std::mem::size_of::<Capacites>() as u32;
                    if joyGetDevCapsW(index as usize, &mut c, taille) != 0 {
                        return None;
                    }
                    Some(Manette {
                        index,
                        vjoy: (c.fabricant, c.produit) == (0x1234, 0xBEAD),
                        axes: p.axes,
                        boutons: p.boutons,
                        chapeau: p.chapeau,
                    })
                })
                .collect()
        }
    }

    const _: () = assert!(std::mem::size_of::<Position>() == 52);
    const _: () = assert!(std::mem::size_of::<Capacites>() == 728);
}

/// La fenêtre principale d'un programme : la trouver, la remettre devant.
#[cfg(windows)]
mod fenetres {
    use std::ffi::c_void;

    type Fenetre = *mut c_void;
    #[link(name = "user32")]
    extern "system" {
        fn EnumWindows(rappel: extern "system" fn(Fenetre, isize) -> i32, donnees: isize) -> i32;
        fn GetWindowThreadProcessId(f: Fenetre, programme: *mut u32) -> u32;
        fn IsWindowVisible(f: Fenetre) -> i32;
        fn IsIconic(f: Fenetre) -> i32;
        fn GetWindow(f: Fenetre, lien: u32) -> Fenetre;
        fn GetWindowTextLengthW(f: Fenetre) -> i32;
        fn ShowWindow(f: Fenetre, ordre: i32) -> i32;
        fn SetForegroundWindow(f: Fenetre) -> i32;
    }
    const PROPRIETAIRE: u32 = 4;
    const RESTAURER: i32 = 9;

    struct Recherche<'a> {
        programmes: &'a [u32],
        trouvee: Option<isize>,
    }

    extern "system" fn examiner(f: Fenetre, donnees: isize) -> i32 {
        // `donnees` pointe la `Recherche` de `trouver`, vivante pendant tout l'appel d'EnumWindows.
        unsafe {
            let r = &mut *(donnees as *mut Recherche);
            let mut programme = 0;
            GetWindowThreadProcessId(f, &mut programme);
            let principale = r.programmes.contains(&programme)
                && IsWindowVisible(f) != 0
                && GetWindow(f, PROPRIETAIRE).is_null()
                && GetWindowTextLengthW(f) > 0;
            if principale {
                r.trouvee = Some(f as isize);
            }
            i32::from(!principale)
        }
    }

    /// Une fenêtre réduite compte ; une fenêtre cachée (programme près de l'horloge), non.
    pub fn trouver(programmes: &[u32]) -> Option<isize> {
        if programmes.is_empty() {
            return None;
        }
        let mut r = Recherche {
            programmes,
            trouvee: None,
        };
        unsafe { EnumWindows(examiner, &mut r as *mut Recherche as isize) };
        r.trouvee
    }

    pub fn devant(f: isize) {
        let f = f as Fenetre;
        unsafe {
            if IsIconic(f) != 0 {
                ShowWindow(f, RESTAURER);
            }
            SetForegroundWindow(f);
        }
    }
}
#[cfg(not(windows))]
mod fenetres {
    pub fn trouver(_: &[u32]) -> Option<isize> {
        None
    }
    pub fn devant(_: isize) {}
}

async fn a_part<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn lancement_gremlin(p: Etat<'_>) -> Result<EtatGremlin, String> {
    let p = std::sync::Arc::clone(&p);
    a_part(move || Ok(etat_gremlin(&p))).await
}

/// Ouvre Joystick Gremlin avec un profil. `regler` : fenêtre ouverte et profil à l'arrêt, pour le
/// modifier ; sinon profil actif et fenêtre réduite. Un Gremlin déjà ouvert est d'abord fermé.
#[tauri::command]
pub async fn lancement_ouvrir_gremlin(
    p: Etat<'_>,
    profil: Option<PathBuf>,
    regler: bool,
) -> Result<(), String> {
    let p = std::sync::Arc::clone(&p);
    a_part(move || {
        let exe = etat_gremlin(&p).exe.ok_or("Joystick Gremlin introuvable")?;
        if let Some(f) = &profil {
            lire_profil(f).ok_or("Ce fichier n'est pas un profil Joystick Gremlin")?;
        }
        fermer(false)?;
        demarrer(&exe, &options(profil.as_deref(), regler))
    })
    .await
}

#[tauri::command]
pub async fn lancement_fermer_gremlin(forcer: bool) -> Result<(), String> {
    a_part(move || fermer(forcer)).await
}

#[tauri::command]
pub async fn lancement_copier_profil(profil: PathBuf, nom: String) -> Result<PathBuf, String> {
    a_part(move || copier_profil(&profil, &nom)).await
}

#[tauri::command]
pub async fn lancement_hidhide() -> Result<EtatHidHide, String> {
    a_part(|| Ok(hidhide::lire())).await
}

/// Cache ou montre les sticks choisis. Seulement sur demande du joueur (bouton, ou préparation).
#[tauri::command]
pub async fn lancement_masquer(
    p: Etat<'_>,
    masquer: bool,
    cles: Vec<String>,
) -> Result<EtatHidHide, String> {
    let p = std::sync::Arc::clone(&p);
    a_part(move || {
        let exe = if masquer { etat_gremlin(&p).exe } else { None };
        hidhide::regler(masquer, &cles, exe.as_deref())
    })
    .await
}

#[tauri::command]
pub async fn lancement_manettes(relire: bool) -> Result<Vec<Manette>, String> {
    a_part(move || {
        #[cfg(windows)]
        return Ok(winmm::lire(relire));
        #[cfg(not(windows))]
        {
            let _ = relire;
            Ok(Vec::new())
        }
    })
    .await
}

#[tauri::command]
pub async fn lancement_jeu(p: Etat<'_>) -> Result<EtatJeu, String> {
    let p = std::sync::Arc::clone(&p);
    a_part(move || Ok(etat_jeu(&p))).await
}

/// Ouvre le lanceur RSI, ou le remet devant. Le bouton « Launch Game » reste au joueur.
/// Fermer sa fenêtre peut le laisser tourner sans rien montrer : le relancer lui fait rouvrir sa fenêtre,
/// comme un double-clic sur son raccourci.
#[tauri::command]
pub async fn lancement_ouvrir_lanceur(p: Etat<'_>) -> Result<(), String> {
    let p = std::sync::Arc::clone(&p);
    a_part(move || {
        let e = etat_jeu(&p);
        if e.lance {
            return Ok(());
        }
        if let Some(f) = fenetres::trouver(&Programmes::lire().numeros(LANCEUR)) {
            fenetres::devant(f);
            return Ok(());
        }
        demarrer(&e.lanceur.ok_or("Lanceur RSI introuvable")?, &[])
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    const PROFIL: &str = r#"<profile version="14"><inputs><input><device-id>A</device-id><input-type>button</input-type><mode>SCM Mode</mode><input-id>1</input-id><action-configuration/></input><input><device-id>c</device-id><input-type>button</input-type><input-id>1</input-id></input><input><device-id>k</device-id><input-type>key</input-type><action-configuration/></input></inputs><modes><mode>SCM Mode</mode><mode parent="SCM Mode">Modifier</mode></modes><devices><device><device-id>a</device-id><device-name>Sol-R [L] Flightstick</device-name></device><device><device-id>b</device-id><device-name>Ancien stick</device-name></device><device><device-id>c</device-id><device-name>Sans action</device-name></device><device><device-id>k</device-id><device-name>Keyboard</device-name></device></devices></profile>"#;

    fn dossier(nom: &str) -> PathBuf {
        let d =
            std::env::temp_dir().join(format!("copilote-lancement-{nom}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn lit_les_programmes_ouverts() {
        let p = Programmes(lire_programmes(
            "\"System\",\"4\",\"Services\",\"0\",\"8 K\"\r\n\"Joystick_Gremlin.exe\",\"12\",\"Console\",\"1\",\"90 K\"\r\n",
        ));
        assert!(p.ouvert(GREMLIN));
        assert!(!p.ouvert(JEU));
        assert_eq!(p.numeros(GREMLIN), [12]);
    }

    #[test]
    fn retrouve_gremlin_a_cote_du_profil() {
        let d = dossier("exe");
        let profils = d.join("Preset");
        let outil = d.join("Joystick Gremlin");
        std::fs::create_dir_all(&profils).unwrap();
        std::fs::create_dir_all(&outil).unwrap();
        std::fs::write(outil.join(GREMLIN), "").unwrap();
        let mut reste = 100;
        assert_eq!(
            chercher(&d, GREMLIN, 2, &mut reste),
            Some(outil.join(GREMLIN))
        );
        // Un réglage qui vise un autre programme est ignoré.
        std::fs::write(d.join("autre.exe"), "").unwrap();
        assert!(!est_exe(&d.join("autre.exe"), GREMLIN));
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn liste_les_profils_voisins_sans_doublon_ni_autre_xml() {
        let d = dossier("profils");
        std::fs::write(d.join("a.xml"), PROFIL).unwrap();
        std::fs::write(d.join("b.xml"), PROFIL).unwrap();
        std::fs::write(d.join("layout.xml"), "<ActionMaps/>").unwrap();
        let l = lister_profils(&[d.join("a.xml"), d.join("a.xml")]);
        let mut noms: Vec<_> = l.iter().map(|p| p.nom.as_str()).collect();
        noms.sort();
        assert_eq!(noms, ["a", "b"]);
        assert_eq!(l[0].sticks, ["Sol-R [L] Flightstick"]);
        assert_eq!(l[0].modes, ["SCM Mode", "Modifier"]);
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn copie_un_profil_sans_rien_ecraser() {
        let d = dossier("copie");
        let a = d.join("a.xml");
        std::fs::write(&a, PROFIL).unwrap();
        let b = copier_profil(&a, "Minage ROC").unwrap();
        assert_eq!(std::fs::read_to_string(&b).unwrap(), PROFIL);
        assert!(copier_profil(&a, "Minage ROC").is_err());
        assert!(copier_profil(&a, "..\\ailleurs").is_err());
        assert!(copier_profil(&a, "../ailleurs").is_err());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn options_de_demarrage_de_gremlin() {
        let p = Path::new("p.xml");
        assert_eq!(
            options(Some(p), false),
            ["--profile", "p.xml", "--enable", "--start-minimized"]
        );
        assert_eq!(options(Some(p), true), ["--profile", "p.xml"]);
    }

    #[test]
    fn meme_profil_malgre_les_barres_et_la_casse() {
        assert!(meme_chemin(
            Path::new("D:/Jeux/Joystick/A.xml"),
            Path::new("d:\\jeux\\joystick\\a.xml")
        ));
    }

    #[test]
    fn trouve_le_lanceur_a_cote_du_jeu() {
        let d = dossier("lanceur");
        let jeu = d.join("StarCitizen").join("LIVE");
        std::fs::create_dir_all(&jeu).unwrap();
        std::fs::create_dir_all(d.join("RSI Launcher")).unwrap();
        let exe = d.join("RSI Launcher").join(LANCEUR);
        std::fs::write(&exe, "").unwrap();
        assert_eq!(trouver_lanceur(None, Some(&jeu), None), Some(exe));
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn trouve_le_lanceur_hors_du_dossier_de_rsi() {
        let d = dossier("lanceur-a-part");
        let jeu = d
            .join("Roberts Space Industries")
            .join("StarCitizen")
            .join("LIVE");
        std::fs::create_dir_all(&jeu).unwrap();
        std::fs::create_dir_all(d.join("RSI Launcher")).unwrap();
        let exe = d.join("RSI Launcher").join(LANCEUR);
        std::fs::write(&exe, "").unwrap();
        assert_eq!(trouver_lanceur(None, Some(&jeu), None), Some(exe));
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn le_gremlin_ouvert_passe_devant_le_reglage() {
        let d = dossier("nouveau");
        let [ancien, nouveau] = ["R15", "R16"].map(|v| {
            let v = d.join(v);
            std::fs::create_dir_all(&v).unwrap();
            std::fs::write(v.join(GREMLIN), "").unwrap();
            v.join(GREMLIN)
        });
        assert_eq!(
            trouver_exe(Some(&ancien), None, Some(nouveau.clone())),
            Some(nouveau)
        );
        assert_eq!(trouver_exe(Some(&ancien), None, None), Some(ancien.clone()));
        // Un autre programme du même nom de processus, ou un chemin illisible, ne compte pas.
        let autre = Some(d.join("autre.exe"));
        assert_eq!(trouver_exe(Some(&ancien), None, autre), Some(ancien));
        std::fs::remove_dir_all(&d).unwrap();
    }
}
