//! Les noms que le jeu affiche dans la langue installée. Une traduction renomme les lieux
//! (« Nyx Gateway » devient « Porte de Nyx ») : la télémétrie, la carte du jeu et sa recherche
//! emploient alors ces noms-là. Lecture seule.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::Path;

use crate::{user_cfg, Erreur};

/// Les textes de `cles` dans le `global.ini` que le jeu lit sur le disque. Vide si le jeu garde ses
/// propres textes (aucune langue réglée, ou une langue sans fichier à côté des archives).
/// Les clés sont comparées sans la casse et rendues telles que demandées.
pub fn textes_installes(jeu: &Path, cles: &[String]) -> Result<HashMap<String, String>, Erreur> {
    let Some(cfg) = super::installation::lire_si_present(&jeu.join("user.cfg"))? else {
        return Ok(HashMap::new());
    };
    let Some(langue) = user_cfg::lire(&String::from_utf8_lossy(&cfg), "g_language") else {
        return Ok(HashMap::new());
    };
    // Un nom de dossier, jamais un chemin.
    if langue.is_empty() || langue.contains(['/', '\\', ':']) || langue.contains("..") {
        return Ok(HashMap::new());
    }
    let chemin = jeu
        .join("data")
        .join("Localization")
        .join(langue)
        .join("global.ini");
    let fichier = match fs::File::open(chemin) {
        Ok(f) => f,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(HashMap::new()),
        Err(e) => return Err(e.into()),
    };
    let voulues: HashSet<String> = cles.iter().map(|c| c.to_lowercase()).collect();
    let mut lus = HashMap::new();
    let mut lecteur = BufReader::new(fichier);
    let mut ligne = Vec::new();
    while lecteur.read_until(b'\n', &mut ligne)? > 0 {
        let texte = String::from_utf8_lossy(&ligne);
        if let Some((cle, valeur)) = texte.trim_start_matches('\u{feff}').split_once('=') {
            // « cle,P=valeur » : la marque après la virgule ne fait pas partie de la clé.
            let cle = cle.split(',').next().unwrap_or(cle).trim().to_lowercase();
            let valeur = valeur.trim();
            if !valeur.is_empty() && voulues.contains(&cle) {
                lus.insert(cle, valeur.to_owned());
            }
        }
        ligne.clear();
    }
    Ok(cles
        .iter()
        .filter_map(|c| Some((c.clone(), lus.get(&c.to_lowercase())?.clone())))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn jeu(nom: &str, cfg: Option<&str>, ini: Option<&str>) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("copilote-noms-{nom}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        let l = d.join("data/Localization/french_(france)");
        fs::create_dir_all(&l).unwrap();
        if let Some(c) = cfg {
            fs::write(d.join("user.cfg"), c).unwrap();
        }
        if let Some(i) = ini {
            fs::write(l.join("global.ini"), i).unwrap();
        }
        d
    }

    #[test]
    fn rend_les_noms_de_la_traduction_installee() {
        let cles = ["RR_MIC_L1", "stanton_nyx_jpstation", "Absente"].map(String::from);
        let ini = "\u{feff}RR_MIC_L1=Station MIC-L1 Shallow Frontier\r\nRR_MIC_L1_desc=Texte\r\nStanton_Nyx_JPStation,P=Porte de Nyx\r\n";
        let d = jeu("fr", Some("g_language = french_(france)\r\n"), Some(ini));
        let t = textes_installes(&d, &cles).unwrap();
        assert_eq!(t.len(), 2);
        assert_eq!(t["RR_MIC_L1"], "Station MIC-L1 Shallow Frontier");
        assert_eq!(t["stanton_nyx_jpstation"], "Porte de Nyx");
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn sans_traduction_rien_ne_change() {
        let cles = ["RR_MIC_L1".to_string()];
        for (nom, cfg, ini) in [
            ("sans-cfg", None, Some("RR_MIC_L1=X")),
            ("anglais", Some("r_vsync = 1"), Some("RR_MIC_L1=X")),
            ("sans-fichier", Some("g_language = french_(france)"), None),
            (
                "chemin",
                Some("g_language = ../french_(france)"),
                Some("RR_MIC_L1=X"),
            ),
        ] {
            let d = jeu(nom, cfg, ini);
            assert!(textes_installes(&d, &cles).unwrap().is_empty(), "{nom}");
            fs::remove_dir_all(d).unwrap();
        }
    }
}
