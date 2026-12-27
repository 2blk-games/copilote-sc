//! Contrôle après une mise à jour du jeu (ADR 0025) : ce que l'app sait de la version installée et
//! ce qui a déjà répondu dans cette version. Ici on relève des faits ; `app/src/lib/controle.ts` conclut.
//!
//! La version comparée est le numéro complet (`5.0.205.51942`), pas le patch (`5.0.0`) : un correctif
//! garde le même patch et peut casser autant de choses.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use journal::Journal;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use telemetrie::Apercu;

use crate::hologrammes::Outils;
use crate::moteur::Partage;

/// Le lanceur RSI écrit `Data.p4k` sur place pendant toute l'installation, bien après le manifeste
/// (vu le 24 décembre 2026). Sans écriture depuis ce délai, on la tient pour finie.
const CALME_P4K: Duration = Duration::from_secs(180);
/// Assez pour retrouver la version d'avant, même après des dizaines de lancements.
const LANCEMENTS_RELUS: usize = 500;

/// La version posée sur le disque, d'après `build_manifest.id`.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Build {
    /// Même numéro que `FileVersion` dans le Game.log.
    pub version: String,
    pub patch: Option<String>,
    /// Date de construction, telle que le jeu l'écrit (`Tue Dec 22 2026`).
    pub construit: Option<String>,
}

fn lire_manifeste(json: &str) -> Option<Build> {
    let v: serde_json::Value = serde_json::from_str(json).ok()?;
    let texte = |cle: &str| {
        v["Data"][cle]
            .as_str()
            .map(|t| t.trim().to_owned())
            .filter(|t| !t.is_empty())
    };
    Some(Build {
        version: texte("Version")?,
        patch: texte("Branch")
            .and_then(|b| b.rsplit('-').next().map(str::to_owned))
            .filter(|p| p.starts_with(|c: char| c.is_ascii_digit())),
        construit: texte("BuildDateStamp"),
    })
}

fn installation_en_cours(dossier: &Path) -> bool {
    std::fs::metadata(dossier.join("Data.p4k"))
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.elapsed().ok())
        .is_some_and(|age| age < CALME_P4K)
}

/// Ce que la télémétrie a déjà donné dans une version du jeu. Rien ne repasse à faux : c'est une
/// preuve que la chose a marché au moins une fois. Aucune valeur de jeu n'est gardée.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Preuves {
    pub connectee: bool,
    /// Première trame « en jeu » (ms depuis l'époque Unix).
    pub en_jeu_le: Option<i64>,
    pub solde: bool,
    pub lieu: bool,
    pub vaisseau: bool,
    pub vol: bool,
    pub pied: bool,
    /// Les actions que le jeu accepte ; `None` tant qu'il n'en a pas donné la liste.
    pub actions: Option<Vec<String>>,
}

impl Preuves {
    pub fn noter(&mut self, a: &Apercu, ts_ms: i64) {
        if !a.en_jeu {
            return;
        }
        self.en_jeu_le.get_or_insert(ts_ms);
        self.solde |= a.solde.is_some();
        self.lieu |= a.lieu.as_ref().is_some_and(|l| !l.chemin.is_empty());
        self.vaisseau |= a.vaisseau.is_some();
        self.vol |= a.vol.is_some();
        self.pied |= a.pied.is_some();
    }
}

fn cle(version: &str) -> String {
    format!("controle:{version}")
}

pub fn lire_preuves(j: &Journal, version: &str) -> Preuves {
    j.meta(&cle(version))
        .ok()
        .flatten()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

pub fn garder_preuves(j: &Journal, version: &str, p: &Preuves) {
    let json = serde_json::to_string(p).expect("preuves sérialisables");
    if let Err(e) = j.ecrire_meta(&cle(version), &json) {
        crate::signaler!("contrôle après patch : {e}");
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Faits {
    /// `None` : pas de dossier du jeu, ou manifeste illisible.
    pub installe: Option<Build>,
    pub installation_en_cours: bool,
    /// La dernière version jouée autre que celle installée ; `None` sans partie connue avant.
    pub precedente: Option<String>,
    /// Premier lancement du jeu dans la version installée.
    pub joue_le: Option<i64>,
    pub preuves: Preuves,
    /// Événements du journal depuis ce premier lancement, par genre.
    pub vus: Vec<(String, i64)>,
    /// Les genres rencontrés avant, pour dire lesquels manquent encore.
    pub avant: Vec<String>,
    /// Les fichiers du jeu dont viennent les fiches de l'app ; `None` tant qu'ils n'ont pas été comparés.
    pub fiches: Option<Comparaison>,
    /// StarBreaker est là : la comparaison peut se faire sur ce PC.
    pub comparable: bool,
}

fn relever(j: &Journal, installe: Build, en_cours: bool) -> Result<Faits, journal::Erreur> {
    let version = |e: &journal::Evenement| e.donnees["version"].as_str().map(str::to_owned);
    // Du plus récent au plus ancien.
    let lancements = j.derniers(LANCEMENTS_RELUS, Some("version_jeu"))?;
    let de_celle_ci = |e: &&journal::Evenement| version(e).as_deref() == Some(&installe.version);
    let joue_le = lancements.iter().filter(de_celle_ci).map(|e| e.ts_ms).min();
    let precedente = lancements
        .iter()
        .filter(|e| !de_celle_ci(e))
        .find_map(version);
    let (vus, avant) = match joue_le {
        Some(t) => (j.compter_entre(t, i64::MAX)?, j.compter_entre(i64::MIN, t)?),
        None => (Vec::new(), j.compter_entre(i64::MIN, i64::MAX)?),
    };
    Ok(Faits {
        preuves: lire_preuves(j, &installe.version),
        fiches: lire_comparaison(j, &installe.version),
        comparable: false,
        // Le jeu a démarré dans cette version : elle est installée, quoi que dise la date du fichier.
        installation_en_cours: en_cours && joue_le.is_none(),
        installe: Some(installe),
        precedente,
        joue_le,
        vus,
        avant: avant.into_iter().map(|(genre, _)| genre).collect(),
    })
}

/// La version du jeu posée dans ce dossier.
pub fn version_installee(dossier: &Path) -> Option<String> {
    let json = std::fs::read_to_string(dossier.join("build_manifest.id")).ok()?;
    lire_manifeste(&json).map(|b| b.version)
}

fn lire(p: &Partage) -> Result<Faits, String> {
    let dossier: Option<PathBuf> = p.config.lock().unwrap().dossier_jeu.clone();
    let Some((dossier, build)) = dossier.and_then(|d| {
        let json = std::fs::read_to_string(d.join("build_manifest.id")).ok()?;
        Some((d, lire_manifeste(&json)?))
    }) else {
        return Ok(Faits::default());
    };
    let en_cours = installation_en_cours(&dossier);
    let config = p.config.lock().unwrap().clone();
    let comparable =
        Outils::depuis(&config, &p.dossier_donnees()).is_some_and(|o| o.manque().is_none());
    let j = p.journal.lock().unwrap();
    let j = j.as_ref().ok_or("journal indisponible")?;
    let faits = relever(j, build, en_cours).map_err(|e| e.to_string())?;
    Ok(Faits {
        comparable,
        ..faits
    })
}

/// Les fichiers du jeu qui diffèrent de ceux dont l'app tire ses fiches. Vide : tout est identique.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Comparaison {
    pub differents: Vec<String>,
}

#[derive(Deserialize)]
struct Constructions {
    empreintes: BTreeMap<String, String>,
}

fn empreintes_connues() -> BTreeMap<String, String> {
    let json = include_str!("../../../donnees/patchs/5.0.0/constructions.json");
    serde_json::from_str::<Constructions>(json)
        .expect("constructions.json valide")
        .empreintes
}

/// La clé porte aussi les empreintes de référence : avec des fiches neuves, l'app compare de nouveau.
fn cle_fiches(version: &str) -> String {
    let tout: String = empreintes_connues().into_values().collect();
    let h = hexa(&Sha256::digest(tout.as_bytes()));
    format!("fiches:{version}:{}", &h[..12])
}

fn hexa(octets: &[u8]) -> String {
    octets.iter().map(|o| format!("{o:02x}")).collect()
}

fn lire_comparaison(j: &Journal, version: &str) -> Option<Comparaison> {
    serde_json::from_str(&j.meta(&cle_fiches(version)).ok()??).ok()
}

/// SHA-256 par morceaux : `Game2.dcb` pèse 340 Mo.
fn empreinte_fichier(f: &Path) -> std::io::Result<String> {
    use std::io::Read;
    let mut fichier = std::fs::File::open(f)?;
    let (mut h, mut tampon) = (Sha256::new(), vec![0; 1 << 20]);
    loop {
        match fichier.read(&mut tampon)? {
            0 => return Ok(hexa(&h.finalize())),
            n => h.update(&tampon[..n]),
        }
    }
}

fn differents(
    connues: &BTreeMap<String, String>,
    dossier: &Path,
) -> Result<Comparaison, std::io::Error> {
    let mut differents = Vec::new();
    for (nom, attendue) in connues {
        if empreinte_fichier(&dossier.join(nom))? != *attendue {
            differents.push(nom.clone());
        }
    }
    Ok(Comparaison { differents })
}

/// Sort du `Data.p4k` les fichiers dont viennent les fiches (lecture seule, comme l'ADR 0009), les
/// compare, puis les efface. Environ deux secondes et 370 Mo de place, le temps du calcul.
fn comparer(p: &Partage) -> Result<Comparaison, String> {
    /// Deux comparaisons ensemble se partageraient le même dossier.
    static UNE_SEULE: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _une = UNE_SEULE.lock().unwrap();
    let config = p.config.lock().unwrap().clone();
    let donnees = p.dossier_donnees();
    let outils = Outils::depuis(&config, &donnees).ok_or("dossier du jeu non réglé")?;
    if let Some(manque) = outils.manque() {
        return Err(manque.into());
    }
    let jeu = config.dossier_jeu.ok_or("dossier du jeu non réglé")?;
    if installation_en_cours(&jeu) {
        return Err("le jeu est en cours d'installation".into());
    }
    let build = || {
        std::fs::read_to_string(jeu.join("build_manifest.id"))
            .ok()
            .and_then(|t| lire_manifeste(&t))
            .ok_or("version du jeu introuvable")
    };
    let version = build()?.version;
    let dossier = donnees.join("controle-tmp");
    let connues = empreintes_connues();
    let resultat = connues
        .keys()
        .try_for_each(|nom| extraire(&outils, nom, &dossier))
        .and_then(|()| differents(&connues, &dossier).map_err(|e| e.to_string()));
    let _ = std::fs::remove_dir_all(&dossier);
    let comparaison = resultat?;
    // Une mise à jour a pu commencer pendant l'extraction : ce résultat ne vaudrait pour aucune version.
    if installation_en_cours(&jeu) || build()?.version != version {
        return Err("le jeu a changé pendant la comparaison".into());
    }
    if let Some(j) = p.journal.lock().unwrap().as_ref() {
        let json = serde_json::to_string(&comparaison).map_err(|e| e.to_string())?;
        j.ecrire_meta(&cle_fiches(&version), &json)
            .map_err(|e| e.to_string())?;
    }
    Ok(comparaison)
}

fn extraire(o: &Outils, nom: &str, dossier: &Path) -> Result<(), String> {
    let mut c = std::process::Command::new(&o.starbreaker);
    c.args(["p4k", "extract", "--p4k"])
        .arg(&o.p4k)
        .arg("-o")
        .arg(dossier)
        .args(["--filter", nom]);
    crate::lancement::sans_fenetre(&mut c);
    let s = c.output().map_err(|e| e.to_string())?;
    if s.status.success() && dossier.join(nom).is_file() {
        return Ok(());
    }
    Err(format!("StarBreaker n'a pas pu lire {nom}"))
}

#[tauri::command]
pub async fn comparer_fiches(p: tauri::State<'_, Arc<Partage>>) -> Result<Comparaison, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || comparer(&p))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn lire_controle(p: tauri::State<'_, Arc<Partage>>) -> Result<Faits, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || lire(&p))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use journal::NouvelEvenement;
    use serde_json::json;

    /// Le vrai manifeste du correctif du 24 décembre 2026 (identifiant de construction retiré).
    const MANIFESTE: &str = r#"{ "Data": { "Branch": "sc-alpha-5.0.0", "BuildDateStamp": "Tue Dec 22 2026",
        "BuildTimeStamp": "05:59:31 PM CST", "Config": "shipping", "Platform": "pc",
        "RequestedP4ChangeNum": "13486822", "Tag": "public", "Version": "5.0.205.51942" } }"#;

    fn ev(ts_ms: i64, genre: &str, donnees: serde_json::Value) -> NouvelEvenement {
        NouvelEvenement {
            ts_ms,
            source: "gamelog".into(),
            genre: genre.into(),
            version_jeu: None,
            donnees,
        }
    }

    #[test]
    fn lit_le_manifeste_du_jeu() {
        let b = lire_manifeste(MANIFESTE).unwrap();
        assert_eq!(b.version, "5.0.205.51942");
        assert_eq!(b.patch.as_deref(), Some("5.0.0"));
        assert_eq!(b.construit.as_deref(), Some("Tue Dec 22 2026"));
        assert!(lire_manifeste("{}").is_none());
        assert!(lire_manifeste("pas du json").is_none());
    }

    #[test]
    fn un_correctif_du_meme_patch_est_une_nouvelle_version() {
        let mut j = Journal::en_memoire().unwrap();
        j.ajouter(&[
            ev(1, "version_jeu", json!({ "version": "5.0.205.33738" })),
            ev(2, "quantum_route", json!({})),
        ])
        .unwrap();
        let build = || lire_manifeste(MANIFESTE).unwrap();

        // Installé, pas encore joué.
        let f = relever(&j, build(), true).unwrap();
        assert_eq!(f.precedente.as_deref(), Some("5.0.205.33738"));
        assert_eq!(f.joue_le, None);
        assert!(f.installation_en_cours && f.vus.is_empty());
        assert!(f.avant.contains(&"quantum_route".to_owned()));

        // Première partie : on ne compte que ce qui date d'elle.
        j.ajouter(&[
            ev(10, "version_jeu", json!({ "version": "5.0.205.51942" })),
            ev(11, "entree_univers", json!({})),
        ])
        .unwrap();
        let f = relever(&j, build(), true).unwrap();
        assert_eq!(f.joue_le, Some(10));
        assert!(!f.installation_en_cours);
        assert!(f.vus.contains(&("entree_univers".to_owned(), 1)));
        assert!(!f.vus.iter().any(|(g, _)| g == "quantum_route"));
        assert!(!f.avant.contains(&"entree_univers".to_owned()));
    }

    #[test]
    fn les_preuves_restent_et_se_relisent() {
        let j = Journal::en_memoire().unwrap();
        let mut p = Preuves::default();
        p.noter(&Apercu::default(), 5);
        assert_eq!(p, Preuves::default(), "au menu, rien n'est prouvé");
        let jeu = Apercu {
            en_jeu: true,
            solde: Some(1),
            ..Default::default()
        };
        p.noter(&jeu, 6);
        p.noter(&Apercu { solde: None, ..jeu }, 7);
        assert!(p.solde && !p.lieu);
        assert_eq!(p.en_jeu_le, Some(6));
        garder_preuves(&j, "a", &p);
        assert_eq!(lire_preuves(&j, "a"), p);
        assert_eq!(lire_preuves(&j, "b"), Preuves::default());
    }

    #[test]
    fn compare_les_fichiers_du_jeu_aux_empreintes() {
        assert!(empreintes_connues().contains_key("Data/Game2.dcb"));
        let d = std::env::temp_dir().join(format!("copilote-fiches-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("a"), "abc").unwrap();
        std::fs::write(d.join("b"), "autre").unwrap();
        // SHA-256 de « abc », valeur publiée par le NIST.
        let abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        let connues = |noms: &[&str]| {
            noms.iter()
                .map(|n| (n.to_string(), abc.to_owned()))
                .collect::<BTreeMap<_, _>>()
        };
        assert_eq!(
            differents(&connues(&["a", "b"]), &d).unwrap().differents,
            ["b"]
        );
        assert!(differents(&connues(&["absent"]), &d).is_err());
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn installation_finie_quand_le_p4k_ne_bouge_plus() {
        let d = std::env::temp_dir().join(format!("copilote-p4k-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        assert!(!installation_en_cours(&d));
        let f = std::fs::File::create(d.join("Data.p4k")).unwrap();
        assert!(installation_en_cours(&d));
        f.set_modified(std::time::SystemTime::now() - CALME_P4K * 2)
            .unwrap();
        assert!(!installation_en_cours(&d));
        std::fs::remove_dir_all(&d).ok();
    }
}
