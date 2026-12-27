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
    /// Pourquoi la règle existe sans que la ligne ait été vue dans un vrai journal.
    #[serde(default)]
    a_confirmer: Option<String>,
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
        assert!(
            f.vu_en.is_empty() == f.a_confirmer.is_some(),
            "{} : vu_en vide sans a_confirmer, ou l'inverse",
            f.id
        );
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

#[test]
fn achat_avec_ses_caisses() {
    let fiche = fiches()
        .into_iter()
        .find(|f| f.id == "achat_marchandise")
        .unwrap();
    let lue = gamelog::analyser_ligne(&fiche.exemple).unwrap();
    match lue.evenement {
        gamelog::Evenement::AchatMarchandise {
            quantite_scu,
            caisses,
            ..
        } => {
            assert_eq!(quantite_scu, 112.0);
            assert_eq!(caisses, vec![(16.0, 7)]);
        }
        autre => panic!("événement inattendu : {autre:?}"),
    }
    // La 4.10.3 ne donnait pas les caisses : la liste reste vide.
    let ancienne = "<2026-11-30T20:00:00.000Z> [Notice] <CEntityComponentCommodityUIProvider::SendCommodityBuyRequest> Sending SCommodityBuyRequest - playerId[100000000001] shopId[1] shopName[TDD_Area18] kioskId[2] price[31500.000000] shopPricePerCentiSCU[1.050000] resourceGUID[0a1b2c3d-0000-4000-8000-000000000001] autoLoading[1] quantity[3000 cSCU] [Team_CoreGameplayFeatures][Shops][UI]";
    match gamelog::analyser_ligne(ancienne).unwrap().evenement {
        gamelog::Evenement::AchatMarchandise { caisses, .. } => assert!(caisses.is_empty()),
        autre => panic!("événement inattendu : {autre:?}"),
    }
}

#[test]
fn blessures_dans_les_deux_langues() {
    use gamelog::Evenement::{Blessure, SoinLit};
    let evenements = |id: &str| -> Vec<_> {
        let f = fiches().into_iter().find(|f| f.id == id).unwrap();
        std::iter::once(&f.exemple)
            .chain(&f.autres_exemples)
            .map(|l| gamelog::analyser_ligne(l).unwrap().evenement)
            .collect()
    };
    let lues: Vec<_> = evenements("blessure")
        .into_iter()
        .map(|e| match e {
            Blessure { partie, gravite } => (partie, gravite),
            e => panic!("{e:?}"),
        })
        .collect();
    assert_eq!(
        lues,
        [
            ("bras_gauche", 1),
            ("torse", 3),
            ("jambe_droite", 2),
            ("tete", 1)
        ]
    );
    match &evenements("soin_lit")[0] {
        SoinLit { parties } => assert_eq!(parties, &["bras_gauche"]),
        e => panic!("{e:?}"),
    }
    // Le conseil d'aide du jeu parle de blessure sans dire où : ce n'est pas un relevé.
    assert!(gamelog::analyser_ligne("<2026-12-20T10:20:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"Minor Injuries: You have received a minor injury. \" [4] to queue.").is_none());
}
