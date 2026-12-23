use std::fs;
use std::path::PathBuf;

use traduction::{catalogue, verifier, Erreur, Gestionnaire};

const DATE: &str = "2026-12-21T22:00:00+01:00";

struct Banc {
    _tmp: tempfile::TempDir,
    jeu: PathBuf,
    donnees: PathBuf,
}

impl Banc {
    fn new() -> Self {
        let tmp = tempfile::tempdir().unwrap();
        let jeu = tmp.path().join("LIVE");
        fs::create_dir_all(jeu.join("Bin64")).unwrap();
        let donnees = tmp.path().join("app");
        Self {
            _tmp: tmp,
            jeu,
            donnees,
        }
    }
    fn g(&self) -> Gestionnaire {
        Gestionnaire::new(&self.jeu, &self.donnees).unwrap()
    }
    fn ini(&self) -> PathBuf {
        self.jeu
            .join("data/Localization/french_(france)/global.ini")
    }
    fn cfg(&self) -> Option<String> {
        fs::read_to_string(self.jeu.join("user.cfg")).ok()
    }
}

fn fichier(nom: &str) -> Vec<u8> {
    let mut t = format!("\u{feff}Frontend_PU_Version,P={nom}\r\n");
    for i in 0..60_000 {
        t.push_str(&format!("cle_{i}=Texte {i}\r\n"));
    }
    t.into_bytes()
}

#[test]
fn installe_puis_desinstalle_sans_laisser_de_trace() {
    let b = Banc::new();
    let e = b
        .g()
        .installer("scefra", &fichier("5.0"), Some("5.0.0"), DATE)
        .unwrap();
    assert!(e.active && !e.fichier_change && !e.jeu_mis_a_jour);
    assert_eq!(e.installee.unwrap().version.as_deref(), Some("5.0"));
    assert_eq!(fs::read(b.ini()).unwrap(), fichier("5.0"));
    assert_eq!(
        b.cfg().unwrap(),
        "g_language = french_(france)\r\ng_languageAudio = english\r\n"
    );
    assert!(b.g().etat(Some("5.0.1")).unwrap().jeu_mis_a_jour);

    b.g().desinstaller(DATE).unwrap();
    assert!(!b.jeu.join("data").exists());
    assert_eq!(b.cfg(), None);
    assert!(b.g().etat(None).unwrap().installee.is_none());
}

#[test]
fn garde_les_autres_reglages_de_user_cfg() {
    let b = Banc::new();
    let avant = "server.game.telemetry.enabled = 1\r\ng_language = english\r\n";
    fs::write(b.jeu.join("user.cfg"), avant).unwrap();
    b.g()
        .installer("scefra", &fichier("5.0"), None, DATE)
        .unwrap();
    // Réglage ajouté par le joueur après l'installation : il doit survivre.
    let t = b.cfg().unwrap() + "r_displayinfo = 1\r\n";
    fs::write(b.jeu.join("user.cfg"), t).unwrap();
    b.g().desinstaller(DATE).unwrap();
    assert_eq!(b.cfg().unwrap(), format!("{avant}r_displayinfo = 1\r\n"));
}

#[test]
fn remet_le_fichier_d_un_autre_outil_meme_apres_un_changement() {
    let b = Banc::new();
    fs::create_dir_all(b.ini().parent().unwrap()).unwrap();
    fs::write(b.ini(), "posé=par Stelliverse").unwrap();
    let cfg = "g_language = french_(france)\r\n";
    fs::write(b.jeu.join("user.cfg"), cfg).unwrap();

    b.g()
        .installer("scefra", &fichier("A"), None, DATE)
        .unwrap();
    let e = b
        .g()
        .installer("404trad", &fichier("B"), None, DATE)
        .unwrap();
    assert_eq!(e.installee.unwrap().id, "404trad");
    assert_eq!(fs::read(b.ini()).unwrap(), fichier("B"));

    b.g().activer(false).unwrap();
    assert!(!b.g().etat(None).unwrap().active);
    assert_eq!(b.cfg().unwrap(), "");

    b.g().desinstaller(DATE).unwrap();
    assert_eq!(fs::read_to_string(b.ini()).unwrap(), "posé=par Stelliverse");
    assert_eq!(b.cfg().unwrap(), cfg);
}

#[test]
fn coupe_et_rallume_sans_toucher_au_fichier() {
    let b = Banc::new();
    b.g()
        .installer("scefra", &fichier("A"), None, DATE)
        .unwrap();
    b.g().activer(false).unwrap();
    assert!(!b.g().etat(None).unwrap().active);
    assert!(b.ini().exists());
    b.g().activer(true).unwrap();
    assert!(b.g().etat(None).unwrap().active);
}

#[test]
fn garde_une_copie_si_un_autre_outil_a_remplace_le_fichier() {
    let b = Banc::new();
    b.g()
        .installer("scefra", &fichier("A"), None, DATE)
        .unwrap();
    fs::write(b.ini(), "autre=outil").unwrap();
    assert!(b.g().etat(None).unwrap().fichier_change);
    b.g().desinstaller(DATE).unwrap();
    assert!(!b.ini().exists());
    let suivi = fs::read_dir(b.donnees.join("traductions"))
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    assert!(fs::read_dir(suivi).unwrap().flatten().any(|e| {
        e.file_name().to_string_lossy().starts_with("modifie-")
            && fs::read_to_string(e.path()).unwrap() == "autre=outil"
    }));
}

#[test]
fn un_mauvais_fichier_ne_touche_a_rien() {
    let b = Banc::new();
    b.g()
        .installer("scefra", &fichier("A"), None, DATE)
        .unwrap();
    let cfg = b.cfg();
    for mauvais in [&b"<!DOCTYPE html><a href=\"x\">"[..], b"a=b\n", &[0xff; 9]] {
        assert!(matches!(
            b.g().installer("404trad", mauvais, None, DATE),
            Err(Erreur::FichierRefuse(_))
        ));
    }
    assert_eq!(fs::read(b.ini()).unwrap(), fichier("A"));
    assert_eq!(b.cfg(), cfg);
}

#[test]
fn refuse_un_dossier_qui_n_est_pas_le_jeu() {
    let d = tempfile::tempdir().unwrap();
    assert!(matches!(
        Gestionnaire::new(d.path(), d.path()),
        Err(Erreur::DossierInvalide)
    ));
}

#[test]
fn catalogue_coherent() {
    let c = catalogue();
    assert_eq!(c.iter().filter(|t| t.recommandee).count(), 1);
    for t in c {
        assert!(t.telechargement.starts_with("https://"), "{}", t.id);
        assert!(!t.langue.contains(['/', '\\', '.']), "{}", t.id);
    }
}

/// Télécharge vraiment chaque traduction : `cargo test -p traduction -- --ignored`, à chaque patch.
#[test]
#[ignore = "réseau"]
fn chaque_traduction_du_catalogue_se_telecharge() {
    for t in catalogue() {
        let f = verifier(&traduction::telecharger(t).unwrap()).unwrap();
        println!("{} : {:?}, {} textes", t.id, f.version, f.cles);
    }
}
