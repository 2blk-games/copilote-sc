//! Génère l'hologramme d'un vaisseau inconnu quand le joueur y monte (choix de Nate du 22/12/2026,
//! ADR 0009) : StarBreaker exporte le modèle depuis le Data.p4k du joueur, sur son PC, dans
//! `<données>/hologrammes/<classe>.glb`, et l'index est mis à jour. Rien ne sort du PC, aucun
//! fichier du jeu n'est modifié. Une génération à la fois, en fond.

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

fn ecrire_index(f: &Path, v: &Value) {
    let tmp = f.with_extension("json.tmp");
    if std::fs::write(&tmp, serde_json::to_vec_pretty(v).unwrap_or_default()).is_ok() {
        let _ = std::fs::rename(tmp, f);
    }
}

/// L'index a-t-il déjà un modèle présent sur le disque pour cette classe ?
pub fn modele_present(dossier: &Path, classe: &str) -> bool {
    let index = lire_index(&dossier.join("index.json"));
    index["vaisseaux"][classe.to_lowercase()]["fichier"]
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
        let mut index = lire_index(&f_index);
        let entree = index["vaisseaux"]
            .as_object_mut()
            .unwrap()
            .entry(cle.to_string())
            .or_insert_with(|| json!({ "nom": nom }));
        if let Some(m) = entree.as_object_mut() {
            f(m);
        }
        ecrire_index(&f_index, &index);
    };
    maj(&|m| {
        m.insert("en_cours".into(), json!(true));
        m.remove("echec");
    });

    let fichier = format!("{cle}.glb");
    let cible = o.dossier.join(&fichier);
    let mut cmd = std::process::Command::new(&o.starbreaker);
    cmd.args(["entity", "export", classe])
        .arg(&cible)
        .arg("--p4k")
        .arg(&o.p4k)
        .args([
            "--materials",
            "none",
            "--lod",
            "2",
            "--no-interior",
            "--no-lights",
        ]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let resultat = cmd.output();
    let ok = resultat.as_ref().is_ok_and(|s| s.status.success()) && cible.exists();
    let erreur = match &resultat {
        Err(e) => e.to_string(),
        Ok(s) => String::from_utf8_lossy(&s.stderr)
            .chars()
            .rev()
            .take(300)
            .collect::<String>()
            .chars()
            .rev()
            .collect(),
    };
    let aujourdhui = chrono::Local::now().format("%Y-%m-%d").to_string();
    maj(&|m| {
        m.remove("en_cours");
        if ok {
            m.insert("fichier".into(), json!(fichier));
            m.insert("genere_le".into(), json!(aujourdhui));
        } else {
            m.insert("echec".into(), json!(erreur));
        }
    });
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
        assert!(modele_present(&d, "RSI_Hermes"));
    }
}
