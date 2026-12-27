//! Le panneau du Copilote sur un téléphone (ADR 0020) : le lien entre l'app et la crate `telephone`.
//! Éteint par défaut. Un téléphone appairé lit l'état en direct, les minuteurs et les favoris, et ne
//! peut appeler que les commandes de `Pont::appeler`.

use std::net::Ipv4Addr;
use std::path::PathBuf;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter, Listener, Manager, State};
use telephone::{
    Adresse, AppareilVu, Diffusion, Fichier, Moteur, PareFeu, Registre, Reponse, Serveur,
};
use tokio::sync::{Mutex, OnceCell};

use crate::moteur::{Partage, EVENEMENT_ETAT};

/// La fenêtre principale tient le carnet : c'est elle qui ajoute ou retire un minuteur.
const EVENEMENT_MINUTEUR: &str = "telephone-minuteur";
/// Un téléphone vient d'arriver, de partir ou d'être appairé : l'écran du PC se rafraîchit.
const EVENEMENT_CHANGE: &str = "telephone-change";

pub struct Central {
    registre: Arc<Registre>,
    diffusion: Arc<Diffusion>,
    dossier: PathBuf,
    /// La page publique est en ligne. Demandé une fois par lancement, au premier QR code.
    page: OnceCell<bool>,
    /// Le serveur en marche, et la dernière erreur au démarrage.
    serveur: Mutex<(Option<Serveur>, Option<String>)>,
}

type Tel<'a> = State<'a, Arc<Central>>;

struct Pont(AppHandle);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArgsAction {
    nom: String,
    maintien_ms: Option<u32>,
}

/// Ce qu'un téléphone peut demander sur les minuteurs. Relu champ par champ : rien d'autre ne passe.
#[derive(Clone, Serialize, Deserialize)]
#[serde(tag = "genre", rename_all = "camelCase", deny_unknown_fields)]
enum DemandeMinuteur {
    #[serde(rename_all = "camelCase")]
    Ajouter {
        nom: String,
        duree_s: u32,
    },
    Retirer {
        id: String,
    },
}

const DUREE_MAX_S: u32 = 7 * 86_400;

fn verifier_minuteur(d: DemandeMinuteur) -> Result<DemandeMinuteur, String> {
    match d {
        DemandeMinuteur::Ajouter { nom, duree_s } if (1..=DUREE_MAX_S).contains(&duree_s) => {
            let nom = nom
                .chars()
                .filter(|c| !c.is_control())
                .take(60)
                .collect::<String>();
            Ok(DemandeMinuteur::Ajouter { nom, duree_s })
        }
        DemandeMinuteur::Retirer { id } if id.len() <= 40 => Ok(DemandeMinuteur::Retirer { id }),
        _ => Err("minuteur refusé".into()),
    }
}

/// Le nom de l'étape en cours, dans le carnet partagé par la fenêtre principale.
fn nom_etape(carnet: &str) -> Option<String> {
    let c: Value = serde_json::from_str(carnet).ok()?;
    let t = c.get("trajet")?;
    let i = usize::try_from(t.get("index")?.as_u64()?).ok()?;
    Some(t.get("etapes")?.get(i)?.get("nom")?.as_str()?.to_owned())
}

impl Moteur for Pont {
    fn fichier(&self, chemin: &str) -> Option<Fichier> {
        let a = self.0.asset_resolver().get(chemin.to_owned())?;
        // Sans page de repli : un fichier absent doit rester absent (Tauri rend sinon index.html).
        if chemin != "telephone.html" && a.mime_type.starts_with("text/html") {
            return None;
        }
        Some(Fichier {
            octets: a.bytes,
            type_mime: a.mime_type,
        })
    }

    fn appeler(&self, commande: String, arguments: Value) -> Reponse {
        let app = self.0.clone();
        Box::pin(async move {
            let illisible = |e: serde_json::Error| e.to_string();
            match commande.as_str() {
                "actions_jeu" => {
                    let p = app.state::<Arc<Partage>>();
                    serde_json::to_value(crate::liste_actions(&p)).map_err(illisible)
                }
                // Un appui du joueur sur le téléphone, jamais autre chose (licence du SDK).
                "declencher_action" => {
                    if !app.state::<Arc<Central>>().registre.actions() {
                        return Err(
                            "Les actions depuis le téléphone sont coupées sur le PC.".into()
                        );
                    }
                    let a: ArgsAction = serde_json::from_value(arguments).map_err(illisible)?;
                    let p = Arc::clone(&app.state::<Arc<Partage>>());
                    crate::envoyer_action(&p, a.nom, a.maintien_ms, "telephone")
                        .await
                        .map(Value::from)
                }
                // Le nom à chercher dans la carte du jeu. Il vient du trajet tenu par le PC, jamais du
                // téléphone : un téléphone ne choisit pas ce qui entre dans le presse-papiers.
                "copier_etape" => {
                    let central = app.state::<Arc<Central>>();
                    if !central.registre.actions() {
                        return Err(
                            "Les actions depuis le téléphone sont coupées sur le PC.".into()
                        );
                    }
                    let nom = nom_etape(&central.diffusion.carnet.borrow())
                        .ok_or("Aucun trajet en cours sur le PC.")?;
                    crate::copier(nom).await?;
                    Ok(Value::Null)
                }
                "minuteur" => {
                    let d = serde_json::from_value(arguments).map_err(illisible)?;
                    app.emit_to("principale", EVENEMENT_MINUTEUR, verifier_minuteur(d)?)
                        .map_err(|e| e.to_string())?;
                    Ok(Value::Null)
                }
                _ => Err("commande réservée au PC".into()),
            }
        })
    }
}

/// À appeler au démarrage de l'app, après `Partage`.
pub fn installer(app: &tauri::App) -> tauri::Result<()> {
    let dossier = app.path().app_config_dir()?;
    let central = Arc::new(Central {
        registre: Arc::new(Registre::ouvrir(dossier.join("telephone.json"))),
        diffusion: Arc::new(Diffusion::default()),
        dossier,
        page: OnceCell::new(),
        serveur: Mutex::default(),
    });
    app.manage(Arc::clone(&central));
    // Le moteur dit déjà chaque changement d'état aux fenêtres : le téléphone reçoit le même texte.
    let diffusion = Arc::clone(&central.diffusion);
    app.listen_any(EVENEMENT_ETAT, move |e| {
        diffusion.etat.send_replace(e.payload().to_owned());
    });
    let poignee = app.handle().clone();
    let mut revision = central.registre.suivre();
    tauri::async_runtime::spawn(async move {
        while revision.changed().await.is_ok() {
            let _ = poignee.emit_to("principale", EVENEMENT_CHANGE, ());
        }
    });
    if central.registre.actif() {
        let poignee = app.handle().clone();
        tauri::async_runtime::spawn(async move { allumer(&poignee, &central).await });
    }
    Ok(())
}

async fn allumer(app: &AppHandle, c: &Central) {
    let mut s = c.serveur.lock().await;
    if s.0.is_some() {
        return;
    }
    let r = telephone::demarrer(
        &c.dossier,
        Arc::clone(&c.registre),
        Arc::clone(&c.diffusion),
        Arc::new(Pont(app.clone())),
    )
    .await;
    *s = match r {
        Ok(serveur) => (Some(serveur), None),
        Err(e) => (None, Some(e)),
    };
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VueTelephone {
    /// Le joueur l'a allumé ; `port` dit s'il tourne vraiment.
    actif: bool,
    port: Option<u16>,
    erreur: Option<String>,
    actions: bool,
    adresses: Vec<Adresse>,
    /// Temps restant du code d'appairage en cours, en secondes.
    code_s: Option<u64>,
    appareils: Vec<AppareilVu>,
}

async fn vue(c: &Central) -> VueTelephone {
    let (port, erreur) = {
        let s = c.serveur.lock().await;
        (s.0.as_ref().map(|s| s.port), s.1.clone())
    };
    VueTelephone {
        actif: c.registre.actif(),
        port,
        erreur,
        actions: c.registre.actions(),
        adresses: telephone::adresses(),
        code_s: c.registre.code().map(|(_, r)| r.as_secs()),
        appareils: c.registre.appareils(),
    }
}

#[tauri::command]
pub async fn telephone_etat(c: Tel<'_>) -> Result<VueTelephone, String> {
    Ok(vue(&c).await)
}

/// Allume ou éteint. Éteindre coupe aussitôt les téléphones connectés, sans les oublier.
#[tauri::command]
pub async fn telephone_activer(
    app: AppHandle,
    c: Tel<'_>,
    actif: bool,
) -> Result<VueTelephone, String> {
    c.registre.regler_actif(actif)?;
    if actif {
        allumer(&app, &c).await;
    } else {
        *c.serveur.lock().await = (None, None);
    }
    Ok(vue(&c).await)
}

#[tauri::command]
pub async fn telephone_actions(c: Tel<'_>, actif: bool) -> Result<VueTelephone, String> {
    c.registre.regler_actions(actif)?;
    Ok(vue(&c).await)
}

#[tauri::command]
pub async fn telephone_retirer(c: Tel<'_>, id: String) -> Result<VueTelephone, String> {
    c.registre.retirer(&id)?;
    Ok(vue(&c).await)
}

#[derive(Serialize)]
pub struct Invitation {
    /// Adresse sans le code, à montrer.
    adresse: String,
    /// Liaison directe par la page publique : le navigateur n'affiche aucun avertissement.
    directe: bool,
    qr: telephone::reseau::Qr,
}

/// Le QR code d'appairage pour une des adresses du PC. `nouveau` : un autre code, l'ancien ne vaut plus rien.
#[tauri::command]
pub async fn telephone_inviter(
    c: Tel<'_>,
    ip: Ipv4Addr,
    nouveau: bool,
) -> Result<Invitation, String> {
    let directe = page_en_ligne(&c).await;
    let s = c.serveur.lock().await;
    let serveur = s.0.as_ref().ok_or("Le panneau du téléphone est éteint.")?;
    let code = match c.registre.code() {
        Some((code, _)) if !nouveau => code,
        _ => c.registre.nouveau_code(),
    };
    // Le code est après le « # » : le navigateur ne l'écrit dans aucune requête.
    let (adresse, complete) = if directe {
        (telephone::PAGE.to_owned(), serveur.invitation(&code))
    } else {
        let a = format!("https://{ip}:{}/", serveur.port);
        (a.clone(), format!("{a}#{code}"))
    };
    let qr = telephone::reseau::qr(&complete)?;
    Ok(Invitation {
        adresse,
        directe,
        qr,
    })
}

/// La page publique répond-elle ? Sinon (pas d'Internet, page retirée) le QR code mène à la page
/// servie par le PC, avec l'avertissement du navigateur. Une réponse négative est redemandée.
async fn page_en_ligne(c: &Central) -> bool {
    let demander = || async {
        tauri::async_runtime::spawn_blocking(|| {
            let agent: ureq::Agent = ureq::Agent::config_builder()
                .https_only(true)
                .timeout_global(Some(std::time::Duration::from_secs(4)))
                .user_agent("copilote-sc")
                .build()
                .into();
            // Le fichier qui fait la liaison, pas seulement un site qui répond.
            agent
                .get(format!("{}accueil.js", telephone::PAGE))
                .call()
                .ok()?
                .body_mut()
                .read_to_string()
                .ok()
                .filter(|t| t.contains("serverCertificateHashes"))
                .map(|_| true)
        })
        .await
        .ok()
        .flatten()
        .ok_or(())
    };
    c.page.get_or_try_init(demander).await.is_ok()
}

/// L'état du pare-feu de Windows pour cette app. Lecture seule.
#[tauri::command]
pub async fn telephone_pare_feu() -> Result<PareFeu, String> {
    tauri::async_runtime::spawn_blocking(telephone::pare_feu::lire)
        .await
        .map_err(|e| e.to_string())
}

/// Ouvre le pare-feu à cette app, sur un clic : Windows demande l'accord du joueur.
#[tauri::command]
pub async fn telephone_ouvrir_pare_feu() -> Result<PareFeu, String> {
    tauri::async_runtime::spawn_blocking(|| {
        telephone::pare_feu::ouvrir()?;
        Ok(telephone::pare_feu::lire())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Ce que la fenêtre principale partage avec le téléphone : minuteurs et actions favorites.
#[tauri::command]
pub fn telephone_carnet(c: Tel<'_>, carnet: Value) {
    let texte = carnet.to_string();
    c.diffusion
        .carnet
        .send_if_modified(|v| std::mem::replace(v, texte.clone()) != texte);
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn lire(v: Value) -> Result<Value, String> {
        let d = serde_json::from_value(v).map_err(|e| e.to_string())?;
        verifier_minuteur(d).map(|d| serde_json::to_value(d).unwrap())
    }

    #[test]
    fn l_etape_a_copier_vient_du_trajet_du_pc() {
        let c = json!({ "trajet": { "index": 1, "etapes": [{ "nom": "Porte de Nyx" }, { "nom": "Levski" }] } });
        assert_eq!(nom_etape(&c.to_string()).as_deref(), Some("Levski"));
        for sans in [
            "null",
            "{}",
            r#"{"trajet":null}"#,
            r#"{"trajet":{"index":3,"etapes":[]}}"#,
        ] {
            assert_eq!(nom_etape(sans), None, "{sans}");
        }
    }

    #[test]
    fn un_minuteur_du_telephone_est_relu_champ_par_champ() {
        let bon = json!({ "genre": "ajouter", "nom": "Raffinage", "dureeS": 900 });
        assert_eq!(lire(bon.clone()).unwrap(), bon);
        for mauvais in [
            json!({ "genre": "ajouter", "nom": "x", "dureeS": 0 }),
            json!({ "genre": "ajouter", "nom": "x", "dureeS": 99_999_999 }),
            json!({ "genre": "ajouter", "nom": "x", "dureeS": 60, "autre": 1 }),
            json!({ "genre": "effacer" }),
        ] {
            assert!(lire(mauvais.clone()).is_err(), "{mauvais}");
        }
    }
}
