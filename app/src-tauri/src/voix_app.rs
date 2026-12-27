//! La voix côté app (ADR 0032) : le moteur `voix-moteur` lancé à part, les modèles à télécharger, la
//! touche tenue pour parler, et l'envoi d'une action demandée à voix haute.
//!
//! Une phrase entendue donne droit à UNE action, tout de suite, prise dans la liste de voix.json : ni
//! enchaînement, ni action hors liste, ni action sans phrase (licence du SDK, section 4).

use std::collections::HashSet;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, LazyLock, Mutex, Once};
use std::time::{Duration, Instant};

use ::raccourcis::{fenetres, Combinaison, GuetTenu};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::moteur::Partage;

const PRINCIPALE: &str = "principale";
/// Une phrase vieille de plus que cela ne lance plus rien.
const DROIT: Duration = Duration::from_secs(6);

#[derive(Default)]
pub struct Voix {
    moteur: Mutex<Option<Enfant>>,
    /// Numéro du moteur lancé : la fin d'un ancien ne doit pas effacer le nouveau.
    numero: AtomicU64,
    /// Une phrase vient d'être entendue et n'a encore rien lancé.
    droit: Mutex<Option<Instant>>,
    telechargement: Mutex<Option<&'static str>>,
    annuler: AtomicBool,
    touche: Mutex<Option<GuetTenu>>,
}

struct Enfant {
    processus: Child,
    entree: ChildStdin,
    numero: u64,
}

type Appli<'a> = State<'a, Arc<Partage>>;
type EtatVoix<'a> = State<'a, Arc<Voix>>;

/// Le moteur est posé par l'installeur à côté de l'app.
fn executable() -> Option<PathBuf> {
    if let Some(c) = std::env::var_os("COPILOTE_VOIX_MOTEUR") {
        return Some(c.into());
    }
    let nom = if cfg!(windows) {
        "voix-moteur.exe"
    } else {
        "voix-moteur"
    };
    let c = std::env::current_exe().ok()?.parent()?.join(nom);
    c.is_file().then_some(c)
}

#[derive(Serialize)]
struct VueModele {
    id: &'static str,
    taille: u64,
    present: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VueVoix {
    /// Le moteur est installé avec cette version de l'app.
    moteur: bool,
    modeles: Vec<VueModele>,
    telechargement: Option<&'static str>,
}

#[tauri::command]
pub fn voix_etat(p: Appli, v: EtatVoix) -> VueVoix {
    let donnees = p.dossier_donnees();
    let telechargement = *v.telechargement.lock().unwrap();
    VueVoix {
        moteur: executable().is_some(),
        modeles: voix::MODELES
            .iter()
            .map(|m| VueModele {
                id: m.id,
                taille: m.taille,
                present: m.present(&donnees),
            })
            .collect(),
        telechargement,
    }
}

/// Réglages du jeu pour la voix de l'ordinateur de bord ; `None` = absent, donc à sa valeur d'origine.
#[derive(Debug, Default, PartialEq, Serialize)]
pub struct VoixVaisseau {
    verbosite: Option<f64>,
    volume: Option<f64>,
}

fn voix_du_vaisseau(xml: &str) -> Result<VoixVaisseau, String> {
    #[derive(Deserialize)]
    struct Reglage {
        attribut: String,
    }
    #[derive(Deserialize)]
    struct Reglages {
        verbosite: Reglage,
        volume: Reglage,
    }
    #[derive(Deserialize)]
    struct Paquet {
        reglages: Reglages,
    }
    static NOMS: LazyLock<Reglages> = LazyLock::new(|| {
        serde_json::from_str::<Paquet>(include_str!(
            "../../../donnees/patchs/5.0.0/ordinateur-de-bord.json"
        ))
        .expect("ordinateur-de-bord.json illisible")
        .reglages
    });
    let (verbosite, volume) = (&NOMS.verbosite.attribut, &NOMS.volume.attribut);
    let lus = crate::attributs::lire(xml, |n| n == verbosite || n == volume)?;
    let nombre = |nom: &String| lus.get(nom)?.parse().ok();
    Ok(VoixVaisseau {
        verbosite: nombre(verbosite),
        volume: nombre(volume),
    })
}

/// Lit ces deux réglages, sans jamais les écrire : le Copilote laisse au vaisseau ce qu'il dit déjà.
#[tauri::command]
pub async fn voix_vaisseau(p: Appli<'_>) -> Result<VoixVaisseau, String> {
    let p = Arc::clone(&p);
    tauri::async_runtime::spawn_blocking(move || {
        // La copie des réglages d'avant ne sert qu'à qui écrit : ce nom ne crée aucun fichier.
        voix_du_vaisseau(&crate::attributs::Fichier::du_joueur(&p, "voix-vaisseau")?.xml()?)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Télécharge un modèle. Appelée seulement par le bouton « Télécharger » des réglages de la voix.
#[tauri::command]
pub async fn voix_telecharger(
    app: AppHandle,
    p: Appli<'_>,
    v: EtatVoix<'_>,
    id: String,
) -> Result<(), String> {
    let m = voix::modele(&id).ok_or("modèle inconnu")?;
    {
        let mut en_cours = v.telechargement.lock().unwrap();
        if en_cours.is_some() {
            return Err("Un téléchargement est déjà en cours.".into());
        }
        *en_cours = Some(m.id);
    }
    v.annuler.store(false, Ordering::Relaxed);
    let (donnees, etat) = (p.dossier_donnees(), Arc::clone(&v));
    let fait = tauri::async_runtime::spawn_blocking(move || {
        let mut dernier = Instant::now();
        m.telecharger(&donnees, &mut |etape, n| {
            if dernier.elapsed() > Duration::from_millis(150) {
                dernier = Instant::now();
                let _ = app.emit_to(
                    PRINCIPALE,
                    "voix-telechargement",
                    json!({ "id": m.id, "etape": etape, "part": n as f64 / m.taille as f64 }),
                );
            }
            !etat.annuler.load(Ordering::Relaxed)
        })
    })
    .await
    .map_err(|e| e.to_string());
    *v.telechargement.lock().unwrap() = None;
    fait?
}

#[tauri::command]
pub fn voix_annuler_telechargement(v: EtatVoix) {
    v.annuler.store(true, Ordering::Relaxed);
}

/// Libère la place d'un modèle. Le moteur est arrêté d'abord : il tient ses fichiers ouverts.
#[tauri::command]
pub async fn voix_supprimer(p: Appli<'_>, v: EtatVoix<'_>, id: String) -> Result<(), String> {
    let m = voix::modele(&id).ok_or("modèle inconnu")?;
    let (donnees, v) = (p.dossier_donnees(), Arc::clone(&v));
    tauri::async_runtime::spawn_blocking(move || {
        arreter(&v);
        m.supprimer(&donnees)
            .map_err(|e| format!("Suppression impossible : {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

fn arreter(v: &Voix) {
    if let Some(mut e) = v.moteur.lock().unwrap().take() {
        drop(e.entree);
        // Le moteur s'arrête dès que son entrée se ferme ; `kill` ne sert que s'il est bloqué.
        for _ in 0..20 {
            if matches!(e.processus.try_wait(), Ok(Some(_))) {
                return;
            }
            std::thread::sleep(Duration::from_millis(25));
        }
        let _ = e.processus.kill();
        let _ = e.processus.wait();
    }
}

#[tauri::command]
pub async fn voix_arreter(v: EtatVoix<'_>) -> Result<(), String> {
    let v = Arc::clone(&v);
    tauri::async_runtime::spawn_blocking(move || arreter(&v))
        .await
        .map_err(|e| e.to_string())
}

fn lancer(app: &AppHandle, v: &Arc<Voix>) -> Result<Enfant, String> {
    let exe = executable().ok_or("Le moteur de voix n'est pas installé.")?;
    let mut c = Command::new(exe);
    c.stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const SANS_CONSOLE: u32 = 0x0800_0000;
        /// Sous la priorité normale : le jeu passe avant la voix.
        const PRIORITE_BASSE: u32 = 0x0000_4000;
        c.creation_flags(SANS_CONSOLE | PRIORITE_BASSE);
    }
    let mut processus = c
        .spawn()
        .map_err(|e| format!("Le moteur de voix ne démarre pas : {e}"))?;
    let (Some(entree), Some(sortie)) = (processus.stdin.take(), processus.stdout.take()) else {
        return Err("Le moteur de voix ne répond pas.".into());
    };
    let numero = v.numero.fetch_add(1, Ordering::SeqCst) + 1;
    let (app, v) = (app.clone(), Arc::clone(v));
    std::thread::spawn(move || {
        for ligne in BufReader::new(sortie).lines().map_while(Result::ok) {
            let Ok(message) = serde_json::from_str::<Value>(&ligne) else {
                continue;
            };
            if message["ev"] == "entendu"
                && message["texte"].as_str().is_some_and(|t| !t.is_empty())
            {
                *v.droit.lock().unwrap() = Some(Instant::now());
            }
            let _ = app.emit_to(PRINCIPALE, "voix", message);
        }
        let mut m = v.moteur.lock().unwrap();
        if m.as_ref().is_some_and(|e| e.numero == numero) {
            if let Some(mut e) = m.take() {
                let _ = e.processus.wait();
            }
            // Fini sans qu'on le demande : l'interface décide de le relancer ou non.
            let _ = app.emit_to(PRINCIPALE, "voix", json!({ "ev": "arret" }));
        }
    });
    Ok(Enfant {
        processus,
        entree,
        numero,
    })
}

/// Passe un ordre au moteur, en le lançant au besoin. Les dossiers des modèles sont mis ici : l'interface
/// ne choisit pas ce que le moteur ouvre.
#[tauri::command]
pub async fn voix_ordre(
    app: AppHandle,
    p: Appli<'_>,
    v: EtatVoix<'_>,
    ordre: Value,
) -> Result<(), String> {
    let (donnees, v) = (p.dossier_donnees(), Arc::clone(&v));
    tauri::async_runtime::spawn_blocking(move || {
        let ordre = completer(ordre, &donnees)?;
        let mut moteur = v.moteur.lock().unwrap();
        if moteur.is_none() {
            *moteur = Some(lancer(&app, &v)?);
        }
        let e = moteur.as_mut().expect("moteur lancé juste au-dessus");
        writeln!(e.entree, "{ordre}")
            .and_then(|()| e.entree.flush())
            .map_err(|e| format!("Le moteur de voix s'est arrêté : {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

fn completer(mut ordre: Value, donnees: &std::path::Path) -> Result<Value, String> {
    let o = ordre.as_object_mut().ok_or("ordre illisible")?;
    o.remove("dossier");
    o.remove("reserve");
    if o.get("op").and_then(Value::as_str) == Some("charger") {
        let quoi = o.get("quoi").and_then(Value::as_str).unwrap_or_default();
        let m = voix::modele(quoi).ok_or("modèle inconnu")?;
        if !m.present(donnees) {
            return Err("Ce modèle n'est pas encore téléchargé.".into());
        }
        o.insert("dossier".into(), json!(m.chemin(donnees)));
        if m.id == "voix" {
            o.insert("reserve".into(), json!(voix::reserve(donnees)));
        }
    }
    Ok(ordre)
}

/// Les actions que la voix peut lancer (paquet du patch).
static PERMISES: LazyLock<HashSet<String>> = LazyLock::new(|| {
    #[derive(Deserialize)]
    struct Paquet {
        commandes: std::collections::BTreeMap<String, String>,
    }
    serde_json::from_str::<Paquet>(include_str!("../../../donnees/patchs/5.0.0/voix.json"))
        .map(|p| p.commandes.into_values().collect())
        .unwrap_or_default()
});

/// Prend le droit donné par la dernière phrase. Il ne sert qu'une fois : une phrase, une action.
fn prendre_droit(droit: &mut Option<Instant>, maintenant: Instant) -> bool {
    droit
        .take()
        .is_some_and(|t| maintenant.duration_since(t) < DROIT)
}

/// Envoie au jeu l'action que le joueur vient de demander à voix haute.
#[tauri::command]
pub async fn voix_action(
    p: Appli<'_>,
    v: EtatVoix<'_>,
    nom: String,
) -> Result<&'static str, String> {
    if !PERMISES.contains(&nom) {
        return Err("action hors de la liste de la voix".into());
    }
    if !prendre_droit(&mut v.droit.lock().unwrap(), Instant::now()) {
        return Err("aucune phrase entendue à l'instant".into());
    }
    crate::envoyer_action(&p, nom, None, "voix").await
}

/// Garde au journal de ce PC ce qui a été compris, pour pouvoir régler les phrases. Jamais le son.
#[tauri::command]
pub async fn voix_noter(p: Appli<'_>, donnees: Value) -> Result<(), String> {
    let p = Arc::clone(&p);
    let ts_ms = chrono::Utc::now().timestamp_millis();
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(j) = p.journal.lock().unwrap().as_mut() {
            let _ = j.ajouter(&[journal::NouvelEvenement {
                ts_ms,
                source: "app".into(),
                genre: "commande_vocale".into(),
                version_jeu: None,
                donnees,
            }]);
        }
    })
    .await
    .map_err(|e| e.to_string())
}

/// Règle la touche à tenir pour parler ; `None` : aucune. `autres` : les raccourcis du joueur.
/// Comme les raccourcis (ADR 0026), on lit l'état de cette touche et d'elle seule.
#[tauri::command]
pub fn voix_touche(
    app: AppHandle,
    v: EtatVoix,
    touche: Option<String>,
    autres: Vec<String>,
) -> Result<(), String> {
    let guet = match touche {
        Some(t) => Some(GuetTenu::nouveau(
            Combinaison::lire(&t).ok_or("Cette touche ne peut pas servir.")?,
            autres.iter().filter_map(|a| Combinaison::lire(a)).collect(),
        )),
        None => None,
    };
    let tenue = {
        let mut g = v.touche.lock().unwrap();
        let tenue = g.as_ref().is_some_and(GuetTenu::tenue);
        *g = guet;
        tenue
    };
    if tenue {
        bouton(&app, false);
    }
    static DEPART: Once = Once::new();
    let v = Arc::clone(&v);
    DEPART.call_once(move || {
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_millis(15));
            let change = v
                .touche
                .lock()
                .unwrap()
                .as_mut()
                .and_then(|g| g.relever(fenetres::enfoncee));
            if let Some(bas) = change {
                bouton(&app, bas);
            }
        });
    });
    Ok(())
}

/// Le même message que pour un bouton de stick tenu : l'interface ne fait pas la différence.
fn bouton(app: &AppHandle, bas: bool) {
    let _ = app.emit_to(
        PRINCIPALE,
        "bouton-tenu",
        json!({ "id": "parler", "bas": bas }),
    );
}

/// À appeler au démarrage.
pub fn installer(app: &tauri::App) {
    app.manage(Arc::new(Voix::default()));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn une_phrase_ne_lance_qu_une_action_et_pas_longtemps_apres() {
        let t = Instant::now();
        let mut droit = Some(t);
        assert!(prendre_droit(&mut droit, t + Duration::from_secs(1)));
        assert!(!prendre_droit(&mut droit, t + Duration::from_secs(1)));
        let mut vieux = Some(t);
        assert!(!prendre_droit(&mut vieux, t + DROIT));
        assert!(!prendre_droit(&mut vieux, t));
    }

    #[test]
    fn lit_la_voix_du_vaisseau_et_rien_d_autre() {
        let xml = |a: &str| format!("<Attributes Version=\"35\">{a}</Attributes>");
        let lu = voix_du_vaisseau(&xml(
            "<Attr name=\"AudioShipComputerSpeechVolume\" value=\"0.4\"/><Attr name=\"AudioShipComputerVerbosityPreset\" value=\"1\"/><Attr name=\"GameTelemetryPassphrase\" value=\"secret\"/>",
        ));
        let attendu = VoixVaisseau {
            verbosite: Some(1.0),
            volume: Some(0.4),
        };
        assert_eq!(lu.unwrap(), attendu);
        assert_eq!(voix_du_vaisseau(&xml("")).unwrap(), VoixVaisseau::default());
        assert!(voix_du_vaisseau("illisible").is_err());
    }

    #[test]
    fn rien_de_dangereux_dans_la_liste() {
        assert!(PERMISES.len() > 40);
        for mot in [
            "eject",
            "destruct",
            "jettison",
            "emergency",
            "fire",
            "launch",
        ] {
            assert!(!PERMISES.iter().any(|a| a.contains(mot)), "{mot}");
        }
    }

    #[test]
    fn l_interface_ne_choisit_pas_les_dossiers_du_moteur() {
        let d = std::env::temp_dir().join("copilote-sans-modele");
        let o = completer(
            json!({ "op": "dire", "texte": "x", "dossier": "C:/", "reserve": "C:/" }),
            &d,
        );
        assert_eq!(o.unwrap(), json!({ "op": "dire", "texte": "x" }));
        assert!(completer(json!({ "op": "charger", "quoi": "ecoute" }), &d).is_err());
        assert!(completer(json!({ "op": "charger", "quoi": "../x" }), &d).is_err());
    }
}
