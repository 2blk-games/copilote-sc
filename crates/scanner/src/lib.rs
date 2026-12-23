//! Lit le panneau « SCAN RESULTS » du jeu sur l'écran du joueur, comme le ferait son œil :
//! capture de l'écran, reconnaissance de texte de Windows (hors ligne), puis lecture
//! de la masse, de la résistance et de l'instabilité. Rien n'est envoyé hors du PC,
//! rien n'est lu dans la mémoire ni dans les fichiers du jeu. Activé seulement par le joueur.

use std::sync::OnceLock;

use regex::Regex;
use serde::Serialize;

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Scan {
    pub masse: f64,
    pub resistance: f64,
    pub instabilite: Option<f64>,
}

/// Nombre tel que l'OCR le rend : « 5,049 », « 5 049 », « 187.32 », « 187,32 », « 27% ».
fn nombre(texte: &str, decimal: bool) -> Option<f64> {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"\d[\d\s.,'\u{a0}\u{202f}]*").unwrap());
    let brut = re.find(texte)?.as_str().trim();
    let propre: String = brut
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '\'')
        .collect();
    let propre = propre.trim_end_matches(['.', ',']);
    if decimal {
        // le dernier séparateur suivi de 1 ou 2 chiffres est la virgule décimale
        let pos = propre.rfind(['.', ',']);
        match pos {
            Some(p) if propre.len() - p - 1 <= 2 => {
                let entier: String = propre[..p].chars().filter(char::is_ascii_digit).collect();
                format!("{entier}.{}", &propre[p + 1..]).parse().ok()
            }
            _ => propre
                .chars()
                .filter(char::is_ascii_digit)
                .collect::<String>()
                .parse()
                .ok(),
        }
    } else {
        propre
            .chars()
            .filter(char::is_ascii_digit)
            .collect::<String>()
            .parse()
            .ok()
    }
}

fn sans_accent(s: &str) -> String {
    s.to_uppercase().replace(['É', 'È', 'Ê'], "E")
}

/// Cherche les trois valeurs dans les lignes lues. Libellés anglais (jeu d'origine)
/// ou français (traduction). La valeur est sur la même ligne, sinon sur la suivante.
pub fn analyser(lignes: &[String]) -> Option<Scan> {
    let lignes: Vec<String> = lignes.iter().map(|l| sans_accent(l)).collect();
    let valeur = |libelles: &[&str], decimal: bool| -> Option<f64> {
        for (i, l) in lignes.iter().enumerate() {
            let Some(pos) = libelles
                .iter()
                .filter_map(|x| l.find(x).map(|p| p + x.len()))
                .next()
            else {
                continue;
            };
            if let Some(v) = nombre(&l[pos..], decimal) {
                return Some(v);
            }
            if let Some(v) = lignes.get(i + 1).and_then(|s| nombre(s, decimal)) {
                return Some(v);
            }
        }
        None
    };
    let masse = valeur(&["MASSE", "MASS"], false)?;
    let resistance = valeur(&["RESISTANCE", "RESIST"], true)?;
    if !(1.0..=10_000_000.0).contains(&masse) || !(0.0..=100.0).contains(&resistance) {
        return None;
    }
    Some(Scan {
        masse,
        resistance,
        instabilite: valeur(&["INSTABILITE", "INSTABILITY", "INSTAB"], true),
    })
}

#[cfg(windows)]
mod windows_ocr;

/// Capture l'écran principal et rend les lignes de texte lues. Bloquant (~0,2 à 0,5 s).
#[cfg(windows)]
pub fn lire_ecran() -> Result<Vec<String>, String> {
    windows_ocr::lire_ecran()
}

#[cfg(not(windows))]
pub fn lire_ecran() -> Result<Vec<String>, String> {
    Err("La lecture de l'écran n'existe que sous Windows".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn l(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn lit_les_libelles_anglais() {
        let s = analyser(&l(&[
            "SCAN RESULTS",
            "MASS: 5,049",
            "RESISTANCE: 27%",
            "INSTABILITY: 187.32",
        ]))
        .unwrap();
        assert_eq!(
            s,
            Scan {
                masse: 5049.0,
                resistance: 27.0,
                instabilite: Some(187.32)
            }
        );
    }

    #[test]
    fn lit_les_libelles_francais_et_la_ligne_suivante() {
        let s = analyser(&l(&[
            "Masse :",
            "12 840",
            "Résistance : 41 %",
            "Instabilité : 3,5",
        ]))
        .unwrap();
        assert_eq!(
            s,
            Scan {
                masse: 12840.0,
                resistance: 41.0,
                instabilite: Some(3.5)
            }
        );
    }

    #[test]
    fn rien_sans_panneau() {
        assert!(analyser(&l(&["SCM", "1 200 m/s", "QUANTUM"])).is_none());
        assert!(analyser(&l(&["MASS: 500", "RESISTANCE: 250%"])).is_none());
    }
}
