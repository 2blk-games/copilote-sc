use gamelog::{analyser_ligne, Evenement, Suiveur};
use std::io::Write;

const JOURNAL: &str = include_str!("../../../fixtures/gamelog/5.0.0-session.log");

#[test]
fn contenu_des_evenements() {
    let lus: Vec<_> = JOURNAL.lines().filter_map(analyser_ligne).collect();
    let types: Vec<_> = lus.iter().map(|l| l.regle).collect();
    assert_eq!(
        types,
        [
            "version_jeu",
            "branche_jeu",
            "entree_univers",
            "armistice",
            "juridiction",
            "quantum_route",
            "quantum_arrivee",
            "contrat_identifie",
            "contrat_accepte",
            "objectif_nouveau",
            "objectif_termine",
            "mission_terminee",
            "plan_recu",
            "achat_boutique",
            "lieu_inventaire",
            "vaisseau_quitte",
            "armistice"
        ]
    );
    assert_eq!(
        lus[1].evenement,
        Evenement::BrancheJeu {
            branche: "sc-alpha-5.0.0".into(),
            patch: Some("5.0.0".into())
        }
    );
    assert_eq!(
        lus[8].evenement,
        Evenement::ContratAccepte {
            mission_id: "00000000-0000-4000-8000-0000000000a1".into(),
            titre: "Cease and Desist".into(),
            donneur: Some("Bill Gallaway".into()),
        }
    );
    assert_eq!(
        lus[11].evenement,
        Evenement::MissionTerminee {
            mission_id: "00000000-0000-4000-8000-0000000000a1".into(),
            issue: "Complete".into(),
            raison: "Mission Ended".into(),
        }
    );
    assert_eq!(
        lus[13].evenement,
        Evenement::AchatBoutique {
            boutique: "SCShop_Novelty_Kiosk_NewBabbage".into(),
            article: "Drink_bottle_vestal_01_a".into(),
            prix: 40.0,
            quantite: 10,
        }
    );
    assert_eq!(
        lus[15].evenement,
        Evenement::VaisseauQuitte {
            vaisseau: "DRAK_Clipper".into()
        }
    );
    assert_eq!(lus[16].evenement, Evenement::Armistice { dedans: false });
    // La ligne indentée qui répète la notification n'est pas comptée deux fois.
    assert_eq!(types.iter().filter(|t| **t == "contrat_accepte").count(), 1);
}

#[test]
fn suiveur_lit_seulement_la_suite_et_voit_un_nouveau_fichier() {
    let dossier = std::env::temp_dir().join(format!("gamelog-test-{}", std::process::id()));
    std::fs::create_dir_all(&dossier).unwrap();
    let chemin = dossier.join("Game.log");
    let lignes: Vec<&str> = JOURNAL.lines().collect();

    std::fs::write(&chemin, lignes[..3].join("\n") + "\n").unwrap();
    let mut s = Suiveur::nouveau(&chemin, true);
    assert_eq!(s.lire_nouveau().unwrap().len(), 2); // version + branche
    assert!(s.lire_nouveau().unwrap().is_empty());

    // Une ligne écrite en deux fois n'est lue qu'une fois complète.
    let mut f = std::fs::OpenOptions::new()
        .append(true)
        .open(&chemin)
        .unwrap();
    let entree = lignes.iter().find(|l| l.contains("{Join PU}")).unwrap();
    let (debut, fin) = entree.split_at(30);
    write!(f, "{debut}").unwrap();
    f.flush().unwrap();
    assert!(s.lire_nouveau().unwrap().is_empty());
    writeln!(f, "{fin}").unwrap();
    f.flush().unwrap();
    let lus = s.lire_nouveau().unwrap();
    assert_eq!(lus.len(), 1);
    assert_eq!(lus[0].evenement, Evenement::EntreeUnivers);

    // Le jeu relancé recrée un fichier plus court : on repart du début.
    std::fs::write(&chemin, lignes[1].to_string() + "\n").unwrap();
    let lus = s.lire_nouveau().unwrap();
    assert_eq!(lus.len(), 1);
    assert_eq!(lus[0].regle, "version_jeu");
    std::fs::remove_dir_all(&dossier).ok();
}
