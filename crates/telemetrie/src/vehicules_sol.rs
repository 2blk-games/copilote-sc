//! Véhicules au sol : reconnaître celui où le joueur est assis, par son siège.
//!
//! Au volant de plusieurs véhicules au sol, le jeu n'envoie aucun bloc `vehicle` (constaté par CIG pour
//! l'Ursa, les Greycat MxC, l'ATLS… : <https://github.com/cig-oss/starcitizen-sdk/issues/21>). Il reste le
//! nom du siège occupé, `GRIN_ROC_Seat_Driver_200000303037` : la classe du siège, puis un identifiant.

use std::sync::LazyLock;

use serde::{Deserialize, Serialize};

/// Le véhicule au sol où le joueur est assis.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VehiculeSol {
    /// `Greycat ROC`, ou les deux noms possibles si le siège sert à deux véhicules. `None` : siège inconnu.
    pub nom: Option<String>,
    /// Classe du jeu, seulement si le siège ne sert qu'à elle.
    pub classe: Option<String>,
    /// Rôle donné par le jeu (« Éclaireur »), s'il est le même pour tous les véhicules possibles.
    pub role: Option<String>,
    /// Il casse des roches : ROC, ROC-DS, ATLS GEO.
    pub minage: bool,
    /// Le joueur le conduit.
    pub conduite: bool,
    /// Classe du siège, sans identifiant : ce que le journal garde pour vérifier la reconnaissance.
    pub siege: String,
}

#[derive(Deserialize)]
struct Paquet {
    vehicules: Vec<Fiche>,
}

#[derive(Deserialize)]
struct Fiche {
    classe: String,
    nom: String,
    role: Option<String>,
    role_fr: Option<String>,
    minage: bool,
    sieges: Vec<Siege>,
}

#[derive(Deserialize)]
struct Siege {
    classe: String,
    conduite: bool,
}

static PAQUET: LazyLock<Paquet> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../donnees/patchs/5.0.0/vehicules_sol.json"
    ))
    .expect("vehicules_sol.json lisible")
});

/// `GRIN_ROC_Seat_Driver_200000303037` -> `GRIN_ROC_Seat_Driver`.
fn sans_identifiant(siege: &str) -> &str {
    match siege.trim().rsplit_once('_') {
        // Un identifiant du jeu est long : `Seat_01` garde son numéro.
        Some((classe, id)) if id.len() > 5 && id.bytes().all(|o| o.is_ascii_digit()) => classe,
        _ => siege.trim(),
    }
}

/// Un seul nom pour tous : le nom commun s'il existe (« RSI Ursa »), sinon « A ou B ».
fn nom_commun(fiches: &[&Fiche]) -> Option<String> {
    let mut noms: Vec<&str> = fiches.iter().map(|f| f.nom.as_str()).collect();
    noms.sort_by_key(|n| n.len());
    noms.dedup();
    let court = *noms.first()?;
    if noms
        .iter()
        .all(|n| *n == court || n.starts_with(&format!("{court} ")))
    {
        return Some(court.to_owned());
    }
    (noms.len() == 2).then(|| noms.join(" ou "))
}

fn commun<T: PartialEq>(mut valeurs: impl Iterator<Item = T>) -> Option<T> {
    let premiere = valeurs.next()?;
    valeurs.all(|v| v == premiere).then_some(premiere)
}

/// Le véhicule au sol qui porte ce siège. `None` : ce siège n'est pas celui d'un véhicule au sol connu.
pub fn reconnaitre(siege: &str) -> Option<VehiculeSol> {
    let siege = sans_identifiant(siege);
    let bas = siege.to_lowercase();
    if bas.is_empty() {
        return None;
    }
    let mut fiches: Vec<&Fiche> = PAQUET
        .vehicules
        .iter()
        .filter(|v| v.sieges.iter().any(|s| s.classe == bas))
        .collect();
    let mut conduite = fiches
        .iter()
        .flat_map(|v| &v.sieges)
        .any(|s| s.classe == bas && s.conduite);
    if fiches.is_empty() {
        // Siège renommé par un correctif : il commence encore par la classe du véhicule.
        let debut = |v: &&Fiche| bas.starts_with(&format!("{}_", v.classe.to_lowercase()));
        let longueur = PAQUET
            .vehicules
            .iter()
            .filter(debut)
            .map(|v| v.classe.len())
            .max()?;
        fiches = PAQUET
            .vehicules
            .iter()
            .filter(debut)
            .filter(|v| v.classe.len() == longueur)
            .collect();
        conduite = false;
    }
    Some(VehiculeSol {
        nom: nom_commun(&fiches),
        classe: match fiches[..] {
            [v] => Some(v.classe.clone()),
            _ => None,
        },
        role: commun(fiches.iter().map(|v| v.role_fr.clone().or(v.role.clone()))).flatten(),
        minage: fiches.iter().all(|v| v.minage),
        conduite,
        siege: siege.to_owned(),
    })
}

/// Le joueur pilote, mais le jeu n'envoie pas son véhicule et le siège n'est pas connu.
pub(crate) fn inconnu(siege: &str) -> VehiculeSol {
    VehiculeSol {
        siege: sans_identifiant(siege).to_owned(),
        conduite: true,
        ..Default::default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn le_siege_donne_le_vehicule() {
        let v = reconnaitre("GRIN_ROC_Seat_Driver_200000303037").unwrap();
        assert_eq!(v.nom.as_deref(), Some("Greycat ROC"));
        assert_eq!(v.classe.as_deref(), Some("GRIN_ROC"));
        assert_eq!(v.siege, "GRIN_ROC_Seat_Driver");
        assert!(v.minage && v.conduite);
        // Le ROC-DS commence comme le ROC : c'est bien un autre véhicule.
        let ds = reconnaitre("GRIN_ROC_DS_Seat_Driver_200000303038").unwrap();
        assert_eq!(ds.nom.as_deref(), Some("Greycat ROC-DS"));
        let geo = reconnaitre("ARGO_ATLS_GEO_SCItem_Seat_Driver").unwrap();
        assert_eq!(geo.nom.as_deref(), Some("Argo ATLS GEO"));
        assert!(geo.minage);
    }

    #[test]
    fn un_siege_partage_ne_donne_pas_un_nom_trop_precis() {
        let nom = |s: &str| reconnaitre(s).unwrap();
        let ursa = nom("RSI_Ursa_Rover_SCItem_Seat_Pilot_200000303037");
        assert_eq!(ursa.nom.as_deref(), Some("RSI Ursa"));
        assert_eq!((ursa.classe, ursa.role), (None, None));
        assert!(!nom("RSI_Ursa_Rover_SCItem_Seat_CoPilot").conduite);
        assert_eq!(
            nom("TMBL_Cyclone_SCItem_Seat_Driver").nom.as_deref(),
            Some("Tumbril Cyclone")
        );
        assert_eq!(
            nom("anvl_spartan_scitem_seat_driver").nom.as_deref(),
            Some("Anvil HM6 Auxilia ou Anvil HM6 Spartan")
        );
    }

    #[test]
    fn un_siege_renomme_garde_son_vehicule_et_un_vaisseau_n_en_est_pas_un() {
        let v = reconnaitre("GRIN_ROC_DS_Seat_Gunner_New_200000303037").unwrap();
        assert_eq!(v.classe.as_deref(), Some("GRIN_ROC_DS"));
        for s in [
            "",
            "Pilote",
            "DRAK_Marauder_Seat_Pilot_200000303037",
            "GRIN_ROCKET",
        ] {
            assert_eq!(reconnaitre(s), None, "{s}");
        }
    }
}
