//! Chaque règle a sa fiche `regles/<id>.yaml`, et l'exemple de la fiche est reconnu par la règle.

use std::collections::BTreeSet;

#[derive(serde::Deserialize)]
struct Fiche {
    id: String,
    exemple: String,
    /// La même règle dans une autre langue du jeu ou une autre forme de la ligne.
    #[serde(default)]
    autres_exemples: Vec<String>,
    vu_en: Vec<serde_yaml::Value>,
    verifie_pour: serde_yaml::Value,
}

fn fiches() -> Vec<Fiche> {
    let dossier = concat!(env!("CARGO_MANIFEST_DIR"), "/regles");
    let mut v: Vec<Fiche> = std::fs::read_dir(dossier)
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p.extension().is_some_and(|x| x == "yaml"))
        .map(|p| {
            let f: Fiche = serde_yaml::from_str(&std::fs::read_to_string(&p).unwrap()).unwrap();
            assert_eq!(
                p.file_stem().unwrap().to_str().unwrap(),
                f.id,
                "nom de fichier = id"
            );
            f
        })
        .collect();
    v.sort_by(|a, b| a.id.cmp(&b.id));
    v
}

#[test]
fn regles_declarees() {
    let fiches = fiches();
    let declarees: BTreeSet<_> = fiches.iter().map(|f| f.id.as_str()).collect();
    let codees: BTreeSet<_> = gamelog::ids_regles().into_iter().collect();
    assert_eq!(
        declarees, codees,
        "une règle sans fiche, ou une fiche sans règle"
    );
    for f in &fiches {
        assert!(!f.vu_en.is_empty(), "{} : vu_en vide", f.id);
        assert!(
            !f.verifie_pour.is_null(),
            "{} : verifie_pour manquant",
            f.id
        );
        let lue = gamelog::analyser_ligne(&f.exemple)
            .unwrap_or_else(|| panic!("{} : l'exemple n'est reconnu par aucune règle", f.id));
        assert_eq!(
            lue.regle, f.id,
            "l'exemple de {} est pris par une autre règle",
            f.id
        );
        assert!(lue.ts_ms > 0, "{} : horodatage non lu", f.id);
        for autre in &f.autres_exemples {
            let regle = gamelog::analyser_ligne(autre).map(|l| l.regle);
            assert_eq!(regle, Some(f.id.as_str()), "{} : autre exemple", f.id);
        }
    }
}
