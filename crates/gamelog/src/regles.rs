//! Les règles de lecture : un id stable, un mot-clé (filtre rapide sans regex), une regex et la
//! construction de l'événement. L'ordre compte : la première règle qui reconnaît la ligne gagne.

use std::sync::LazyLock;

use chrono::DateTime;
use regex::{Captures, Regex};

use crate::{Evenement, LigneLue};

/// À augmenter quand une règle apprend à lire des lignes qu'elle manquait : l'app relit alors les
/// anciennes parties. 2 : jeu en français, achats en boutique, objectifs (23 décembre 2026).
/// 3 : caisses d'un achat de marchandise (24 décembre 2026). 4 : morts et blessures (27 décembre 2026).
pub const VERSION_REGLES: u32 = 4;

struct Regle {
    id: &'static str,
    /// Texte qui doit figurer dans la ligne avant d'essayer la regex (bien plus rapide).
    mot_cle: &'static str,
    re: Regex,
    construire: fn(&Captures) -> Option<Evenement>,
}

fn texte(c: &Captures, i: usize) -> String {
    c.get(i)
        .map_or_else(String::new, |m| m.as_str().trim().to_owned())
}

fn nombre(c: &Captures, i: usize) -> Option<f64> {
    c.get(i)?.as_str().parse().ok()
}

/// « Cargo Box Data: boxSize[16.000000] | unitAmount[10] » (5.0) : les caisses d'un achat, (taille, nombre).
fn caisses(suite: &str) -> Vec<(f64, u32)> {
    static RE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"boxSize\[([\d.]+)\]\s*\|\s*unitAmount\[(\d+)\]").unwrap());
    RE.captures_iter(suite)
        .filter_map(|c| {
            Some((
                c.get(1)?.as_str().parse().ok()?,
                c.get(2)?.as_str().parse().ok()?,
            ))
        })
        .collect()
}

/// L'identifiant d'un objet du joueur en jeu ; None pour ceux du personnage affiché dans le menu
/// (`200000000218`…), qui ne porte pas la vraie tenue.
fn objet_reel(c: &Captures, i: usize) -> Option<String> {
    let id = texte(c, i);
    (!(id.len() == 12 && id.starts_with("20000000"))).then_some(id)
}

/// La partie du corps nommée par le jeu, en anglais ou en français. Les accents peuvent manquer.
fn partie_du_corps(nom: &str) -> Option<&'static str> {
    let n = nom.trim().to_lowercase();
    Some(match n.as_str() {
        "head" | "tête" | "tete" => "tete",
        "torso" | "torse" => "torse",
        "left arm" | "bras gauche" => "bras_gauche",
        "right arm" | "bras droit" => "bras_droit",
        "left leg" | "jambe gauche" => "jambe_gauche",
        "right leg" | "jambe droite" => "jambe_droite",
        _ => return None,
    })
}

/// Préfixe commun des notifications du HUD (une seule ligne par notification ; la ligne
/// indentée qui la répète ne commence pas par ce texte).
const NOTIF: &str = r#"<SHUDEvent_OnNotification> Added notification ""#;

/// Le texte des notifications suit la langue du jeu. Chaque règle qui en lit une connaît l'anglais, le
/// français officiel et la traduction Circuspes, dont les accents changent d'une version à l'autre
/// (« Contrat Accepte », « EntrÉ dans la juridiction »). Le mot-clé est donc le préfixe commun.
const MOT_NOTIF: &str = "<SHUDEvent_OnNotification> Added notification";

static REGLES: LazyLock<Vec<Regle>> = LazyLock::new(|| {
    let r = |id, mot_cle, motif: &str, construire| Regle {
        id,
        mot_cle,
        re: Regex::new(motif).expect("regex valide"),
        construire,
    };
    vec![
        r("version_jeu", "FileVersion:", r"FileVersion: (\S+)", |c| {
            Some(Evenement::VersionJeu {
                version: texte(c, 1),
            })
        }),
        r("branche_jeu", "Branch:", r"\bBranch: (\S+)", |c| {
            let branche = texte(c, 1);
            // « sc-alpha-5.0.0 » -> « 5.0.0 »
            let patch = branche
                .rsplit('-')
                .next()
                .filter(|v| v.chars().next().is_some_and(|ch| ch.is_ascii_digit()))
                .map(str::to_owned);
            Some(Evenement::BrancheJeu { branche, patch })
        }),
        r("entree_univers", "{Join PU}", r"\{Join PU\}", |_| {
            Some(Evenement::EntreeUnivers)
        }),
        r(
            "lieu_inventaire",
            "<RequestLocationInventory>",
            r"<RequestLocationInventory>.*Location\[([^\]]+)\]",
            |c| Some(Evenement::Lieu { code: texte(c, 1) }),
        ),
        r(
            "achat_marchandise",
            "SendCommodityBuyRequest",
            r"SendCommodityBuyRequest.*shopName\[([^\]]*)\].*price\[([\d.]+)\].*resourceGUID\[([0-9a-fA-F-]+)\].*quantity\[([\d.]+) cSCU\](.*)",
            |c| {
                Some(Evenement::AchatMarchandise {
                    boutique: texte(c, 1),
                    total: nombre(c, 2)?,
                    guid: texte(c, 3).to_lowercase(),
                    quantite_scu: nombre(c, 4)? / 100.0,
                    caisses: caisses(&texte(c, 5)),
                })
            },
        ),
        r(
            "vente_marchandise",
            "SendCommoditySellRequest",
            r"SendCommoditySellRequest.*shopName\[([^\]]*)\].*amount\[([\d.]+)\].*resourceGUID\[([0-9a-fA-F-]+)\].*quantity\[([\d.]+)",
            |c| {
                Some(Evenement::VenteMarchandise {
                    boutique: texte(c, 1),
                    montant: nombre(c, 2)?,
                    guid: texte(c, 3).to_lowercase(),
                    quantite_scu: nombre(c, 4)?,
                })
            },
        ),
        r(
            "transaction_refusee",
            "CommodityTransactionResponse",
            r"(?i)CommodityTransactionResponse.*Error",
            |_| Some(Evenement::TransactionRefusee),
        ),
        r(
            "achat_boutique",
            // Deux émetteurs selon le kiosque (« SendShopBuyRequest », « SendStandardItemBuyRequest »), même texte.
            "Sending SShopBuyRequest",
            r"Sending SShopBuyRequest.*shopName\[([^\]]*)\].*client_price\[([\d.]+)\].*itemClassGUID\[([0-9a-fA-F-]+)\].*itemName\[([^\]]*)\].*quantity\[(\d+)\]",
            |c| {
                Some(Evenement::AchatBoutique {
                    boutique: texte(c, 1),
                    prix: nombre(c, 2)?,
                    objet: texte(c, 3).to_lowercase(),
                    article: texte(c, 4),
                    quantite: texte(c, 5).parse().ok()?,
                })
            },
        ),
        r(
            "quantum_route",
            "CSCItemNavigation::CalculateRoute|Projected Start Location",
            r"\| ([A-Za-z0-9]+_[A-Za-z0-9_]+?)_\d{6,}\[\d+\]\|CSCItemNavigation::CalculateRoute\|Projected Start Location is (.+?) for route to destination (\S+)",
            |c| {
                Some(Evenement::QuantumRoute {
                    vaisseau: texte(c, 1),
                    depart: texte(c, 2),
                    destination_id: texte(c, 3),
                })
            },
        ),
        r(
            "quantum_arrivee",
            "CSCItemNavigation::OnQuantumDriveArrived",
            r"\| ([A-Za-z0-9]+_[A-Za-z0-9_]+?)_\d{6,}\[\d+\]\|CSCItemNavigation::OnQuantumDriveArrived\|Quantum Drive has arrived at final destination",
            |c| {
                Some(Evenement::QuantumArrivee {
                    vaisseau: texte(c, 1),
                })
            },
        ),
        r(
            "contrat_accepte",
            MOT_NOTIF,
            &format!(
                r#"{NOTIF}(?i:Contract Accepted|Contrat Accept[eé])\s*:\s+(.+?)(?: - \(([^)]*)\))?:\s*" .*MissionId: \[([0-9a-f-]+)\]"#
            ),
            |c| {
                Some(Evenement::ContratAccepte {
                    titre: texte(c, 1),
                    donneur: c.get(2).map(|m| m.as_str().trim().to_owned()),
                    mission_id: texte(c, 3),
                })
            },
        ),
        // Le jeu répète cette ligne à chaque repère affiché : le journal ne garde que la première par mission.
        r(
            "contrat_identifie",
            "contractDefinitionId[",
            r"missionId \[([0-9a-f-]+)\], generator name \[([^\]]*)\], contract \[([^\]]*)\], contractDefinitionId\[([0-9a-f-]+)\](?:, objectiveId \[([^\]]*)\].*position \[x: (-?[\d.]+), y: (-?[\d.]+), z: (-?[\d.]+)\])?",
            |c| {
                Some(Evenement::ContratIdentifie {
                    mission_id: texte(c, 1),
                    generateur: texte(c, 2),
                    contrat: texte(c, 3),
                    contrat_id: texte(c, 4),
                    objectif_id: c.get(5).map(|m| m.as_str().to_owned()),
                    position: nombre(c, 6)
                        .zip(nombre(c, 7))
                        .zip(nombre(c, 8))
                        .map(|((x, y), z)| [x, y, z]),
                })
            },
        ),
        r(
            "mission_terminee",
            "<EndMission>",
            r"<EndMission>.*MissionId\[([0-9a-f-]+)\].*CompletionType\[([^\]]*)\] Reason\[([^\]]*)\]",
            |c| {
                Some(Evenement::MissionTerminee {
                    mission_id: texte(c, 1),
                    issue: texte(c, 2),
                    raison: texte(c, 3),
                })
            },
        ),
        r(
            "objectif_nouveau",
            MOT_NOTIF,
            &format!(
                r#"{NOTIF}(?i:New Objective|Nouvel Objectif)\s*:\s*(.+?):\s*" \[.*MissionId: \[([0-9a-f-]+)\](?:, ObjectiveId: \[([^\]]*)\])?"#
            ),
            |c| {
                Some(Evenement::ObjectifNouveau {
                    texte: texte(c, 1),
                    mission_id: texte(c, 2),
                    objectif_id: c
                        .get(3)
                        .map(|m| m.as_str().to_owned())
                        .filter(|t| !t.is_empty()),
                })
            },
        ),
        // Message du serveur, le même dans toutes les langues. Le texte de l'objectif n'y est pas.
        r(
            "objectif_etat",
            "Received Objective",
            r"Received Objective(?:Upserted|Complete) push message for: mission_id ([0-9a-f-]+) - objective_id (\S+) - state MISSION_OBJECTIVE_STATE_(\w+)",
            |c| {
                Some(Evenement::ObjectifEtat {
                    mission_id: texte(c, 1),
                    objectif_id: texte(c, 2),
                    etat: texte(c, 3).to_lowercase(),
                })
            },
        ),
        // La fin de la notification (« : " [24] to queue… ») est écrite sur la ligne suivante.
        r(
            "objectif_termine",
            MOT_NOTIF,
            &format!(
                r#"{NOTIF}(?i:Objective Complete|Objectif Termin[eé])\s*:\s*(.+?)(?:\s*:\s*" \[\d+\] to queue.*)?$"#
            ),
            |c| Some(Evenement::ObjectifTermine { texte: texte(c, 1) }),
        ),
        r(
            "plan_recu",
            MOT_NOTIF,
            &format!(r#"{NOTIF}(?i:Received Blueprint|Plan Reçu)\s*:\s*(.+?):\s*""#),
            |c| Some(Evenement::PlanRecu { nom: texte(c, 1) }),
        ),
        r(
            "juridiction",
            MOT_NOTIF,
            &format!(
                r#"{NOTIF}(?:Entered (.+?) Jurisdiction:|(?i:Entr[eé]e? dans la juridiction|Juridiction actuelle)\s*:\s*(.+?)\s*:?\s*" \[)"#
            ),
            |c| {
                Some(Evenement::Juridiction {
                    nom: texte(c, if c.get(1).is_some() { 1 } else { 2 }),
                })
            },
        ),
        r(
            "armistice",
            MOT_NOTIF,
            &format!(
                r#"{NOTIF}(?i:(Entering Armistice|Entr[eé]e (?:en|dans une) zone d['’]armistice)|(?:Leaving|Exiting) Armistice|Sortie de la zone d['’]armistice)"#
            ),
            |c| {
                Some(Evenement::Armistice {
                    dedans: c.get(1).is_some(),
                })
            },
        ),
        r(
            "espace_surveille",
            MOT_NOTIF,
            &format!(
                r#"{NOTIF}(?i:(Entered Monitored Space|Vous Entrez dans un Espace Surveill[eé]|[àa] portée du CommLink)|Exited Monitored Space|Vous Sortez d['’]un Espace Surveill[eé]|Hors de portée du CommLink)"#
            ),
            |c| {
                Some(Evenement::EspaceSurveille {
                    dedans: c.get(1).is_some(),
                })
            },
        ),
        r(
            "vaisseau_quitte",
            "releasing control token for",
            r"ClearDriver: Local client node \[\d+\] releasing control token for '([A-Za-z0-9]+_[A-Za-z0-9_]+?)_\d{6,}'",
            |c| {
                Some(Evenement::VaisseauQuitte {
                    vaisseau: texte(c, 1),
                })
            },
        ),
        // « Blessure - partie - traitement requis » (`hud_actorStatus_injuryWarning_*` dans les textes du jeu).
        r(
            "blessure",
            MOT_NOTIF,
            &format!(
                r#"{NOTIF}(?i:(minor injury|blessure l.g.re)|(moderate injury|blessure (?:moyenne|mod.r.e))|(severe injury|blessure grave)|(?:no injury|aucune blessure)) (?i:detected|d.tect.e)\s*-\s*([^-":]+?)\s*[-":]"#
            ),
            |c| {
                Some(Evenement::Blessure {
                    partie: partie_du_corps(&texte(c, 4))?,
                    gravite: (1..=3).find(|i| c.get(*i).is_some()).unwrap_or(0) as u8,
                })
            },
        ),
        r(
            "soin_lit",
            "<MED BED HEAL>",
            r"<MED BED HEAL>.*Perform surgery event Success,.* head: (true|false) torso: (true|false) leftArm: (true|false) rightArm: (true|false) leftLeg: (true|false) rightLeg: (true|false)",
            |c| {
                let parties: Vec<_> = [
                    "tete",
                    "torse",
                    "bras_gauche",
                    "bras_droit",
                    "jambe_gauche",
                    "jambe_droite",
                ]
                .into_iter()
                .enumerate()
                .filter(|(i, _)| &c[i + 1] == "true")
                .map(|(_, p)| p)
                .collect();
                (!parties.is_empty()).then_some(Evenement::SoinLit { parties })
            },
        ),
        // À la mort, le jeu dresse la liste de ce que le corps laissé derrière portait : une ligne par objet,
        // une seule pour le corps lui-même.
        r(
            "mort",
            "CSCActorCorpseUtils::PopulateItemPortForItemRecoveryEntitlement",
            r"PopulateItemPortForItemRecoveryEntitlement\]> Item '[^']*', Recorded data is: Port Name 'Body_ItemPort'",
            |_| Some(Evenement::Mort),
        ),
        // La tenue portée. Le personnage du menu est annoncé pareil, avec des identifiants à lui :
        // `objet_reel` les écarte. Un `Status[local]` est un aperçu, avant la réponse du serveur.
        r(
            "corps_recree",
            "<AttachmentReceived>|Port[Body_ItemPort]",
            r"<AttachmentReceived>.*Attachment\[[^,\]]+, [^,\]]+, (\d+)\] Status\[persistent\] Port\[Body_ItemPort\]",
            |c| objet_reel(c, 1).map(|_| Evenement::CorpsRecree),
        ),
        r(
            "armure_portee",
            "<AttachmentReceived>|Status[persistent]",
            r"<AttachmentReceived>.*Attachment\[[^,\]]+, ([A-Za-z0-9_-]+), (\d+)\] Status\[persistent\] Port\[(Armor_Undersuit|Armor_Helmet|Armor_Torso|Armor_Arms|Armor_Legs|backpack)\]",
            |c| {
                Some(Evenement::ArmurePortee {
                    emplacement: match &c[3] {
                        "Armor_Undersuit" => "combinaison",
                        "Armor_Helmet" => "casque",
                        "Armor_Torso" => "torse",
                        "Armor_Arms" => "bras",
                        "Armor_Legs" => "jambes",
                        _ => "sac",
                    },
                    classe: texte(c, 1),
                    objet: objet_reel(c, 2)?,
                })
            },
        ),
        r(
            "objet_en_main",
            "<AttachmentReceived>|Status[persistent]",
            r"<AttachmentReceived>.*Attachment\[[^,\]]+, [^,\]]+, (\d+)\] Status\[persistent\] Port\[(?:weapon_attach_hand_\w+|helmethook_attach)\]",
            |c| {
                Some(Evenement::ObjetDetache {
                    objet: objet_reel(c, 1)?,
                })
            },
        ),
        r(
            "objet_range",
            "<Add Inventory Management Move>|LocallyDetached[Yes]",
            r"<Add Inventory Management Move>.*Type\[Store\].*StoredEntity\[\w+?_(\d{9,})\] LocallyDetached\[Yes\]",
            |c| {
                Some(Evenement::ObjetDetache {
                    objet: objet_reel(c, 1)?,
                })
            },
        ),
        r(
            "camera_foip",
            "[FACEWARE] Selected camera:",
            r"\[FACEWARE\] Selected camera: (\d+)x(\d+) ([\d.]+) fps - (\S+) (.+)",
            |c| {
                Some(Evenement::CameraFoip {
                    largeur: texte(c, 1).parse().ok()?,
                    hauteur: texte(c, 2).parse().ok()?,
                    ips: nombre(c, 3)?,
                    format: texte(c, 4),
                    nom: texte(c, 5),
                })
            },
        ),
    ]
});

/// Les ids de toutes les règles, dans leur ordre d'essai.
pub fn ids_regles() -> Vec<&'static str> {
    REGLES.iter().map(|r| r.id).collect()
}

pub(crate) fn horodatage(ligne: &str) -> i64 {
    // « <2026-12-20T19:28:13.997Z> ... »
    ligne
        .strip_prefix('<')
        .and_then(|reste| reste.split_once('>'))
        .and_then(|(ts, _)| DateTime::parse_from_rfc3339(ts).ok())
        .map_or(0, |d| d.timestamp_millis())
}

fn contient_mot_cle(ligne: &str, mot_cle: &str) -> bool {
    mot_cle.split('|').all(|m| ligne.contains(m))
}

/// Reconnaît une ligne du Game.log. `None` si aucune règle ne la reconnaît (la grande majorité).
pub fn analyser_ligne(ligne: &str) -> Option<LigneLue> {
    if ligne.len() < 20 {
        return None;
    }
    for regle in REGLES.iter() {
        if !contient_mot_cle(ligne, regle.mot_cle) {
            continue;
        }
        if let Some(c) = regle.re.captures(ligne) {
            if let Some(evenement) = (regle.construire)(&c) {
                return Some(LigneLue {
                    ts_ms: horodatage(ligne),
                    regle: regle.id,
                    evenement,
                });
            }
        }
    }
    None
}
