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
            objet: "3d4210ba-aaa9-4154-b3a9-2b917d832257".into(),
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

/// Le jeu en français (traduction Circuspes) : une mission Wikelo suivie du début à la fin.
#[test]
fn journal_en_francais() {
    let lus: Vec<_> = include_str!("../../../fixtures/gamelog/5.0.0-mission-fr.log")
        .lines()
        .filter_map(analyser_ligne)
        .map(|l| l.evenement)
        .collect();
    let mission = "00000000-0000-4000-8000-0000000000c1";
    let objectif = |n: u8| format!("dropoff_00000000-0000-4000-8000-0000000000d1_{n}");
    assert_eq!(
        lus,
        [
            Evenement::EspaceSurveille { dedans: true },
            Evenement::Juridiction { nom: "UEE".into() },
            Evenement::Armistice { dedans: false },
            Evenement::Armistice { dedans: true },
            Evenement::ContratIdentifie {
                mission_id: mission.into(),
                generateur: "TheCollector".into(),
                contrat: "TheCollector_FoodOrder".into(),
                contrat_id: "2597ef18-f1d5-4d97-bba4-8b6f900ded50".into(),
                objectif_id: Some(objectif(0)),
                position: Some([23761435428.584312, 39225377300.444839, 0.0]),
            },
            Evenement::ContratAccepte {
                mission_id: mission.into(),
                titre: "Très Faim".into(),
                donneur: None,
            },
            Evenement::ObjectifNouveau {
                mission_id: mission.into(),
                texte: "Besoin de 0/1 Smoothie Fruits rouges".into(),
                objectif_id: Some(objectif(0)),
            },
            Evenement::ObjectifNouveau {
                mission_id: mission.into(),
                texte: "Besoin de 0/1 Glace Light \"Ermer Familly Farms\"".into(),
                objectif_id: Some(objectif(1)),
            },
            Evenement::AchatBoutique {
                boutique: "SCShop_JuiceBar_Food_RestStop".into(),
                objet: "0794d4f6-1e8b-4ad4-afea-df58458ef5e9".into(),
                article: "Drink_bottle_smoothie_01_a".into(),
                prix: 7.0,
                quantite: 1,
            },
            Evenement::ObjectifEtat {
                mission_id: mission.into(),
                objectif_id: objectif(1),
                etat: "completed".into(),
            },
            Evenement::MissionTerminee {
                mission_id: mission.into(),
                issue: "Complete".into(),
                raison: "Mission Ended".into(),
            },
        ]
    );
}

/// Textes du français officiel et de Circuspes lus dans leurs fichiers de traduction, pas encore vus dans
/// un Game.log : la forme de la ligne est celle des autres notifications.
#[test]
fn textes_francais_des_fichiers_de_traduction() {
    let lire = |texte: &str| {
        let l = format!(
            "<2026-12-23T21:57:36.547Z> [Notice] <SHUDEvent_OnNotification> Added notification \"{texte}: \" [1] to queue. New queue size: 1, MissionId: [00000000-0000-0000-0000-000000000000], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]"
        );
        analyser_ligne(&l).map(|l| l.evenement)
    };
    assert_eq!(
        lire("Plan Reçu : LifeGuard Refill"),
        Some(Evenement::PlanRecu {
            nom: "LifeGuard Refill".into()
        })
    );
    assert_eq!(
        lire("Objectif Terminé : Aller au labo"),
        Some(Evenement::ObjectifTermine {
            texte: "Aller au labo".into()
        })
    );
    assert_eq!(
        lire("Juridiction actuelle : microTech"),
        Some(Evenement::Juridiction {
            nom: "microTech".into()
        })
    );
    for (texte, dedans) in [
        ("Entrée dans une zone d'armistice - Combats interdits", true),
        (
            "Sortie de la zone d'armistice - Prudence recommandée",
            false,
        ),
    ] {
        assert_eq!(lire(texte), Some(Evenement::Armistice { dedans }));
    }
    for (texte, dedans) in [
        ("À portée du CommLink", true),
        ("Hors de portée du CommLink", false),
        ("Vous Sortez d'un Espace Surveillé", false),
    ] {
        assert_eq!(lire(texte), Some(Evenement::EspaceSurveille { dedans }));
    }
}
