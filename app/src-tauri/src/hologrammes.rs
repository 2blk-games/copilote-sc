//! Génère l'hologramme d'un vaisseau inconnu quand le joueur y monte (choix de Nate du 22/12/2026,
//! ADR 0009) : StarBreaker exporte le modèle depuis le Data.p4k du joueur, sur son PC, dans
//! `<données>/hologrammes/<classe>.glb`, et l'index est mis à jour. Rien ne sort du PC, aucun
//! fichier du jeu n'est modifié. Une génération à la fois, en fond.
//!
//! Le modèle est exporté avec ses vraies couleurs, puis allégé une fois pour toutes (crate `modele3d`, ADR 0029) :
//! l'interface l'ouvre sans se figer. Un modèle d'avant ce rendu est refait à la prochaine montée à bord ;
//! l'ancien reste affiché en attendant.
//!
//! La tenue portée suit le même chemin (ADR 0024) : `armour export` habille le personnage avec les
//! classes lues dans le Game.log, une fois pour sa forme et sa pose, une fois pour ses textures, que
//! `modele3d` réunit. Un modèle pèse environ 70 Mo : on garde les dernières tenues seulement.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use serde_json::{json, Value};

/// Classes déjà tentées pendant cette session (succès ou échec) : pas de nouvel essai en boucle.
fn tentees() -> &'static Mutex<HashSet<String>> {
    static T: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    T.get_or_init(Default::default)
}

/// Nom de classe sûr pour une ligne de commande et un nom de fichier.
pub fn classe_valide(c: &str) -> bool {
    c.len() < 100
        && c.starts_with(|x: char| x.is_ascii_alphanumeric())
        && c.chars()
            .all(|x| x.is_ascii_alphanumeric() || x == '_' || x == '-')
}

fn lire_index(f: &Path) -> Value {
    std::fs::read_to_string(f)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .filter(|v: &Value| v.get("vaisseaux").is_some_and(Value::is_object))
        .unwrap_or_else(|| json!({ "source": "datacore-local", "vaisseaux": {} }))
}

/// Une seule lecture-écriture de l'index à la fois : un vaisseau et une tenue peuvent se générer ensemble.
static VERROU_INDEX: Mutex<()> = Mutex::new(());

fn modifier_index(f: &Path, modifier: impl FnOnce(&mut Value)) {
    let _verrou = VERROU_INDEX.lock().unwrap();
    let mut index = lire_index(f);
    modifier(&mut index);
    ecrire_index(f, &index);
}

fn ecrire_index(f: &Path, v: &Value) {
    let tmp = f.with_extension("json.tmp");
    if std::fs::write(&tmp, serde_json::to_vec_pretty(v).unwrap_or_default()).is_ok() {
        let _ = std::fs::rename(tmp, f);
    }
}

/// Version du rendu notée dans l'index : 2 = vraies couleurs et pièces réunies, 3 = systèmes repérés. À augmenter quand la
/// préparation change, pour que les modèles soient refaits. L'interface la connaît aussi (`RENDU`).
const RENDU: u64 = 3;

fn a_jour(entree: &Value) -> bool {
    entree["rendu"].as_u64() >= Some(RENDU)
}

/// L'index a-t-il déjà un modèle à jour, présent sur le disque, pour cette classe ?
pub fn modele_present(dossier: &Path, classe: &str) -> bool {
    let index = lire_index(&dossier.join("index.json"));
    let entree = &index["vaisseaux"][classe.to_lowercase()];
    a_jour(entree)
        && entree["fichier"]
            .as_str()
            .is_some_and(|f| dossier.join(f).exists())
}

pub struct Outils {
    pub starbreaker: PathBuf,
    pub p4k: PathBuf,
    pub dossier: PathBuf,
}

impl Outils {
    /// Les outils d'après les réglages : StarBreaker (réglé, ou rangé dans le dossier des données)
    /// et le Data.p4k du jeu. None tant que le dossier du jeu n'est pas réglé.
    pub fn depuis(config: &crate::config::Config, donnees: &Path) -> Option<Self> {
        let jeu = config.dossier_jeu.as_ref()?;
        Some(Self {
            starbreaker: config.starbreaker.clone().unwrap_or_else(|| {
                donnees
                    .join("outils")
                    .join("starbreaker")
                    .join("starbreaker.exe")
            }),
            p4k: jeu.join("Data.p4k"),
            dossier: donnees.join("hologrammes"),
        })
    }

    /// Ce qui manque pour générer un modèle, dit au joueur ; None si tout est là.
    pub fn manque(&self) -> Option<&'static str> {
        if !self.starbreaker.exists() {
            Some(
                "StarBreaker n'est pas installé dans le dossier des données (outils\\starbreaker).",
            )
        } else if !self.p4k.exists() {
            Some("Data.p4k introuvable dans le dossier du jeu réglé dans Paramètres.")
        } else {
            None
        }
    }
}

/// Lance la génération en fond si le modèle manque et que les outils sont là.
pub fn assurer(outils: Outils, classe: String, nom: String) {
    if !classe_valide(&classe) || !outils.starbreaker.exists() || !outils.p4k.exists() {
        return;
    }
    let cle = classe.to_lowercase();
    if modele_present(&outils.dossier, &cle) || !tentees().lock().unwrap().insert(cle.clone()) {
        return;
    }
    std::thread::spawn(move || generer(&outils, &classe, &cle, &nom));
}

fn generer(o: &Outils, classe: &str, cle: &str, nom: &str) {
    let _ = std::fs::create_dir_all(&o.dossier);
    let f_index = o.dossier.join("index.json");
    let maj = |f: &dyn Fn(&mut serde_json::Map<String, Value>)| {
        modifier_index(&f_index, |index| {
            let entree = index["vaisseaux"]
                .as_object_mut()
                .unwrap()
                .entry(cle.to_string())
                .or_insert_with(|| json!({ "nom": nom }));
            if let Some(m) = entree.as_object_mut() {
                f(m);
            }
        });
    };
    maj(&|m| {
        m.insert("en_cours".into(), json!(true));
        m.remove("echec");
    });

    let fichier = format!("{cle}.glb");
    let brut = o.dossier.join(format!("{cle}.brut.glb"));
    let mut cmd = std::process::Command::new(&o.starbreaker);
    cmd.args(["entity", "export", classe])
        .arg(&brut)
        .arg("--p4k")
        .arg(&o.p4k)
        .args([
            "--materials",
            "textures",
            "--mip",
            "3",
            "--lod",
            "1",
            "--no-interior",
            "--no-lights",
            // Le jeu tourne souvent en même temps : on lui laisse le processeur.
            "--threads",
            "4",
        ]);
    let cible = o.dossier.join(&fichier);
    let resultat = exporter(cmd, &brut).and_then(|()| {
        let octets = std::fs::read(&brut).map_err(|e| e.to_string())?;
        if en_caisse(&octets) {
            // Un plastron ne se porte pas sans rien dessous : on ajoute une combinaison au besoin.
            let seule = [classe.to_owned()];
            let dessous = [classe.to_owned(), COMBINAISON.to_owned()];
            return habiller_personnage(o, &seule, &cible)
                .or_else(|_| habiller_personnage(o, &dessous, &cible));
        }
        poser(&modele3d::alleger(&octets)?.0, &cible)
    });
    let _ = std::fs::remove_file(&brut);
    let aujourdhui = chrono::Local::now().format("%Y-%m-%d").to_string();
    maj(&|m| {
        m.remove("en_cours");
        match &resultat {
            Ok(()) => {
                m.insert("fichier".into(), json!(fichier));
                m.insert("genere_le".into(), json!(aujourdhui));
                m.insert("rendu".into(), json!(RENDU));
            }
            Err(erreur) => {
                m.insert("echec".into(), json!(erreur));
            }
        }
    });
}

/// Met un modèle en place d'un coup : l'interface ne lit jamais un fichier à moitié écrit.
fn poser(octets: &[u8], cible: &Path) -> Result<(), String> {
    let tmp = cible.with_extension("glb.tmp");
    std::fs::write(&tmp, octets).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, cible).map_err(|e| e.to_string())
}

/// Lance StarBreaker et attend le modèle ; en cas d'échec, la fin de son message d'erreur.
fn exporter(mut cmd: std::process::Command, cible: &Path) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // Sans fenêtre, et en priorité basse : le jeu passe d'abord.
        cmd.creation_flags(0x0800_0000 | 0x0000_4000);
    }
    let s = cmd.output().map_err(|e| e.to_string())?;
    if s.status.success() && cible.exists() {
        return Ok(());
    }
    let erreur = String::from_utf8_lossy(&s.stderr);
    let debut = erreur.chars().count().saturating_sub(300);
    Err(erreur.chars().skip(debut).collect())
}

/// La combinaison mise sous une pièce d'armure montrée seule.
const COMBINAISON: &str = "rsi_odyssey_undersuit_01_01_01";

/// Posée par terre, une pièce d'armure est une caisse : c'est elle que le jeu donne pour l'objet. On montre alors
/// la pièce portée.
fn en_caisse(octets: &[u8]) -> bool {
    const CAISSE: &[u8] = b"crate_armor_";
    // Les noms des pièces sont dans l'en-tête du fichier.
    let entete = &octets[..octets.len().min(4_000_000)];
    entete.windows(CAISSE.len()).any(|m| m == CAISSE)
}

/// Le dernier personnage que le joueur a enregistré dans l'éditeur du jeu, pour montrer son visage.
fn personnage(p4k: &Path) -> Option<PathBuf> {
    let dossier = p4k
        .parent()?
        .join("user")
        .join("client")
        .join("0")
        .join("customcharacters");
    std::fs::read_dir(dossier)
        .ok()?
        .flatten()
        .filter(|f| {
            f.path()
                .extension()
                .is_some_and(|e| e.eq_ignore_ascii_case("chf"))
        })
        .max_by_key(|f| f.metadata().and_then(|m| m.modified()).ok())
        .map(|f| f.path())
}

/// Habille le personnage de ces pièces et lui donne ses vraies textures (ADR 0029).
fn habiller_personnage(o: &Outils, classes: &[String], cible: &Path) -> Result<(), String> {
    let brut = cible.with_extension("brut.glb");
    let paquet = cible.with_extension("paquet");
    let lancer = |sortie: &Path, chf: Option<&Path>, options: &[&str]| {
        let mut cmd = std::process::Command::new(&o.starbreaker);
        cmd.args(["armour", "export"])
            .arg(sortie)
            .arg("--p4k")
            .arg(&o.p4k);
        for c in classes {
            cmd.args(["--wear", c]);
        }
        if let Some(chf) = chf {
            cmd.arg("--chf").arg(chf);
        }
        cmd.args(options);
        exporter(cmd, sortie)
    };
    // La pose de l'écran de création du personnage ; sans elle, les bras en croix.
    let pose = [
        "--body-anim",
        r"Data\Animations\Characters\Human\male_v7\character_select_screen.dba",
        "--body-anim-clip",
        "char_customizer_stand_idle_01",
    ];
    let mut chf = personnage(&o.p4k);
    let mut fait = lancer(&brut, chf.as_deref(), &pose);
    if fait.is_err() && chf.is_some() {
        // Un personnage que StarBreaker ne sait pas lire : celui du jeu fera l'affaire.
        chf = None;
        fait = lancer(&brut, None, &pose);
    }
    let resultat = fait.and_then(|()| {
        let nu = std::fs::read(&brut).map_err(|e| e.to_string())?;
        let textures = ["--kind", "package", "--texture-mip", "1"];
        let habille = lancer(&paquet, chf.as_deref(), &textures)
            .and_then(|()| modele3d::habiller(&nu, &paquet));
        // Sans ses textures, une tenue garde ses teintes : mieux que rien.
        poser(habille.as_deref().unwrap_or(&nu), cible)
    });
    let _ = std::fs::remove_file(&brut);
    let _ = std::fs::remove_dir_all(&paquet);
    resultat
}

/// Tenues gardées sur le disque (environ 70 Mo chacune) : la dernière et les précédentes.
const TENUES_GARDEES: usize = 4;

/// Ce qui désigne une tenue dans l'index : ses classes, dans l'ordre de `EtatDirect::tenue`.
/// L'interface calcule la même clé (`cleTenue` dans packages/equipement).
pub fn cle_tenue(classes: &[String]) -> String {
    classes.join("+")
}

fn fichier_tenue(cle: &str) -> String {
    // FNV-1a : un nom court et stable d'une version à l'autre de l'app.
    let h = cle.bytes().fold(0xcbf2_9ce4_8422_2325_u64, |h, o| {
        (h ^ u64::from(o)).wrapping_mul(0x0100_0000_01b3)
    });
    format!("tenue-{h:016x}.glb")
}

/// Note l'état d'une tenue dans l'index, en tête de liste, et rend les fichiers des tenues à oublier.
fn noter_tenue(index: &mut Value, cle: &str, entree: Value) -> Vec<String> {
    let mut l: Vec<Value> = index["tenues"].as_array().cloned().unwrap_or_default();
    l.retain(|t| t["cle"] != cle);
    l.insert(0, entree);
    let oubliees = l.split_off(l.len().min(TENUES_GARDEES));
    index["tenues"] = json!(l);
    oubliees
        .iter()
        .filter_map(|t| t["fichier"].as_str().map(str::to_owned))
        .collect()
}

/// Génère en fond le modèle de la tenue portée s'il manque. `classes` : les pièces, dans l'ordre de l'état.
pub fn assurer_tenue(outils: Outils, classes: Vec<String>) {
    if classes.is_empty() || !classes.iter().all(|c| classe_valide(c)) || outils.manque().is_some()
    {
        return;
    }
    let cle = cle_tenue(&classes);
    let fichier = fichier_tenue(&cle);
    let index = lire_index(&outils.dossier.join("index.json"));
    let connue = index["tenues"].as_array().is_some_and(|l| {
        l.iter()
            .any(|t| t["cle"] == *cle && t["fichier"].is_string() && a_jour(t))
    });
    if connue && outils.dossier.join(&fichier).exists() {
        return;
    }
    // Une tenue oubliée puis remise se régénère ; seul un échec n'est pas retenté dans la session.
    if !tentees().lock().unwrap().insert(cle.clone()) {
        return;
    }
    std::thread::spawn(move || {
        if generer_tenue(&outils, &classes, &cle, &fichier) {
            tentees().lock().unwrap().remove(&cle);
        }
    });
}

fn generer_tenue(o: &Outils, classes: &[String], cle: &str, fichier: &str) -> bool {
    let _ = std::fs::create_dir_all(&o.dossier);
    let f_index = o.dossier.join("index.json");
    let noter = |entree: Value| {
        modifier_index(&f_index, |index| {
            for f in noter_tenue(index, cle, entree) {
                let _ = std::fs::remove_file(o.dossier.join(f));
            }
        });
    };
    // Une tenue d'avant les vraies textures reste affichée pendant qu'on la refait.
    let mut attente = json!({ "cle": cle, "en_cours": true });
    if o.dossier.join(fichier).exists() {
        attente["fichier"] = json!(fichier);
    }
    noter(attente.clone());
    let resultat = habiller_personnage(o, classes, &o.dossier.join(fichier));
    let aujourdhui = chrono::Local::now().format("%Y-%m-%d").to_string();
    noter(match &resultat {
        Ok(()) => {
            json!({ "cle": cle, "fichier": fichier, "genere_le": aujourdhui, "rendu": RENDU })
        }
        Err(e) => {
            attente["echec"] = json!(e);
            attente.as_object_mut().map(|a| a.remove("en_cours"));
            attente
        }
    });
    resultat.is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classes_refusees() {
        assert!(classe_valide("DRAK_Cutlass_Black"));
        assert!(!classe_valide(""));
        assert!(!classe_valide("a b"));
        assert!(!classe_valide("..\\x"));
        assert!(!classe_valide("--p4k"));
    }

    #[test]
    fn une_piece_en_caisse_se_reconnait() {
        assert!(en_caisse(b"glTF...\"crate_armor_core_1\"..."));
        assert!(!en_caisse(b"glTF...\"klwe_pistol_energy_01\"..."));
    }

    #[test]
    fn le_dernier_personnage_enregistre_est_pris() {
        let d = std::env::temp_dir().join(format!("copilote-chf-{}", std::process::id()));
        let c = d.join("user/client/0/customcharacters");
        std::fs::create_dir_all(&c).unwrap();
        assert_eq!(personnage(&d.join("Data.p4k")), None);
        std::fs::write(c.join("note.txt"), "x").unwrap();
        std::fs::write(c.join("Moi.chf"), "x").unwrap();
        assert_eq!(personnage(&d.join("Data.p4k")), Some(c.join("Moi.chf")));
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn les_vieilles_tenues_sont_oubliees() {
        let mut index = json!({ "vaisseaux": {} });
        for i in 0..TENUES_GARDEES {
            let e = json!({ "cle": format!("t{i}"), "fichier": format!("{i}.glb") });
            assert!(noter_tenue(&mut index, &format!("t{i}"), e).is_empty());
        }
        // Reprendre une tenue connue ne chasse personne et la remet en tête.
        let e = json!({ "cle": "t1", "fichier": "1.glb" });
        assert!(noter_tenue(&mut index, "t1", e).is_empty());
        assert_eq!(index["tenues"][0]["cle"], "t1");
        let e = json!({ "cle": "n", "en_cours": true });
        assert_eq!(noter_tenue(&mut index, "n", e), ["0.glb"]);
        assert_eq!(index["tenues"].as_array().unwrap().len(), TENUES_GARDEES);
        assert_eq!(cle_tenue(&["a".into(), "b".into()]), "a+b");
        assert_ne!(fichier_tenue("a+b"), fichier_tenue("a+c"));
    }

    #[test]
    fn modele_absent_sans_index() {
        let d = std::env::temp_dir().join("copilote-holo-test");
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        assert!(!modele_present(&d, "RSI_Hermes"));
        std::fs::write(d.join("rsi_hermes.glb"), b"x").unwrap();
        std::fs::write(
            d.join("index.json"),
            r#"{"vaisseaux":{"rsi_hermes":{"nom":"RSI Hermes","fichier":"rsi_hermes.glb"}}}"#,
        )
        .unwrap();
        // Un modèle d'avant les vraies couleurs est à refaire.
        assert!(!modele_present(&d, "RSI_Hermes"));
        modifier_index(&d.join("index.json"), |i| {
            i["vaisseaux"]["rsi_hermes"]["rendu"] = json!(RENDU);
        });
        assert!(modele_present(&d, "RSI_Hermes"));
    }
}
