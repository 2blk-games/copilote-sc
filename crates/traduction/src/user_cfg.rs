//! Lecture et modification ligne à ligne de `user.cfg`, sans toucher aux autres réglages.

fn valeur_de<'a>(ligne: &'a str, cle: &str) -> Option<&'a str> {
    // Une ligne commentée (`;` ou `--`) n'a pas la clé en tête : elle est ignorée d'elle-même.
    let (k, v) = ligne.split_once('=')?;
    k.trim().eq_ignore_ascii_case(cle).then(|| v.trim())
}

/// Valeur en vigueur : la dernière ligne l'emporte.
pub fn lire(texte: &str, cle: &str) -> Option<String> {
    texte
        .trim_start_matches('\u{feff}')
        .lines()
        .rev()
        .find_map(|l| valeur_de(l, cle))
        .map(str::to_owned)
}

/// Remplace la valeur de `cle` (ou la retire si `None`), en gardant tout le reste à l'identique.
pub fn ecrire(texte: &str, cle: &str, valeur: Option<&str>) -> String {
    let corps = texte.trim_start_matches('\u{feff}');
    let bom = &texte[..texte.len() - corps.len()];
    let fin = if corps.contains('\n') && !corps.contains("\r\n") {
        "\n"
    } else {
        "\r\n"
    };
    let mut sortie = String::from(bom);
    let mut pose = false;
    for ligne in corps.split_inclusive('\n') {
        if valeur_de(ligne, cle).is_none() {
            sortie.push_str(ligne);
        } else if let (Some(v), false) = (valeur, pose) {
            sortie.push_str(&format!("{cle} = {v}{fin}"));
            pose = true;
        }
    }
    if let (Some(v), false) = (valeur, pose) {
        if !corps.is_empty() && !sortie.ends_with('\n') {
            sortie.push_str(fin);
        }
        sortie.push_str(&format!("{cle} = {v}{fin}"));
    }
    sortie
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remplace_sans_toucher_au_reste() {
        let t = "r_displayinfo = 0\r\n; g_language = x\r\nG_Language=english\r\nsys_x = 1";
        let n = ecrire(t, "g_language", Some("french_(france)"));
        assert_eq!(
            n,
            "r_displayinfo = 0\r\n; g_language = x\r\ng_language = french_(france)\r\nsys_x = 1"
        );
        assert_eq!(lire(&n, "g_language").as_deref(), Some("french_(france)"));
    }

    #[test]
    fn ajoute_puis_retire() {
        let n = ecrire("sys_x = 1", "g_language", Some("a"));
        assert_eq!(n, "sys_x = 1\r\ng_language = a\r\n");
        assert_eq!(ecrire(&n, "g_language", None), "sys_x = 1\r\n");
        assert_eq!(ecrire("", "g_language", Some("a")), "g_language = a\r\n");
    }

    #[test]
    fn la_derniere_ligne_l_emporte_et_les_doublons_disparaissent() {
        let t = "g_language = a\ng_language = b\n";
        assert_eq!(lire(t, "g_language").as_deref(), Some("b"));
        assert_eq!(ecrire(t, "g_language", Some("c")), "g_language = c\n");
    }

    #[test]
    fn g_language_ne_confond_pas_g_language_audio() {
        assert_eq!(lire("g_languageAudio = english", "g_language"), None);
    }
}
